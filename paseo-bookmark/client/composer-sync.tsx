import {
  useComposer,
  useComposers,
  type PluginComposerItemProps,
} from "@getpaseo/plugin/client";
import { useEffect, useLayoutEffect } from "react";
import type { BookmarkStore } from "./store";

/**
 * Headless composer item that keeps the active host theme in sync and triggers
 * overlay refresh whenever composer focus or context changes (e.g. switching
 * tabs or opening New workspace). Renders null so it takes no toolbar space.
 */
export function createComposerSyncComponent(
  store: BookmarkStore,
  refresh: () => void,
) {
  return function BookmarkComposerSync({ theme }: PluginComposerItemProps) {
    const composer = useComposer();
    const [focused] = useComposers({ focused: true });

    useLayoutEffect(() => {
      refresh();
      return refresh;
    }, [focused, composer.context]);

    useEffect(() => {
      store.setTheme(theme);
    }, [theme]);

    return null;
  };
}
