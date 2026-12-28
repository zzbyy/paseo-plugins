# paseo-plugins

Personal [Paseo](https://paseo.sh) plugins organized in independent subdirectories.

## Plugins

- [`paseo-annotation/`](./paseo-annotation/) — Codex-style inline conversation annotations for Paseo agent sessions (numbered highlights, inline comment bar, image attachments, and composer popover).
- [`paseo-bookmark/`](./paseo-bookmark/) — Persistent conversation bookmarks for Paseo agent sessions (one-click selection bookmarking alongside Annotation, warm-amber highlights, right-side bookmark rail with hover preview popover, and click-to-jump navigation).

## Installation

Each subdirectory is a self-contained Paseo plugin with its own `paseo-plugin.json` and `package.json`:

```bash
git clone https://github.com/zzbyy/paseo-plugins.git
paseo plugin install "$(pwd)/paseo-plugins/paseo-annotation"
paseo plugin install "$(pwd)/paseo-plugins/paseo-bookmark"
```
