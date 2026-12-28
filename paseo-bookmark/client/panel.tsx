import type { PluginAgentPanelProps } from "@getpaseo/plugin/client";
import { useEffect, useMemo, useState } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import {
  formatBookmarkCountLabel,
  formatBookmarkTime,
} from "../shared/bookmarks";
import { type BookmarkStore, useAgentBookmarks } from "./store";
import { copyTextToClipboard } from "./web";

const AMBER_PRIMARY = "#F59E0B";
const AMBER_ACCENT_LIGHT = "#D97706";
const AMBER_BADGE_BG = "rgba(245, 158, 11, 0.16)";
const AMBER_BADGE_BORDER = "rgba(245, 158, 11, 0.34)";

export function createBookmarkPanelComponent(store: BookmarkStore) {
  return function BookmarkPanel({
    params,
    theme,
    layout,
    tab,
  }: PluginAgentPanelProps) {
    const agentId = params.agentId;
    const bookmarks = useAgentBookmarks(store, agentId);
    const { setTitle } = tab;
    const [copiedId, setCopiedId] = useState<string | null>(null);
    const [statusHint, setStatusHint] = useState<string | null>(null);
    const isWeb = Platform.OS === "web";

    useEffect(() => {
      store.setTheme(theme);
    }, [theme]);

    useEffect(() => {
      void store.ensureLoaded(agentId);
    }, [agentId]);

    useEffect(() => {
      setTitle(bookmarks.length > 0 ? `Bookmarks (${bookmarks.length})` : null);
    }, [bookmarks.length, setTitle]);

    useEffect(() => {
      if (!copiedId) return;
      const timer = setTimeout(() => setCopiedId(null), 1400);
      return () => clearTimeout(timer);
    }, [copiedId]);

    useEffect(() => {
      if (!statusHint) return;
      const timer = setTimeout(() => setStatusHint(null), 2200);
      return () => clearTimeout(timer);
    }, [statusHint]);

    const sizes = useMemo(
      () => ({
        sm: theme.fontSize?.sm ?? 12,
        base: theme.fontSize?.base ?? 14,
        lg: theme.fontSize?.lg ?? 16,
      }),
      [theme.fontSize],
    );

    const pad = layout.compact ? 14 : 20;

    const handleCopy = async (bookmarkId: string, text: string) => {
      const ok = await copyTextToClipboard(text);
      if (ok) {
        setCopiedId(bookmarkId);
      }
    };

    const handleJump = async (bookmarkId: string) => {
      const ok = await store.jumpToBookmark(agentId, bookmarkId);
      if (!ok) {
        setStatusHint("Open the agent chat tab to scroll to this bookmark.");
      }
    };

    return (
      <View
        style={{
          flex: 1,
          backgroundColor: theme.colors.surface0,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingHorizontal: pad,
            paddingVertical: layout.compact ? 12 : 14,
            borderBottomWidth: 1,
            borderBottomColor: theme.colors.border,
            gap: 12,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
            <Text
              style={{
                color: theme.colors.foreground,
                fontSize: sizes.lg,
                fontWeight: "600",
              }}
            >
              Bookmarks
            </Text>
            <View
              style={{
                paddingHorizontal: 8,
                paddingVertical: 2,
                borderRadius: 999,
                backgroundColor: AMBER_BADGE_BG,
                borderWidth: 1,
                borderColor: AMBER_BADGE_BORDER,
              }}
            >
              <Text
                style={{
                  color: AMBER_ACCENT_LIGHT,
                  fontSize: sizes.sm,
                  fontWeight: "600",
                }}
              >
                {bookmarks.length}
              </Text>
            </View>
          </View>

          {bookmarks.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear all bookmarks"
              onPress={() => {
                void store.clearForAgent(agentId);
              }}
              style={({ pressed }) => ({
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 6,
                borderWidth: 1,
                borderColor: theme.colors.border,
                backgroundColor: pressed ? theme.colors.surface2 : theme.colors.surface1,
              })}
            >
              <Text
                style={{
                  color: theme.colors.statusDanger,
                  fontSize: sizes.sm,
                  fontWeight: "500",
                }}
              >
                Clear all
              </Text>
            </Pressable>
          ) : null}
        </View>

        {statusHint ? (
          <View
            style={{
              paddingHorizontal: pad,
              paddingVertical: 8,
              backgroundColor: theme.colors.surface1,
              borderBottomWidth: 1,
              borderBottomColor: theme.colors.border,
            }}
          >
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: sizes.sm }}>
              {statusHint}
            </Text>
          </View>
        ) : null}

        {bookmarks.length === 0 ? (
          <View
            style={{
              flex: 1,
              alignItems: "center",
              justifyContent: "center",
              paddingHorizontal: pad * 1.5,
              gap: 8,
            }}
          >
            <Text
              style={{
                color: theme.colors.foreground,
                fontSize: sizes.base,
                fontWeight: "600",
                textAlign: "center",
              }}
            >
              No bookmarks in this session
            </Text>
            <Text
              style={{
                color: theme.colors.foregroundMuted,
                fontSize: sizes.sm,
                lineHeight: sizes.sm * 1.55,
                textAlign: "center",
                maxWidth: 320,
              }}
            >
              {isWeb
                ? "Highlight any passage in the conversation and click Bookmark, press Alt+Shift+B, or run /bookmark."
                : "Bookmarks saved on desktop or web appear here and persist across turns and restarts."}
            </Text>
          </View>
        ) : (
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{
              padding: pad,
              gap: 10,
            }}
          >
            <Text
              style={{
                color: theme.colors.foregroundMuted,
                fontSize: sizes.sm,
                marginBottom: 2,
              }}
            >
              {formatBookmarkCountLabel(bookmarks.length)} saved in this conversation
            </Text>

            {bookmarks.map((bookmark, index) => {
              const isCopied = copiedId === bookmark.id;
              return (
                <View
                  key={bookmark.id}
                  style={{
                    backgroundColor: theme.colors.surface1,
                    borderWidth: 1,
                    borderColor: theme.colors.border,
                    borderRadius: 10,
                    padding: layout.compact ? 12 : 14,
                    gap: 10,
                  }}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <View
                        style={{
                          paddingHorizontal: 7,
                          paddingVertical: 2,
                          borderRadius: 6,
                          backgroundColor: AMBER_BADGE_BG,
                          borderWidth: 1,
                          borderColor: AMBER_BADGE_BORDER,
                        }}
                      >
                        <Text
                          style={{
                            color: AMBER_PRIMARY,
                            fontSize: sizes.sm,
                            fontWeight: "700",
                          }}
                        >
                          #{index + 1}
                        </Text>
                      </View>
                      <Text
                        style={{
                          color: theme.colors.foregroundMuted,
                          fontSize: sizes.sm,
                        }}
                      >
                        {formatBookmarkTime(bookmark.createdAt)}
                      </Text>
                    </View>

                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      {isWeb ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Jump to bookmark ${index + 1}`}
                          onPress={() => {
                            void handleJump(bookmark.id);
                          }}
                          style={({ pressed }) => ({
                            paddingHorizontal: 9,
                            paddingVertical: 4,
                            borderRadius: 6,
                            borderWidth: 1,
                            borderColor: AMBER_BADGE_BORDER,
                            backgroundColor: pressed
                              ? AMBER_BADGE_BG
                              : theme.colors.surface2,
                          })}
                        >
                          <Text
                            style={{
                              color: AMBER_PRIMARY,
                              fontSize: sizes.sm,
                              fontWeight: "600",
                            }}
                          >
                            Jump
                          </Text>
                        </Pressable>
                      ) : null}

                      {isWeb ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Copy bookmark ${index + 1}`}
                          onPress={() => {
                            void handleCopy(bookmark.id, bookmark.selectedText);
                          }}
                          style={({ pressed }) => ({
                            paddingHorizontal: 9,
                            paddingVertical: 4,
                            borderRadius: 6,
                            borderWidth: 1,
                            borderColor: theme.colors.border,
                            backgroundColor: pressed
                              ? theme.colors.surface2
                              : theme.colors.surface0,
                          })}
                        >
                          <Text
                            style={{
                              color: isCopied
                                ? theme.colors.statusSuccess
                                : theme.colors.foregroundMuted,
                              fontSize: sizes.sm,
                              fontWeight: "500",
                            }}
                          >
                            {isCopied ? "Copied" : "Copy"}
                          </Text>
                        </Pressable>
                      ) : null}

                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Delete bookmark ${index + 1}`}
                        onPress={() => {
                          void store.removeBookmark(agentId, bookmark.id);
                        }}
                        style={({ pressed }) => ({
                          paddingHorizontal: 9,
                          paddingVertical: 4,
                          borderRadius: 6,
                          borderWidth: 1,
                          borderColor: theme.colors.border,
                          backgroundColor: pressed
                            ? theme.colors.surface2
                            : theme.colors.surface0,
                        })}
                      >
                        <Text
                          style={{
                            color: theme.colors.statusDanger,
                            fontSize: sizes.sm,
                            fontWeight: "500",
                          }}
                        >
                          Delete
                        </Text>
                      </Pressable>
                    </View>
                  </View>

                  <View
                    style={{
                      borderLeftWidth: 2.5,
                      borderLeftColor: AMBER_PRIMARY,
                      paddingLeft: 10,
                    }}
                  >
                    <Text
                      style={{
                        color: theme.colors.foreground,
                        fontSize: sizes.base,
                        lineHeight: sizes.base * 1.5,
                      }}
                    >
                      {bookmark.selectedText}
                    </Text>
                  </View>
                </View>
              );
            })}
          </ScrollView>
        )}
      </View>
    );
  };
}
