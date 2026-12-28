Bookmark highlights and saves key passages in Paseo agent conversations so important conclusions stay easy to find across long sessions.

## How it works

On Paseo desktop and web, selecting text in an agent conversation reveals a floating Bookmark pill. Clicking Bookmark saves the passage immediately with surrounding text context and scroll position, highlights it in warm amber, and adds a horizontal tick to a minimal vertical rail docked along the right edge of the chat.

Hovering any tick on the right-side rail opens a preview popover showing the full passage, timestamp, and actions to copy, jump, or delete. Clicking a tick smoothly scrolls back to the passage and flashes the amber highlight. If a passage is temporarily scrolled out of a virtualized transcript, Bookmark jumps to the saved scroll region, re-anchors the text, and centers it.

When used alongside Annotation, the Bookmark pill detects any nearby selection toolbar and aligns beside it without overlapping.

A cross-platform Bookmarks agent panel lists saved passages chronologically on desktop, web, and mobile clients.

## Setup and requirements

Requires Paseo daemon and app version 0.22.4 or later. No external accounts, tokens, or extra configuration are required.

The default storage location on the daemon host can be overridden with the `PASEO_BOOKMARK_STORE_PATH` environment variable.

## Capabilities, data, and limits

- Registers an agent panel (`Bookmarks`), the `/bookmark` slash command, Command Center entries in agent context, and a rebindable `Alt+Shift+B` keyboard shortcut for bookmarking the current selection.
- Stores bookmarks locally on the daemon host in `~/.local/state/paseo-bookmark/bookmarks.json` with `0600` file permissions. No data is sent to any external service.
- Bookmarks persist across new chat turns, tab switches, browser reloads, and daemon restarts until explicitly deleted or cleared.
- Inline DOM highlights, the floating selection pill, and the right-side bookmark rail run on web and desktop clients only and do not mutate React-managed transcript nodes.
