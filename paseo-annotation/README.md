# paseo-annotation

Codex-style inline conversation annotations and persistent bookmarks for [Paseo](https://paseo.sh).

Select any snippet in an agent session to either attach an inline comment (submitted together with your next message) or save a persistent bookmark (highlighted in warm amber, indexed on a right-side hairline rail with hover preview and click-to-jump).

## Features

- **Unified inline text selection toolbar (Desktop & Web)**: Highlight text in an agent conversation to reveal a single floating **`Add to chat` | `Quick add` | `Bookmark`** pill.
- **Inline comment bar & image attachments**: Clicking `Add to chat` (or pressing `Alt+A` / `Cmd+Shift+A` / `Ctrl+Shift+A`) opens a floating `"Add a comment or paste an image…"` bar above the highlighted text. Press `Enter` to save (`Shift+Enter` for newline, IME-safe for CJK input) or `Esc` to cancel.
- **React-safe highlights & numbered badges**: Annotated passages stay marked with clickable numbered blue badges (`1`, `2`, ...) rendered in a non-mutating overlay layer. Click any badge or composer card to jump back and edit or delete its comment.
- **Composer attachment cards & popover**:
  - Annotations attach automatically to the composer and submit cleanly with your next message.
  - Submitting your prompt or dismissing the attachment automatically clears annotations and their badges.
- **Persistent bookmarks, hairline rail & click-to-jump**:
  - Clicking `Bookmark` in the selection pill, pressing `Alt+Shift+B`, or running `/bookmark` saves the passage persistently to `~/.local/state/paseo-annotation/bookmarks.json` (automatically migrating legacy `~/.local/state/paseo-bookmark/bookmarks.json` if present).
  - Bookmarks persist across turns, reloads, and daemon restarts — never cleared on prompt submit.
  - Saved passages are highlighted in warm amber and indexed on a transparent right-edge hairline rail; hover any tick to preview, copy, jump, or delete; click to scroll smoothly back to the exact passage (with virtual-scroll `scrollRatio` fallback).
- **Unified Agent Panel (`Annotations` | `Bookmarks` tabs)**:
  - A single agent panel beside the conversation switches between **Annotations** and **Bookmarks** with live counts.
- **Slash commands & Command Center**:
  - `/annotate [comment]` — annotates the current selection (or opens the panel on the `Annotations` tab).
  - `/bookmark` — bookmarks the current selection (or opens the panel on the `Bookmarks` tab).
  - Customizable shortcut `Alt+Shift+B` (`bookmark-selection`).
  - Command Center actions: **Annotate selected text**, **Insert annotations into prompt**, **Clear all annotations**, **Bookmark selected text**, **Open bookmarks**, and **Clear all bookmarks**.

## Installation

Requires **Paseo >= 0.22.4** with plugins enabled (`Settings → Plugins → Enable plugins`).

```bash
git clone https://github.com/zzbyy/paseo-plugins.git
cd paseo-plugins/paseo-annotation
paseo plugin install "$(pwd)"
```

After making edits locally:

```bash
npm run typecheck
bun test
paseo plugin reload paseo-annotation
```

## Development

```bash
npm install --include=dev
npm run typecheck
bun test
```

## Architecture

- `shared/annotations.ts` & `shared/bookmarks.ts` — Zod schemas, RPC contracts, attachment source definition, and formatting helpers.
- `server/store.ts`, `server/bookmark-store.ts`, `server/images.ts` & `index.server.ts` — Daemon-side in-memory annotation store (cleared on `agent.turn.before` / `agent.archive.after`), image upload helper, and atomic `0600` disk-persisted bookmark store.
- `client/store.ts`, `client/bookmark-store.ts` & `client/composer-sync.tsx` — Per-agent reactive stores, focused agent resolution, theme sync, and composer attachment lifecycle sync.
- `client/web.ts` & `client/cards.ts` — Web/Electron-only (`Platform.OS === "web"`) unified selection pill, floating comment bar, numbered badges, composer cards, warm-amber bookmark highlights, right-side hairline rail, hover preview popover, and click-to-jump navigation.
- `client/panel.tsx`, `client/popover.tsx` & `client/bookmarks-view.tsx` — Cross-platform React Native UI for the unified `Annotations | Bookmarks` agent panel and mobile/native popover.
- `index.client.tsx` — Registers attachment source, composer pill, headless composer sync item, unified agent panel, `/annotate` & `/bookmark` slash commands, `Alt+Shift+B` action/keybinding, and Command Center actions.
