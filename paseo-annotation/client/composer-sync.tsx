import { useComposer, useComposers, type PluginComposerItemProps } from "@getpaseo/plugin/client";
import { useEffect, useLayoutEffect, useRef } from "react";
import type { BookmarkStore } from "./bookmark-store";
import type { AnnotationStore } from "./store";

/**
 * Headless composer item that keeps the active host theme in sync for both
 * annotations and bookmarks, triggers overlay refreshes on focus/context changes,
 * and detects when the user submits the composer or clicks [x] on the annotation chip.
 * Renders null so it occupies zero toolbar space and creates no overflow entry.
 */
export function createComposerSyncComponent(
  store: AnnotationStore,
  bookmarkStore: BookmarkStore,
  refresh: () => void,
) {
  return function AnnotationComposerSync({ theme }: PluginComposerItemProps) {
    const composer = useComposer();
    const [focused] = useComposers({ focused: true });
    // Entering New workspace can leave the previous workspace layout unchanged.
    // Invalidate the document-level overlay on focus changes and composer unmount.
    useLayoutEffect(() => {
      refresh();
      return refresh;
    }, [focused, composer.context]);

    const lastAgentIdRef = useRef<string | null>(null);

    useEffect(() => {
      store.setTheme(theme);
      bookmarkStore.setTheme(theme);
    }, [theme]);

    useEffect(() => {
      if (composer.context !== "agent") {
        lastAgentIdRef.current = null;
        return;
      }
      const seen = store.observeComposerAttachments(
        composer.attachments,
        lastAgentIdRef.current,
      );
      lastAgentIdRef.current = seen;
    }, [composer.context, composer.attachments]);

    return null;
  };
}
