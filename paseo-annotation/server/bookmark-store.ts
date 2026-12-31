import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import type { RpcInput } from "@getpaseo/plugin";
import {
  type Bookmark,
  type addBookmarkRpc,
  bookmarkDedupeKey,
  bookmarkSchema,
  type clearBookmarksRpc,
  type listBookmarksRpc,
  normalizeBookmarkContext,
  type removeBookmarkRpc,
} from "../shared/bookmarks";

interface PersistedBookmarkFile {
  version: 1;
  byAgent: Record<string, Bookmark[]>;
}

function defaultStorePath(): string {
  const fromEnv = process.env.PASEO_BOOKMARK_STORE_PATH?.trim();
  if (fromEnv && fromEnv.length > 0) {
    return fromEnv;
  }
  return join(homedir(), ".local", "state", "paseo-annotation", "bookmarks.json");
}

function legacyBookmarkStorePath(): string {
  return join(homedir(), ".local", "state", "paseo-bookmark", "bookmarks.json");
}

function createBookmarkId(): string {
  const randomPart = Math.random().toString(36).slice(2, 10);
  return `bm_${Date.now().toString(36)}_${randomPart}`;
}

function sanitizeFiniteNumber(value: number | undefined): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function sanitizeRatio(value: number | undefined): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  return Math.max(0, Math.min(1, value));
}

export class ServerBookmarkStore {
  private readonly storePath: string;
  private readonly legacyFallbackPath: string | null;
  private readonly byAgent = new Map<string, Bookmark[]>();

  constructor(storePath?: string, legacyFallbackPath?: string | null) {
    const explicit = Boolean(
      (storePath && storePath.trim().length > 0) ||
        process.env.PASEO_BOOKMARK_STORE_PATH?.trim(),
    );
    this.storePath = storePath && storePath.trim().length > 0 ? storePath : defaultStorePath();
    this.legacyFallbackPath =
      legacyFallbackPath !== undefined
        ? legacyFallbackPath
        : explicit
          ? null
          : legacyBookmarkStorePath();
    this.loadFromDisk();
  }

  getStorePath(): string {
    return this.storePath;
  }

  list({ agentId }: RpcInput<typeof listBookmarksRpc>): { bookmarks: Bookmark[] } {
    const items = this.byAgent.get(agentId) ?? [];
    return { bookmarks: items.map((item) => ({ ...item })) };
  }

  add(input: RpcInput<typeof addBookmarkRpc>): {
    bookmark: Bookmark;
    bookmarks: Bookmark[];
  } {
    const selectedText = input.selectedText.trim();
    if (!selectedText) {
      throw new Error("Cannot bookmark empty text.");
    }

    const contextBefore = normalizeBookmarkContext(input.contextBefore);
    const contextAfter = normalizeBookmarkContext(input.contextAfter);
    const existingList = this.byAgent.get(input.agentId) ?? [];
    const targetKey = bookmarkDedupeKey({
      agentId: input.agentId,
      selectedText,
      contextBefore,
      contextAfter,
    });

    const duplicate = existingList.find((item) => bookmarkDedupeKey(item) === targetKey);
    if (duplicate) {
      return {
        bookmark: { ...duplicate },
        bookmarks: existingList.map((item) => ({ ...item })),
      };
    }

    const bookmark: Bookmark = {
      id: createBookmarkId(),
      agentId: input.agentId,
      selectedText,
      contextBefore,
      contextAfter,
      scrollTop: sanitizeFiniteNumber(input.scrollTop),
      scrollHeight: sanitizeFiniteNumber(input.scrollHeight),
      scrollRatio: sanitizeRatio(input.scrollRatio),
      createdAt: Date.now(),
    };

    const nextList = [...existingList, bookmark];
    this.byAgent.set(input.agentId, nextList);
    this.persistToDisk();

    return {
      bookmark: { ...bookmark },
      bookmarks: nextList.map((item) => ({ ...item })),
    };
  }

  remove({
    agentId,
    bookmarkId,
  }: RpcInput<typeof removeBookmarkRpc>): { bookmarks: Bookmark[] } {
    const existingList = this.byAgent.get(agentId);
    if (!existingList || existingList.length === 0) {
      return { bookmarks: [] };
    }
    const nextList = existingList.filter((item) => item.id !== bookmarkId);
    if (nextList.length !== existingList.length) {
      if (nextList.length === 0) {
        this.byAgent.delete(agentId);
      } else {
        this.byAgent.set(agentId, nextList);
      }
      this.persistToDisk();
    }
    return { bookmarks: nextList.map((item) => ({ ...item })) };
  }

  clear({ agentId }: RpcInput<typeof clearBookmarksRpc>): { bookmarks: Bookmark[] } {
    if (this.byAgent.delete(agentId)) {
      this.persistToDisk();
    }
    return { bookmarks: [] };
  }

  private loadFromDisk(): void {
    let sourcePath = this.storePath;
    let migratedFromLegacy = false;

    if (!existsSync(sourcePath)) {
      if (
        this.legacyFallbackPath &&
        this.legacyFallbackPath !== this.storePath &&
        existsSync(this.legacyFallbackPath)
      ) {
        sourcePath = this.legacyFallbackPath;
        migratedFromLegacy = true;
      } else {
        return;
      }
    }

    try {
      const raw = readFileSync(sourcePath, "utf8");
      if (!raw.trim()) return;
      const parsed = JSON.parse(raw) as Partial<PersistedBookmarkFile> | null;
      if (!parsed || typeof parsed !== "object" || !parsed.byAgent || typeof parsed.byAgent !== "object") {
        console.error(`[paseo-annotation] Ignoring malformed bookmark store at ${sourcePath}`);
        return;
      }

      for (const [agentId, rawItems] of Object.entries(parsed.byAgent)) {
        if (!agentId || !Array.isArray(rawItems)) continue;
        const validItems: Bookmark[] = [];
        const seenKeys = new Set<string>();
        for (const candidate of rawItems) {
          const result = bookmarkSchema.safeParse(candidate);
          if (!result.success) continue;
          const item = result.data;
          if (item.agentId !== agentId) continue;
          const key = bookmarkDedupeKey(item);
          if (seenKeys.has(key)) continue;
          seenKeys.add(key);
          validItems.push(item);
        }
        if (validItems.length > 0) {
          this.byAgent.set(agentId, validItems);
        }
      }

      if (migratedFromLegacy && this.byAgent.size > 0) {
        this.persistToDisk();
      }
    } catch (error) {
      console.error(`[paseo-annotation] Failed to load bookmark store at ${sourcePath}:`, error);
      this.byAgent.clear();
    }
  }

  private persistToDisk(): void {
    const dir = dirname(this.storePath);
    mkdirSync(dir, { recursive: true, mode: 0o700 });

    const serializedByAgent: Record<string, Bookmark[]> = {};
    for (const [agentId, items] of this.byAgent.entries()) {
      if (items.length > 0) {
        serializedByAgent[agentId] = items;
      }
    }

    const payload: PersistedBookmarkFile = {
      version: 1,
      byAgent: serializedByAgent,
    };

    const tmpPath = `${this.storePath}.tmp.${process.pid}`;
    try {
      writeFileSync(tmpPath, JSON.stringify(payload, null, 2) + "\n", {
        encoding: "utf8",
        mode: 0o600,
      });
      chmodSync(tmpPath, 0o600);
      renameSync(tmpPath, this.storePath);
    } catch (error) {
      try {
        if (existsSync(tmpPath)) {
          unlinkSync(tmpPath);
        }
      } catch {
        // Ignore cleanup failure.
      }
      throw error;
    }
  }
}
