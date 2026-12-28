import type { PluginServerContext } from "@getpaseo/plugin/server";
import { ServerBookmarkStore } from "./server/store";
import {
  addBookmarkRpc,
  clearBookmarksRpc,
  listBookmarksRpc,
  removeBookmarkRpc,
} from "./shared/bookmarks";

export default function contribute(server: PluginServerContext) {
  const store = new ServerBookmarkStore();

  server.handle(listBookmarksRpc, async (input) => store.list(input));
  server.handle(addBookmarkRpc, async (input) => store.add(input));
  server.handle(removeBookmarkRpc, async (input) => store.remove(input));
  server.handle(clearBookmarksRpc, async (input) => store.clear(input));

  // Bookmarks persist intentionally across turns, reloads, and daemon restarts.
  // Never clear them on agent.turn.before.
  return () => {};
}
