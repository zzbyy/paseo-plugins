import type { PluginAgentPanelProps } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { z } from "zod";
import { type BookmarkStore, useAgentBookmarks } from "./bookmark-store";
import { BookmarksListView } from "./bookmarks-view";
import { AnnotationsListView } from "./popover";
import { type AnnotationStore, useAgentAnnotations } from "./store";

export const annotationPanelParamsSchema = z.object({
  tab: z.enum(["annotations", "bookmarks"]).optional(),
});

export type AnnotationPanelTab = "annotations" | "bookmarks";
export type AnnotationPanelParams = z.infer<typeof annotationPanelParamsSchema>;

const AMBER_PRIMARY = "#F59E0B";
const AMBER_BADGE_BG = "rgba(245, 158, 11, 0.16)";
const AMBER_BADGE_BORDER = "rgba(245, 158, 11, 0.34)";

export function createAnnotationPanelComponent(
  store: AnnotationStore,
  bookmarkStore: BookmarkStore,
) {
  return function AnnotationPanel({
    params,
    revision,
    theme,
    layout,
    tab,
  }: PluginAgentPanelProps<AnnotationPanelParams>) {
    const agentId = params.agentId;
    const requestedTab: AnnotationPanelTab =
      params.tab === "bookmarks" ? "bookmarks" : "annotations";
    const [activeTab, setActiveTab] = useState<AnnotationPanelTab>(requestedTab);

    const annotations = useAgentAnnotations(store, agentId);
    const bookmarks = useAgentBookmarks(bookmarkStore, agentId);
    const { setTitle } = tab;

    useEffect(() => {
      if (params.tab === "bookmarks" || params.tab === "annotations") {
        setActiveTab(params.tab);
      }
    }, [params.tab, revision]);

    useEffect(() => {
      void bookmarkStore.ensureLoaded(agentId);
    }, [agentId]);

    useEffect(() => {
      if (activeTab === "bookmarks") {
        setTitle(bookmarks.length > 0 ? `Bookmarks (${bookmarks.length})` : "Bookmarks");
      } else {
        setTitle(
          annotations.length > 0 ? `Annotations (${annotations.length})` : null,
        );
      }
    }, [activeTab, annotations.length, bookmarks.length, setTitle]);

    const smSize = theme.fontSize?.sm ?? 12;
    const padX = layout.compact ? 12 : 16;

    const renderTabButton = (
      id: AnnotationPanelTab,
      label: string,
      iconName: "MessageSquareText" | "Bookmark",
      count: number,
    ) => {
      const isActive = activeTab === id;
      const isBookmarkTab = id === "bookmarks";
      return (
        <Pressable
          key={id}
          accessibilityRole="tab"
          accessibilityState={{ selected: isActive }}
          onPress={() => setActiveTab(id)}
          style={{
            flex: 1,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
            paddingVertical: 7,
            paddingHorizontal: 10,
            borderRadius: 7,
            backgroundColor: isActive ? theme.colors.surface0 : "transparent",
            borderWidth: 1,
            borderColor: isActive ? theme.colors.border : "transparent",
          }}
        >
          <Icon
            name={iconName}
            size={14}
            color={
              isActive
                ? isBookmarkTab
                  ? AMBER_PRIMARY
                  : theme.colors.foreground
                : theme.colors.foregroundMuted
            }
          />
          <Text
            style={{
              color: isActive ? theme.colors.foreground : theme.colors.foregroundMuted,
              fontSize: smSize,
              fontWeight: isActive ? "600" : "500",
            }}
          >
            {label}
          </Text>
          {count > 0 ? (
            <View
              style={{
                paddingHorizontal: 6,
                paddingVertical: 1,
                borderRadius: 999,
                backgroundColor: isBookmarkTab
                  ? AMBER_BADGE_BG
                  : theme.colors.surface2,
                borderWidth: isBookmarkTab ? 1 : 0,
                borderColor: isBookmarkTab ? AMBER_BADGE_BORDER : "transparent",
              }}
            >
              <Text
                style={{
                  color: isBookmarkTab ? AMBER_PRIMARY : theme.colors.foreground,
                  fontSize: Math.max(10, smSize - 1),
                  fontWeight: "600",
                }}
              >
                {count}
              </Text>
            </View>
          ) : null}
        </Pressable>
      );
    };

    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.surface0 }}>
        <View
          style={{
            paddingHorizontal: padX,
            paddingVertical: layout.compact ? 8 : 10,
            borderBottomWidth: 1,
            borderBottomColor: theme.colors.border,
            backgroundColor: theme.colors.surface0,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              gap: 4,
              padding: 3,
              borderRadius: 9,
              backgroundColor: theme.colors.surface1,
              borderWidth: 1,
              borderColor: theme.colors.border,
            }}
          >
            {renderTabButton(
              "annotations",
              "Annotations",
              "MessageSquareText",
              annotations.length,
            )}
            {renderTabButton("bookmarks", "Bookmarks", "Bookmark", bookmarks.length)}
          </View>
        </View>

        <View style={{ flex: 1 }}>
          {activeTab === "bookmarks" ? (
            <BookmarksListView
              store={bookmarkStore}
              agentId={agentId}
              theme={theme}
              layout={layout}
            />
          ) : (
            <AnnotationsListView
              store={store}
              agentId={agentId}
              theme={theme}
              layout={layout}
            />
          )}
        </View>
      </View>
    );
  };
}
