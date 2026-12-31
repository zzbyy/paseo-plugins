# paseo-plugins

Personal [Paseo](https://paseo.sh) plugins organized in independent subdirectories.

## Plugins

- [`paseo-annotation/`](./paseo-annotation/) — Codex-style inline conversation annotations & persistent bookmarks for Paseo agent sessions (unified `Add to chat | Quick add | Bookmark` selection pill, numbered comment highlights with image attachments and composer cards, warm-amber persistent bookmark highlights, right-side hairline bookmark rail with hover preview & click-to-jump, and a unified agent panel with `Annotations` / `Bookmarks` tabs).

## Installation

Each subdirectory is a self-contained Paseo plugin with its own `paseo-plugin.json` and `package.json`:

```bash
git clone https://github.com/zzbyy/paseo-plugins.git
paseo plugin install "$(pwd)/paseo-plugins/paseo-annotation"
```
