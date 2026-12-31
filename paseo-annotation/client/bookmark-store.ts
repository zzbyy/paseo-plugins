import type { PluginTheme } from "@getpaseo/plugin";
import type { PluginClientContext, PluginComposer } from "@getpaseo/plugin/client";
import { useSyncExternalStore } from "react";
import {
  type Bookmark,
  addBookmarkRpc,
  bookmarkDedupeKey,
  clearBookmarksRpc,
  listBookmarksRpc,
  normalizeBookmarkContext,
  removeBookmarkRpc,
} from "../shared/bookmarks";

export interface AddBookmarkInput {
  agentId: string;
  selectedText: string;
  contextBefore?: string;
  contextAfter?: string;
  scrollTop?: number;
  scrollHeight?: number;
  scrollRatio?: number;
}

export type JumpToBookmarkHandler = (
  agentId: string,
  bookmarkId: string,
) => boolean | Promise<boolean>;

type Listener = () => void;

const EMPTY_BOOKMARKS: readonly Bookmark[] = Object.freeze([]);

function createOptimisticBookmarkId(): string {
  const randomPart = Math.random().toString(36).slice(2, 10);
  return `bm_opt_${Date.now().toString(36)}_${randomPart}`;
}

export interface BookmarkStoreDeps {
  getComposers: PluginClientContext["composers"];
  getWorkspaceLayout?: PluginClientContext["workspaceLayout"];
  listBookmarks?: (agentId: string) => Promise<{ bookmarks: Bookmark[] }>;
  addBookmark?: (input: AddBookmarkInput) => Promise<{
    bookmark: Bookmark;
    bookmarks: Bookmark[];
  }>;
  removeBookmark?: (input: {
    agentId: string;
    bookmarkId: string;
  }) => Promise<{ bookmarks: Bookmark[] }>;
  clearBookmarks?: (input: { agentId: string }) => Promise<{ bookmarks: Bookmark[] }>;
  getLocationHint?: () => string;
}

export class BookmarkStore {
  private readonly bookmarksByAgent = new Map<string, readonly Bookmark[]>();
  private readonly loadedAgents = new Set<string>();
  private readonly inFlightLoads = new Map<string, Promise<readonly Bookmark[]>>();
  private readonly pendingMutations = new Map<string, number>();
  private readonly agentWorkspaceMap = new Map<string, string>();
  private readonly listeners = new Set<Listener>();
  private readonly themeListeners = new Set<Listener>();
  private currentTheme: PluginTheme | null = null;
  private lastActiveWorkspaceId: string | null = null;
  private lastFocusedAgentId: string | null = null;
  private jumpHandler: JumpToBookmarkHandler | null = null;
  private readonly deps: BookmarkStoreDeps;

