import type {
  PluginButtonRegistration,
  PluginClientContext,
} from "@getpaseo/plugin/client";
import { Platform } from "react-native";
import { createClientBookmarkStore } from "./client/bookmark-store";
import { createComposerSyncComponent } from "./client/composer-sync";
import {
  annotationPanelParamsSchema,
  createAnnotationPanelComponent,
} from "./client/panel";
import { createAnnotationPopoverComponent } from "./client/popover";
import { createClientAnnotationStore } from "./client/store";
import {
  getCurrentWebSelectionText,
  getWebLocationHint,
  startWebAnnotationOverlay,
} from "./client/web";
import {
  annotationsAttachmentSource,
  formatAnnotationCountLabel,
} from "./shared/annotations";

const PANEL_ID = "annotations";
const PILL_ID = "annotations";
const ACTION_BOOKMARK_SELECTION = "bookmark-selection";

export default function contribute(client: PluginClientContext) {
  const store = createClientAnnotationStore(client, getWebLocationHint);
  const bookmarkStore = createClientBookmarkStore(client, getWebLocationHint);
  const webOverlay = startWebAnnotationOverlay(store, bookmarkStore);

  const AnnotationPopover = createAnnotationPopoverComponent(store);
  const AnnotationPanel = createAnnotationPanelComponent(store, bookmarkStore);
  const AnnotationComposerSync = createComposerSyncComponent(
    store,
    bookmarkStore,
    webOverlay.refresh,
  );

  client.addAttachmentSource(annotationsAttachmentSource);
  client.addComposerItem({
    id: "annotation-sync",
    Component: AnnotationComposerSync,
  });
  client.addAgentPanel({
    id: PANEL_ID,
    title: "Annotations",
    icon: "MessageSquareText",
    params: annotationPanelParamsSchema,
    Component: AnnotationPanel,
  });

  // Track live agents and manage one composer pill per agent (non-web).
  const pills = new Map<string, PluginButtonRegistration>();
  const layoutUnsubs = new Map<string, () => void>();
  let stopped = false;
  const lifetime = new AbortController();

  const isWeb = Platform.OS === "web";

  const pillPresentation = (agentId: string) => {
    const count = store.getAnnotations(agentId).length;
    const label = count > 0 ? formatAnnotationCountLabel(count) : "Annotate";
    const visible = !isWeb;
    return {
      title: count > 0 ? `${label} (click to review or edit)` : "Annotate conversation",
      label,
      visible,
    };
  };

  const watchWorkspaceLayout = (workspaceId: string) => {
    if (stopped || layoutUnsubs.has(workspaceId)) return;
    try {
      const handle = client.workspaceLayout(workspaceId);
      const unsub = handle.subscribe(() => {
        if (stopped) return;
        store.noteActiveWorkspace(workspaceId);
        bookmarkStore.noteActiveWorkspace(workspaceId);
        const state = handle.get();
        const focusedTab = state.focusedTabId
          ? state.tabs.find((t) => t.id === state.focusedTabId)
          : undefined;
        const tabAgentId = focusedTab?.params?.agentId;
        if (typeof tabAgentId === "string" && tabAgentId.length > 0) {
          store.noteFocusedAgent(tabAgentId);
          bookmarkStore.noteFocusedAgent(tabAgentId);
        }
        webOverlay.refresh();
      });
      layoutUnsubs.set(workspaceId, unsub);
    } catch {
      // Workspace may not be ready on this client yet.
    }
  };

  const registerAgentPill = (agent: { id: string; workspaceId?: string | null }) => {
    if (stopped || !agent.workspaceId) return;
    const workspaceId = agent.workspaceId;
    store.setAgentWorkspace(agent.id, workspaceId);
    bookmarkStore.setAgentWorkspace(agent.id, workspaceId);
    watchWorkspaceLayout(workspaceId);

    const existing = pills.get(agent.id);
    if (existing) {
      existing.update(pillPresentation(agent.id));
      return;
    }

    const presentation = pillPresentation(agent.id);
    const registration = client.addComposerPill({
      id: PILL_ID,
      workspaceId,
      agentId: agent.id,
      button: {
        title: presentation.title,
        icon: "MessageSquareText",
        label: presentation.label,
        visible: presentation.visible,
        behavior: {
          kind: "popover",
          Content: AnnotationPopover,
        },
      },
    });
    pills.set(agent.id, registration);
  };

  const removeAgentPill = (agentId: string) => {
    pills.get(agentId)?.remove();
    pills.delete(agentId);
    store.removeTrackedAgent(agentId);
    bookmarkStore.removeTrackedAgent(agentId);
  };

  const unsubStore = store.subscribe(() => {
    if (stopped) return;
    for (const [agentId, pill] of pills.entries()) {
      pill.update(pillPresentation(agentId));
    }
  });

  void client.paseo.agents
    .list({ subscribe: {}, signal: lifetime.signal })
    .then(({ subscription }) => {
      subscription.subscribe({
        snapshot: ({ entries }) => {
          if (stopped) return;
          const nextIds = new Set<string>();
          const tracked: Array<{ agentId: string; workspaceId: string }> = [];
          for (const { agent } of entries) {
            if (!agent.workspaceId) continue;
            nextIds.add(agent.id);
            tracked.push({ agentId: agent.id, workspaceId: agent.workspaceId });
            registerAgentPill(agent);
          }
          for (const agentId of Array.from(pills.keys())) {
            if (!nextIds.has(agentId)) {
              removeAgentPill(agentId);
            }
          }
          store.replaceTrackedAgents(tracked);
          bookmarkStore.replaceTrackedAgents(tracked);
          const focused =
            store.resolveFocusedAgentId() ?? bookmarkStore.resolveFocusedAgentId();
          if (focused) {
            void bookmarkStore.ensureLoaded(focused);
          }
          webOverlay.refresh();
        },
        update: (message) => {
          if (stopped || message.type !== "agent_update") return;
          const update = message.payload;
          if (update.kind === "remove") {
            removeAgentPill(update.agentId);
          } else {
            registerAgentPill(update.agent);
          }
          webOverlay.refresh();
        },
      });
    })
    .catch((error) => {
      if (!stopped) console.error("[paseo-annotation] Agent observation failed", error);
    });

  const openPanel = (
    agentId: string,
    workspaceLayout: ReturnType<PluginClientContext["workspaceLayout"]>,
    tab: "annotations" | "bookmarks",
  ) => {
    store.noteFocusedAgent(agentId);
    bookmarkStore.noteFocusedAgent(agentId);
    workspaceLayout.open(
      { panelId: PANEL_ID, params: { agentId, tab } },
      { placement: { type: "beside" } },
    );
  };

  const runBookmarkOrOpenPanel = async (
    agentId: string,
    workspaceLayout: ReturnType<PluginClientContext["workspaceLayout"]>,
  ) => {
    store.noteFocusedAgent(agentId);
    bookmarkStore.noteFocusedAgent(agentId);
    const saved = await webOverlay.bookmarkCurrentSelection();
    if (saved) return;
    openPanel(agentId, workspaceLayout, "bookmarks");
  };

  // Slash command: /annotate [optional comment]
  client.addSlashCommand({
    name: "annotate",
    description: "Annotate selected text or open the annotations panel",
    argumentHint: "[comment]",
    context: "agent",
    onSubmit({ args, agent, workspaceLayout }) {
      store.noteFocusedAgent(agent.id);
      bookmarkStore.noteFocusedAgent(agent.id);
      const selected = getCurrentWebSelectionText();
      if (selected) {
        if (args.trim().length > 0) {
          store.addAnnotation({
            agentId: agent.id,
            selectedText: selected,
            comment: args.trim(),
          });
          return;
        }
        if (webOverlay.openForCurrentSelection()) {
          return;
        }
      }
      openPanel(agent.id, workspaceLayout, "annotations");
    },
  });

  // Slash command: /bookmark
  client.addSlashCommand({
    name: "bookmark",
    description: "Bookmark selected text or open the bookmarks tab",
    argumentHint: "",
    context: "agent",
    async onSubmit({ agent, workspaceLayout }) {
      await runBookmarkOrOpenPanel(agent.id, workspaceLayout);
    },
  });

  // Command Center actions for annotations.
  client.addCommandCenterItem({
    id: "annotate-selection",
    title: "Annotate selected text",
    icon: "MessageSquareText",
    keywords: ["comment", "quote", "review", "codex"],
    context: "agent",
    onSelect({ agent, workspaceLayout }) {
      store.noteFocusedAgent(agent.id);
      bookmarkStore.noteFocusedAgent(agent.id);
      if (webOverlay.openForCurrentSelection()) {
        return;
      }
      openPanel(agent.id, workspaceLayout, "annotations");
    },
  });

  client.addCommandCenterItem({
    id: "insert-annotations",
    title: "Insert annotations into prompt",
    icon: "CornerDownLeft",
    keywords: ["annotations", "comment", "submit"],
    context: "agent",
    async onSelect({ agent }) {
      await store.insertIntoComposerPrompt(agent.id);
    },
  });

  client.addCommandCenterItem({
    id: "clear-annotations",
    title: "Clear all annotations",
    icon: "Trash2",
    keywords: ["annotations", "reset", "remove"],
    context: "agent",
    onSelect({ agent }) {
      store.clearForAgent(agent.id);
    },
  });

  // Action + customizable shortcut (Alt+Shift+B) + Command Center items for bookmarks.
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
    title: "Open bookmarks",
    icon: "Bookmark",
    keywords: ["bookmarks", "saved", "list", "rail", "jump", "annotations"],
    context: "agent",
    onSelect({ agent, workspaceLayout }) {
      openPanel(agent.id, workspaceLayout, "bookmarks");
    },
  });

  client.addCommandCenterItem({
    id: "clear-bookmarks",
    title: "Clear all bookmarks",
    icon: "Trash2",
    keywords: ["bookmarks", "clear", "reset", "remove"],
    context: "agent",
    async onSelect({ agent }) {
      await bookmarkStore.clearForAgent(agent.id);
    },
  });

  return () => {
    stopped = true;
    lifetime.abort();
    unsubStore();
    webOverlay.dispose();
    for (const unsub of layoutUnsubs.values()) {
      unsub();
    }
    layoutUnsubs.clear();
    for (const pill of pills.values()) {
      pill.remove();
    }
    pills.clear();
  };
}
