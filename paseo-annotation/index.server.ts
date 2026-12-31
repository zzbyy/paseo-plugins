import type { PluginServerContext } from "@getpaseo/plugin/server";
import { ServerBookmarkStore } from "./server/bookmark-store";
import { saveImage } from "./server/images";
import { ServerAnnotationStore } from "./server/store";
import {
  listAnnotationsRpc,
  saveImageRpc,
  searchAnnotationsRpc,
  syncAnnotationsRpc,
} from "./shared/annotations";
import {
  addBookmarkRpc,
  clearBookmarksRpc,
  listBookmarksRpc,
  removeBookmarkRpc,
} from "./shared/bookmarks";

export default function contribute(server: PluginServerContext) {
  const annotationStore = new ServerAnnotationStore();
  const bookmarkStore = new ServerBookmarkStore();

  // Annotation RPCs
  server.handle(saveImageRpc, ({ data }) => saveImage(data));
  server.handle(searchAnnotationsRpc, async (input) => annotationStore.search(input));
  server.handle(syncAnnotationsRpc, async (input) => annotationStore.sync(input));
  server.handle(listAnnotationsRpc, async (input) => annotationStore.list(input));

  // Bookmark RPCs
  server.handle(listBookmarksRpc, async (input) => bookmarkStore.list(input));
  server.handle(addBookmarkRpc, async (input) => bookmarkStore.add(input));
  server.handle(removeBookmarkRpc, async (input) => bookmarkStore.remove(input));
  server.handle(clearBookmarksRpc, async (input) => bookmarkStore.clear(input));

  // Annotations clear after a turn or archive; bookmarks persist intentionally across turns,
  // reloads, and daemon restarts. Never clear bookmarks here.
  server.addHook("agent.turn.before", async ({ agent }) => {
    annotationStore.clear(agent.id);
  });

  server.addHook("agent.archive.after", async ({ agent }) => {
    annotationStore.clear(agent.id);
  });

  return () => {};
}
