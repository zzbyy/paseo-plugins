# paseo-bookmark

Lightweight persistent passage bookmarks with a right-side quick-jump rail for [Paseo](https://paseo.sh).

Highlight valuable conclusions in long agent conversations, keep them persistently highlighted in warm amber, preview them from a minimal right-side tick rail, and click any tick to smoothly jump back to the exact spot.

## Features

- **One-click selection Bookmark pill (Desktop & Web)**: Highlight text in any agent message to reveal a floating `Bookmark` pill. One click saves the passage, highlights it in warm amber, and adds a tick to the right-side rail.
- **Zero-collision coexistence with `paseo-annotation`**: Automatically detects any visible `paseo-annotation` selection pill near the current selection and aligns `8px` beside it on the same baseline so both pills form a clean pair.
- **Persistent warm-amber highlights**: Bookmarked passages stay highlighted in warm amber (`#F59E0B`) with a crisp bottom accent border, clipped strictly to the chat scroll viewport and automatically re-anchored across scroll, resize, DOM updates, and tab switches.
- **Right-side vertical bookmark rail**:
  - Docks cleanly inside the right edge of the active chat viewport whenever the agent has saved bookmarks.
  - Minimal horizontal tick bars expand smoothly on hover and open a preview popover to the left with full passage text, `#N` index badge, timestamp, **Copy**, **Jump**, and **Delete** controls.
  - Clicking a tick smoothly centers the passage in view and triggers a warm-amber glow pulse — with a saved `scrollRatio` / `scrollTop` fallback for long virtualized transcripts.
- **Persistent disk storage**: Saved per agent as atomic JSON (`0600`) at `~/.local/state/paseo-bookmark/bookmarks.json` (overridable via `PASEO_BOOKMARK_STORE_PATH`). Bookmarks survive new turns, tab switches, browser reloads, and daemon restarts.
- **Cross-platform Bookmarks panel & commands**:
  - `Bookmarks` agent panel built with React Native primitives for desktop, web, and mobile.
  - `/bookmark` slash command.
  - Command Center entries: **Bookmark selected text**, **Open bookmarks panel**, **Clear all bookmarks**.
  - Customizable shortcut: `Alt+Shift+B` (rebindable in `Settings → Shortcuts`).

## Architecture

- `shared/bookmarks.ts` — Zod schemas, `defineRpc` contracts (`bookmarks.list`, `bookmarks.add`, `bookmarks.remove`, `bookmarks.clear`), deduplication keys, and formatting helpers.
- `server/store.ts` & `index.server.ts` — Atomic JSON disk persistence, deduplication, and corruption-resilient loading.
- `client/store.ts` & `client/composer-sync.tsx` — Per-agent reactive store with optimistic updates, server reconciliation, jump handler registry, and theme/focus syncing.
- `client/web.ts` — Web/Desktop-only (`Platform.OS === "web"`) selection pill with `paseo-annotation` collision avoidance, warm-amber highlight overlay, right-side tick rail, hover preview popover, and smooth jump/virtual-scroll fallback.
- `client/panel.tsx` — Cross-platform React Native `Bookmarks` agent panel.
- `index.client.tsx` — Client registration wiring.

## Development

```bash
npm install --include=dev
npm run typecheck
bun test
```
