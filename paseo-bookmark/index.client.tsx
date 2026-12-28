import type { PluginClientContext } from "@getpaseo/plugin/client";
import { createComposerSyncComponent } from "./client/composer-sync";
import { createBookmarkPanelComponent } from "./client/panel";
import { createClientBookmarkStore } from "./client/store";
import {
  getWebLocationHint,
  startWebBookmarkOverlay,
} from "./client/web";

const PANEL_ID = "bookmarks";
const ACTION_BOOKMARK_SELECTION = "bookmark-selection";

export default function contribute(client: PluginClientContext) {
  const store = createClientBookmarkStore(client, getWebLocationHint);
  const webOverlay = startWebBookmarkOverlay(store);

  const BookmarkPanel = createBookmarkPanelComponent(store);
  const BookmarkComposerSync = createComposerSyncComponent(
    store,
    webOverlay.refresh,
  );

  client.addComposerItem({
    id: "bookmark-sync",
    Component: BookmarkComposerSync,
  });

  client.addAgentPanel({
    id: PANEL_ID,
    title: "Bookmarks",
    icon: "Bookmark",
    Component: BookmarkPanel,
  });

  const layoutUnsubs = new Map<string, () => void>();
  let stopped = false;
  const lifetime = new AbortController();

  const watchWorkspaceLayout = (workspaceId: string) => {
    if (stopped || layoutUnsubs.has(workspaceId)) return;
    try {
      const handle = client.workspaceLayout(workspaceId);
      const unsub = handle.subscribe(() => {
        if (stopped) return;
        store.noteActiveWorkspace(workspaceId);
        const state = handle.get();
        const focusedTab = state.focusedTabId
          ? state.tabs.find((t) => t.id === state.focusedTabId)
          : undefined;
        const tabAgentId = focusedTab?.params?.agentId;
        if (typeof tabAgentId === "string" && tabAgentId.length > 0) {
          store.noteFocusedAgent(tabAgentId);
        }
        webOverlay.refresh();
      });
      layoutUnsubs.set(workspaceId, unsub);
    } catch {
      // Workspace layout may not be ready on this client yet.
    }
  };

  void client.paseo.agents
    .list({ subscribe: {}, signal: lifetime.signal })
    .then(({ subscription }) => {
      subscription.subscribe({
        snapshot: ({ entries }) => {
          if (stopped) return;
          const tracked: Array<{ agentId: string; workspaceId: string }> = [];
          for (const { agent } of entries) {
            if (!agent.workspaceId) continue;
            tracked.push({ agentId: agent.id, workspaceId: agent.workspaceId });
            store.setAgentWorkspace(agent.id, agent.workspaceId);
            watchWorkspaceLayout(agent.workspaceId);
          }
          store.replaceTrackedAgents(tracked);
          const focused = store.resolveFocusedAgentId();
          if (focused) {
            void store.ensureLoaded(focused);
          }
          webOverlay.refresh();
        },
        update: (message) => {
          if (stopped || message.type !== "agent_update") return;
          const update = message.payload;
          if (update.kind === "remove") {
            store.removeTrackedAgent(update.agentId);
          } else if (update.agent.workspaceId) {
            store.setAgentWorkspace(update.agent.id, update.agent.workspaceId);
            watchWorkspaceLayout(update.agent.workspaceId);
          }
          webOverlay.refresh();
        },
      });
    })
    .catch((error) => {
      if (!stopped) {
        console.error("[paseo-bookmark] Agent observation failed", error);
      }
    });

  const runBookmarkOrOpenPanel = async (
    agentId: string,
    workspaceLayout: ReturnType<PluginClientContext["workspaceLayout"]>,
  ) => {
    store.noteFocusedAgent(agentId);
    const saved = await webOverlay.bookmarkCurrentSelection();
    if (saved) return;
    workspaceLayout.open(
      { panelId: PANEL_ID, params: { agentId } },
      { placement: { type: "beside" } },
    );
  };

  // Slash command: /bookmark
  client.addSlashCommand({
    name: "bookmark",
    description: "Bookmark selected text or open the bookmarks panel",
    argumentHint: "",
    context: "agent",
    async onSubmit({ agent, workspaceLayout }) {
      await runBookmarkOrOpenPanel(agent.id, workspaceLayout);
    },
  });

  // Action + customizable shortcut (Alt+Shift+B) on hosts that support addAction.
  const supportsActions = typeof client.addAction === "function";
  if (supportsActions) {
    client.addAction({
      id: ACTION_BOOKMARK_SELECTION,
      title: "Bookmark selected text",
      icon: "Bookmark",
      context: "agent",
      async run({ agent, workspaceLayout }) {
        await runBookmarkOrOpenPanel(agent.id, workspaceLayout);
      },
    });
    if (typeof client.addKeybinding === "function") {
      client.addKeybinding({
        action: ACTION_BOOKMARK_SELECTION,
        combo: "Alt+Shift+B",
      });
    }
    client.addCommandCenterItem({
      id: "bookmark-selection-cmd",
      action: ACTION_BOOKMARK_SELECTION,
      keywords: ["bookmark", "highlight", "pin", "save", "passage"],
    });
  } else {
    client.addCommandCenterItem({
      id: "bookmark-selection-cmd",
      title: "Bookmark selected text",
      icon: "Bookmark",
      keywords: ["bookmark", "highlight", "pin", "save", "passage"],
      context: "agent",
      async onSelect({ agent, workspaceLayout }) {
        await runBookmarkOrOpenPanel(agent.id, workspaceLayout);
      },
    });
  }

  client.addCommandCenterItem({
    id: "open-bookmarks-panel",
    title: "Open bookmarks panel",
    icon: "Bookmark",
    keywords: ["bookmarks", "saved", "list", "rail", "jump"],
    context: "agent",
    onSelect({ agent, workspaceLayout }) {
      store.noteFocusedAgent(agent.id);
      workspaceLayout.open(
        { panelId: PANEL_ID, params: { agentId: agent.id } },
        { placement: { type: "beside" } },
      );
    },
  });

  client.addCommandCenterItem({
    id: "clear-bookmarks",
    title: "Clear all bookmarks",
    icon: "Trash2",
    keywords: ["bookmarks", "clear", "reset", "remove"],
    context: "agent",
    async onSelect({ agent }) {
      await store.clearForAgent(agent.id);
    },
  });

  return () => {
    stopped = true;
    lifetime.abort();
    webOverlay.dispose();
    for (const unsub of layoutUnsubs.values()) {
      unsub();
    }
    layoutUnsubs.clear();
  };
}
