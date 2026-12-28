import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const bookmarkSchema = z.object({
  id: z.string().min(1),
  agentId: z.string().min(1),
  selectedText: z.string().min(1),
  contextBefore: z.string().optional(),
  contextAfter: z.string().optional(),
  scrollTop: z.number().optional(),
  scrollHeight: z.number().optional(),
  scrollRatio: z.number().min(0).max(1).optional(),
  createdAt: z.number(),
});

export type Bookmark = z.infer<typeof bookmarkSchema>;

export const listBookmarksRpc = defineRpc({
  name: "bookmarks.list",
  input: z.object({
    agentId: z.string().min(1),
  }),
  output: z.object({
    bookmarks: z.array(bookmarkSchema),
  }),
});

export const addBookmarkRpc = defineRpc({
  name: "bookmarks.add",
  input: z.object({
    agentId: z.string().min(1),
    selectedText: z.string().min(1),
    contextBefore: z.string().optional(),
    contextAfter: z.string().optional(),
    scrollTop: z.number().optional(),
    scrollHeight: z.number().optional(),
    scrollRatio: z.number().min(0).max(1).optional(),
  }),
  output: z.object({
    bookmark: bookmarkSchema,
    bookmarks: z.array(bookmarkSchema),
  }),
});

export const removeBookmarkRpc = defineRpc({
  name: "bookmarks.remove",
  input: z.object({
    agentId: z.string().min(1),
    bookmarkId: z.string().min(1),
  }),
  output: z.object({
    bookmarks: z.array(bookmarkSchema),
  }),
});

export const clearBookmarksRpc = defineRpc({
  name: "bookmarks.clear",
  input: z.object({
    agentId: z.string().min(1),
  }),
  output: z.object({
    bookmarks: z.array(bookmarkSchema),
  }),
});

export function normalizeBookmarkContext(value?: string): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function bookmarkDedupeKey(input: {
  agentId: string;
  selectedText: string;
  contextBefore?: string;
  contextAfter?: string;
}): string {
  return JSON.stringify([
    input.agentId,
    input.selectedText.trim(),
    normalizeBookmarkContext(input.contextBefore) ?? "",
    normalizeBookmarkContext(input.contextAfter) ?? "",
  ]);
}

export function formatBookmarkCountLabel(count: number): string {
  return count === 1 ? "1 bookmark" : `${count} bookmarks`;
}

export function truncateBookmarkText(text: string, maxLength = 140): string {
  const compact = text.replace(/\s+/g, " ").trim();
  if (compact.length <= maxLength) return compact;
  return `${compact.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`;
}

export function formatBookmarkTime(createdAt: number, now = Date.now()): string {
  if (!Number.isFinite(createdAt)) return "";
  const diffSec = Math.max(0, Math.floor((now - createdAt) / 1000));
  if (diffSec < 45) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}h ago`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  const date = new Date(createdAt);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${month}/${day}`;
}
