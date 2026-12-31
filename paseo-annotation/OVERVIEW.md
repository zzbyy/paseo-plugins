Annotation adds Codex-style inline text annotations and persistent conversation bookmarks to Paseo agent sessions. Select text anywhere in a session to attach an optional comment (submitted with your next message) or save a persistent bookmark with warm-amber highlights, a right-side hairline navigation rail, hover previews, and click-to-jump.

## How it works

On Paseo desktop and web, selecting text in an agent conversation opens a unified floating pill with **Add to chat**, **Quick add**, and **Bookmark**:

- **Annotations**: Choosing **Add to chat** (or pressing `Alt+A` / `Cmd+Shift+A`) opens an inline comment bar with clipboard image paste support. Confirmed annotations appear as numbered blue badges and compact cards above the composer, attach automatically to your draft, and clear after the prompt is submitted.
- **Bookmarks**: Choosing **Bookmark** (or pressing `Alt+Shift+B` or running `/bookmark`) saves the passage persistently across turns and restarts. Saved passages highlight in warm amber and appear on a minimal right-edge hairline rail with hover preview cards (copy, jump, delete) and smooth click-to-jump navigation.
- **Unified Panel**: A single agent panel beside the chat offers **Annotations** and **Bookmarks** tabs so you can review, edit, jump to, or clear either list without taking extra tab space. On mobile and native layouts, the composer pill and panel also let you pick recent assistant paragraphs to annotate manually.

## Setup and requirements

Requires Paseo daemon and app version 0.22.4 or later. No external accounts, tokens, or extra configuration are required.

## Capabilities, data, and limits

- Registers a composer attachment source, a composer pill popover per live agent (on non-web clients), a unified agent panel (`Annotations` / `Bookmarks` tabs), `/annotate` and `/bookmark` slash commands, the `Alt+Shift+B` bookmark shortcut, and Command Center actions in agent context.
- Keeps annotations in memory on the client and mirrors them to the local plugin daemon subprocess for attachment search, clearing them automatically on prompt submit, chip dismissal, or agent archive.
- Persists bookmarks locally in `~/.local/state/paseo-annotation/bookmarks.json` with `0600` permissions (automatically migrating any existing `~/.local/state/paseo-bookmark/bookmarks.json`). No data is sent to any external service.
- Inline DOM highlights, floating selection controls, and the bookmark rail run on web and desktop clients only and do not mutate React-managed transcript nodes. Highlights re-anchor by surrounding text context when tabs remount.