  constructor(deps: BookmarkStoreDeps) {
    this.deps = deps;
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  subscribeTheme = (listener: Listener): (() => void) => {
    this.themeListeners.add(listener);
    return () => {
      this.themeListeners.delete(listener);
    };
  };

  private emit(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  setTheme(theme: PluginTheme): void {
    if (
      this.currentTheme &&
      this.currentTheme.colors.surface0 === theme.colors.surface0 &&
      this.currentTheme.colors.surface1 === theme.colors.surface1 &&
      this.currentTheme.colors.foreground === theme.colors.foreground &&
      this.currentTheme.colors.accent === theme.colors.accent
    ) {
      return;
    }
    this.currentTheme = theme;
    for (const listener of this.themeListeners) {
      listener();
    }
  }

  getTheme(): PluginTheme | null {
    return this.currentTheme;
  }

  registerJumpHandler(handler: JumpToBookmarkHandler): () => void {
    this.jumpHandler = handler;
    return () => {
      if (this.jumpHandler === handler) {
        this.jumpHandler = null;
      }
    };
  }

  async jumpToBookmark(agentId: string, bookmarkId: string): Promise<boolean> {
    if (!this.jumpHandler) return false;
    try {
      return await this.jumpHandler(agentId, bookmarkId);
    } catch {
      return false;
    }
  }

  setAgentWorkspace(agentId: string, workspaceId: string): void {
    this.agentWorkspaceMap.set(agentId, workspaceId);
  }

  removeTrackedAgent(agentId: string): void {
    this.agentWorkspaceMap.delete(agentId);
    if (this.lastFocusedAgentId === agentId) {
      this.lastFocusedAgentId = null;
    }
  }

  replaceTrackedAgents(entries: ReadonlyArray<{ agentId: string; workspaceId: string }>): void {
    this.agentWorkspaceMap.clear();
    for (const entry of entries) {
      this.agentWorkspaceMap.set(entry.agentId, entry.workspaceId);
    }
  }

  noteActiveWorkspace(workspaceId: string): void {
    this.lastActiveWorkspaceId = workspaceId;
  }

  noteFocusedAgent(agentId: string): void {
    this.lastFocusedAgentId = agentId;
    const ws = this.agentWorkspaceMap.get(agentId);
    if (ws) this.lastActiveWorkspaceId = ws;
    void this.ensureLoaded(agentId);
  }

  getTrackedWorkspaces(): readonly string[] {
    return Array.from(new Set(this.agentWorkspaceMap.values()));
  }

  getBookmarks(agentId: string): readonly Bookmark[] {
    return this.bookmarksByAgent.get(agentId) ?? EMPTY_BOOKMARKS;
  }

  getBookmarkById(agentId: string, bookmarkId: string): Bookmark | undefined {
    return this.getBookmarks(agentId).find((item) => item.id === bookmarkId);
  }

  isLoaded(agentId: string): boolean {
    return this.loadedAgents.has(agentId);
  }

  async ensureLoaded(
    agentId: string,
    options?: { force?: boolean },
  ): Promise<readonly Bookmark[]> {
    if (!agentId) return EMPTY_BOOKMARKS;
    if (!this.deps.listBookmarks) {
      this.loadedAgents.add(agentId);
      return this.getBookmarks(agentId);
    }
    if (!options?.force && this.loadedAgents.has(agentId)) {
      return this.getBookmarks(agentId);
    }
    const existing = this.inFlightLoads.get(agentId);
    if (existing && !options?.force) {
      return existing;
    }

    const loadPromise = this.deps
      .listBookmarks(agentId)
      .then(({ bookmarks }) => {
        this.loadedAgents.add(agentId);
        // Do not overwrite newer optimistic local mutations while they are in flight.
        if ((this.pendingMutations.get(agentId) ?? 0) === 0) {
          this.setAgentBookmarks(agentId, bookmarks);
        }
        return this.getBookmarks(agentId);
      })
      .catch(() => this.getBookmarks(agentId))
      .finally(() => {
        if (this.inFlightLoads.get(agentId) === loadPromise) {
          this.inFlightLoads.delete(agentId);
        }
      });

    this.inFlightLoads.set(agentId, loadPromise);
    return loadPromise;
  }

  async addBookmark(
    input: AddBookmarkInput,
    onOptimistic?: (bookmark: Bookmark) => void,
  ): Promise<Bookmark> {
    const selectedText = input.selectedText.trim();
    if (!selectedText) {
      throw new Error("Cannot bookmark empty text.");
    }

    const contextBefore = normalizeBookmarkContext(input.contextBefore);
    const contextAfter = normalizeBookmarkContext(input.contextAfter);
    const targetKey = bookmarkDedupeKey({
      agentId: input.agentId,
      selectedText,
      contextBefore,
      contextAfter,
    });

    const current = this.getBookmarks(input.agentId);
    const existing = current.find((item) => bookmarkDedupeKey(item) === targetKey);
    if (existing) {
      onOptimistic?.(existing);
      return existing;
    }

    const optimistic: Bookmark = {
      id: createOptimisticBookmarkId(),
      agentId: input.agentId,
      selectedText,
      contextBefore,
      contextAfter,
      scrollTop: input.scrollTop,
      scrollHeight: input.scrollHeight,
      scrollRatio: input.scrollRatio,
      createdAt: Date.now(),
    };

    this.setAgentBookmarks(input.agentId, [...current, optimistic]);
    onOptimistic?.(optimistic);

    if (!this.deps.addBookmark) {
      this.loadedAgents.add(input.agentId);
      return optimistic;
    }

    this.bumpPending(input.agentId, 1);
    try {
      const { bookmark, bookmarks } = await this.deps.addBookmark({
        agentId: input.agentId,
        selectedText,
        contextBefore,
        contextAfter,
        scrollTop: input.scrollTop,
        scrollHeight: input.scrollHeight,
        scrollRatio: input.scrollRatio,
      });
      this.loadedAgents.add(input.agentId);
      const remaining = this.bumpPending(input.agentId, -1);
      if (remaining === 0) {
        this.setAgentBookmarks(input.agentId, bookmarks);
      } else {
        const latest = this.getBookmarks(input.agentId);
        const replaced = latest.map((item) => (item.id === optimistic.id ? bookmark : item));
        this.setAgentBookmarks(input.agentId, replaced);
      }
      return bookmark;
    } catch (error) {
      this.bumpPending(input.agentId, -1);
      const latest = this.getBookmarks(input.agentId).filter(
        (item) => item.id !== optimistic.id,
      );
      this.setAgentBookmarks(input.agentId, latest);
      throw error;
    }
  }

  async removeBookmark(agentId: string, bookmarkId: string): Promise<boolean> {
    const current = this.getBookmarks(agentId);
    const exists = current.some((item) => item.id === bookmarkId);
    if (!exists) return false;

    const next = current.filter((item) => item.id !== bookmarkId);
    this.setAgentBookmarks(agentId, next);

    if (!this.deps.removeBookmark) {
      return true;
    }

    this.bumpPending(agentId, 1);
    try {
      const { bookmarks } = await this.deps.removeBookmark({ agentId, bookmarkId });
      this.loadedAgents.add(agentId);
      const remaining = this.bumpPending(agentId, -1);
      if (remaining === 0) {
        this.setAgentBookmarks(agentId, bookmarks);
      }
      return true;
    } catch {
      this.bumpPending(agentId, -1);
      this.setAgentBookmarks(agentId, current);
      return false;
    }
  }

  async clearForAgent(agentId: string): Promise<void> {
    const previous = this.getBookmarks(agentId);
    if (previous.length > 0) {
      this.setAgentBookmarks(agentId, EMPTY_BOOKMARKS);
    }

    if (!this.deps.clearBookmarks) {
      return;
    }

    this.bumpPending(agentId, 1);
    try {
      const { bookmarks } = await this.deps.clearBookmarks({ agentId });
      this.loadedAgents.add(agentId);
      const remaining = this.bumpPending(agentId, -1);
      if (remaining === 0) {
        this.setAgentBookmarks(agentId, bookmarks);
      }
    } catch {
      this.bumpPending(agentId, -1);
      if (previous.length > 0) {
        this.setAgentBookmarks(agentId, previous);
      }
    }
  }

  resolveFocusedAgentId(): string | null {
    const [focused] = this.deps.getComposers({ focused: true });
    if (!focused || focused.context !== "agent") {
      return null;
    }

    const candidates: Array<{ agentId: string; workspaceId: string }> = [];
    const workspaceIds = this.getTrackedWorkspaces();
    if (this.deps.getWorkspaceLayout) {
      for (const workspaceId of workspaceIds) {
        try {
          const layout = this.deps.getWorkspaceLayout(workspaceId).get();
          const focusedTab = layout.focusedTabId
            ? layout.tabs.find((tab) => tab.id === layout.focusedTabId)
            : undefined;
          const tabAgentId = focusedTab?.params?.agentId;
          if (typeof tabAgentId === "string" && tabAgentId.length > 0) {
            candidates.push({ agentId: tabAgentId, workspaceId });
          }
        } catch {
          // Workspace may not be ready yet.
        }
      }
    }

    if (candidates.length === 1) {
      this.rememberResolvedAgent(candidates[0].agentId);
      return candidates[0].agentId;
    }

    const searchPool =
      candidates.length > 0
        ? candidates
        : Array.from(this.agentWorkspaceMap.entries()).map(([agentId, workspaceId]) => ({
            agentId,
            workspaceId,
          }));

    const locationHint = this.deps.getLocationHint?.() ?? "";
    if (locationHint) {
      const exactAgentMatch = searchPool.find((c) => locationHint.includes(c.agentId));
      if (exactAgentMatch) {
        this.rememberResolvedAgent(exactAgentMatch.agentId);
        return exactAgentMatch.agentId;
      }
      const wsMatches = searchPool.filter((c) => locationHint.includes(c.workspaceId));
      if (wsMatches.length === 1) {
        this.rememberResolvedAgent(wsMatches[0].agentId);
        return wsMatches[0].agentId;
      }
    }

    const matchedByRef = searchPool.find((c) => {
      const [candidateComposer] = this.deps.getComposers({ agentId: c.agentId });
      return candidateComposer === focused;
    });
    if (matchedByRef) {
      this.rememberResolvedAgent(matchedByRef.agentId);
      return matchedByRef.agentId;
    }

    const matchedByState = searchPool.filter((c) => {
      const [candidateComposer] = this.deps.getComposers({ agentId: c.agentId });
      return candidateComposer ? composersLookEquivalent(focused, candidateComposer) : false;
    });
    if (matchedByState.length === 1) {
      this.rememberResolvedAgent(matchedByState[0].agentId);
      return matchedByState[0].agentId;
    }

    if (this.lastActiveWorkspaceId) {
      const fromActiveWs = (matchedByState.length > 0 ? matchedByState : searchPool).find(
        (c) => c.workspaceId === this.lastActiveWorkspaceId,
      );
      if (fromActiveWs) {
        this.rememberResolvedAgent(fromActiveWs.agentId);
        return fromActiveWs.agentId;
      }
    }

    if (
      this.lastFocusedAgentId &&
      searchPool.some((c) => c.agentId === this.lastFocusedAgentId)
    ) {
      return this.lastFocusedAgentId;
    }

    const fallback = searchPool[0]?.agentId ?? null;
    if (fallback) {
      this.rememberResolvedAgent(fallback);
    }
    return fallback;
  }

  private rememberResolvedAgent(agentId: string): void {
    this.lastFocusedAgentId = agentId;
    const ws = this.agentWorkspaceMap.get(agentId);
    if (ws) this.lastActiveWorkspaceId = ws;
  }

  private bumpPending(agentId: string, delta: number): number {
    const next = Math.max(0, (this.pendingMutations.get(agentId) ?? 0) + delta);
    if (next === 0) {
      this.pendingMutations.delete(agentId);
    } else {
      this.pendingMutations.set(agentId, next);
    }
    return next;
  }

  private setAgentBookmarks(agentId: string, list: readonly Bookmark[]): void {
    if (list.length === 0) {
      this.bookmarksByAgent.delete(agentId);
    } else {
      this.bookmarksByAgent.set(agentId, Object.freeze([...list]));
    }
    this.emit();
  }
}

function composersLookEquivalent(a: PluginComposer, b: PluginComposer): boolean {
  if (a.prompt !== b.prompt) return false;
  if (a.agent.provider !== b.agent.provider) return false;
  if (a.agent.model !== b.agent.model) return false;
  if (a.agent.mode !== b.agent.mode) return false;
  if (a.agent.thinking !== b.agent.thinking) return false;
  if (a.attachments.length !== b.attachments.length) return false;
  for (let i = 0; i < a.attachments.length; i += 1) {
    if (a.attachments[i].item.id !== b.attachments[i].item.id) return false;
  }
  return true;
}

export function createClientBookmarkStore(
  client: PluginClientContext,
  getLocationHint?: () => string,
): BookmarkStore {
  return new BookmarkStore({
    getComposers: (selector) => client.composers(selector),
    getWorkspaceLayout: (workspaceId) => client.workspaceLayout(workspaceId),
    listBookmarks: (agentId) => client.rpc(listBookmarksRpc, { agentId }),
    addBookmark: (input) => client.rpc(addBookmarkRpc, input),
    removeBookmark: (input) => client.rpc(removeBookmarkRpc, input),
    clearBookmarks: (input) => client.rpc(clearBookmarksRpc, input),
    getLocationHint,
  });
}

export function useAgentBookmarks(
  store: BookmarkStore,
  agentId: string,
): readonly Bookmark[] {
  return useSyncExternalStore(
    store.subscribe,
    () => store.getBookmarks(agentId),
    () => store.getBookmarks(agentId),
  );
}
