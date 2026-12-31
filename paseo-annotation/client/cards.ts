/// <reference lib="dom" />
import type { Annotation } from "../shared/annotations";
import { formatAnnotationCountLabel } from "../shared/annotations";

export function visibleCards(width: number, sizes: number[]): number {
  if (sizes.reduce((sum, size) => sum + size, 0) + (sizes.length - 1) * 8 <= width) return sizes.length;
  let used = 0;
  for (let i = 0; i < sizes.length; i++) {
    used += sizes[i] + (i ? 8 : 0);
    if (used + (i + 1 < sizes.length ? 54 : 0) > width) return Math.max(1, i);
  }
  return sizes.length;
}

const pillSelector = '[data-testid="composer-plugin-resource-attachment-pill"]';
const traySelector = '[data-testid="composer-attachment-tray"]';
const icon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 4h12q3 0 3 3v9q0 3-3 3h-3l-3 3-3-3H6q-3 0-3-3V7q0-3 3-3Z"/><path d="M8 9h8m-8 4h5"/></svg>';

export const cardStyles = `
.pa-cards {display:flex;align-items:center;gap:8px;padding:5px 0 0;min-width:0;width:100%;box-sizing:border-box}
.pa-cards button,.pa-clear{font:inherit;color:inherit;cursor:pointer;background:none;border:none}
.pa-cards .pa-tile {position:relative;min-width:0;flex:none;max-width:min(234px,calc(100% - 54px))}
.pa-cards .pa-open{display:flex;align-items:flex-start;gap:6px;text-align:left;width:100%;box-sizing:border-box;padding:7px 10px;border-radius:11px;border:1px solid var(--pa-border);background:var(--pa-bg);font-size:13px;line-height:18px}
.pa-open svg{margin-top:2px;color:var(--pa-muted);flex:none}
.pa-open span{display:block;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pa-open .pa-quote{color:var(--pa-muted);font-weight:400}
.pa-cards .pa-x{display:none;position:absolute;right:-4px;top:-4px;border-radius:50%;height:17px;width:17px;padding:0;font-size:14px;line-height:16px;background:var(--pa-muted);color:var(--pa-bg)}
.pa-tile:hover .pa-x,.pa-tile:focus-within .pa-x{display:block}
.pa-cards .pa-more{border-radius:18px;padding:5px 9px;color:var(--pa-muted);font-size:14px;flex:none}
.pa-cards .pa-open:hover,.pa-cards .pa-more:hover,.pa-list-row:hover,.pa-clear:hover{background:var(--pa-hover)}
[data-pa-replaced]{display:none!important}
`;

export function createCardRow(
  edit: (item: Annotation) => void, remove: (item: Annotation) => void,
  more: (button: HTMLButtonElement) => void, refresh: () => void,
) {
  let row: HTMLDivElement | undefined;
  let replaced: HTMLElement | undefined;
  let previous: readonly Annotation[] | undefined;
  let lastWidth = 0;
  let resize: ResizeObserver | undefined;
  let observer: MutationObserver | undefined;
  function reset() {
    resize?.disconnect();
    replaced?.removeAttribute("data-pa-replaced");
    replaced = undefined;
    row?.remove();
    row = undefined;
    previous = undefined;
  }
  function dispose() {
    observer?.disconnect();
    observer = undefined;
    reset();
  }
  function update(items: readonly Annotation[], palette: {
    foreground: string; foregroundMuted: string; surface: string; surfaceHover: string; border: string;
  }) {
    if (!items.length || !document.querySelectorAll) return dispose();
    // The host mounts its attachment tray asynchronously after addAttachment.
    if (!observer && typeof MutationObserver !== "undefined") {
      observer = new MutationObserver(changes => {
        if ((row && (!row.isConnected || !replaced?.isConnected)) || changes.some(c =>
          !row?.contains(c.target) && ((c.target as Element).closest?.(traySelector) ||
            Array.from(c.addedNodes).some(n => (n as Element).matches?.(traySelector) ||
              (n as Element).querySelector?.(traySelector))))) refresh();
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }
    const label = formatAnnotationCountLabel(items.length);
    const matches = Array.from(document.querySelectorAll<HTMLElement>(traySelector + " " + pillSelector))
      .filter(p => p.closest(traySelector)?.clientWidth && (p.textContent?.includes(label) ||
        Array.from(p.querySelectorAll("[aria-label]")).some(n => n.getAttribute("aria-label")?.includes("Annotations " + label))));
    const pill = matches.length === 1 ? matches[0] : undefined;
    const tray = pill?.closest<HTMLElement>(traySelector);
    if (!tray || !pill) return reset();
    const line = pill.closest<HTMLElement>('[data-testid="attachment-line"]');
    // Paseo wraps the pills in AttachmentChips inside a fixed-height line.
    // Collapse the line only if this pill is its sole content at every level.
    let target = pill;
    if (line) {
      let node = pill;
      while (node !== line && node.parentElement?.children.length === 1) {
        node = node.parentElement;
      }
      if (node === line) target = line;
    }
    if (replaced !== target || row?.parentElement !== tray) {
      reset();
      replaced = target;
      target.setAttribute("data-pa-replaced", "");
      row = document.createElement("div");
      row.className = "pa-cards";
      row.addEventListener("click", e => e.stopPropagation());
      row.setAttribute("data-paseo-annotation-ui", "true");
      tray.prepend(row);
      if (typeof ResizeObserver !== "undefined") {
        resize = new ResizeObserver(refresh);
        resize.observe(tray);
      }
    }
    if (!row) return;
    row.style.color = palette.foreground;
    row.style.setProperty("--pa-bg", palette.surface);
    row.style.setProperty("--pa-muted", palette.foregroundMuted);
    row.style.setProperty("--pa-hover", palette.surfaceHover);
    row.style.setProperty("--pa-border", palette.border);
    const width = row.clientWidth || tray.clientWidth;
    if (items === previous && width === lastWidth) return;
    previous = items;
    lastWidth = width;
    row.replaceChildren();
    const tiles = items.map((item, i) => {
      const tile = document.createElement("div");
      tile.className = "pa-tile";
      const open = document.createElement("button");
      open.className = "pa-open";
      open.type = "button";
      open.setAttribute("aria-label", `Edit annotation ${i + 1}: ${item.comment || item.selectedText}`);
      open.innerHTML = icon;
      const lines = document.createElement("span");
      const title = document.createElement("span");
      title.style.fontWeight = "600";
      title.textContent = item.comment || (item.images?.length ? "Image" : "Selected text");
      const quote = document.createElement("span");
      quote.className = "pa-quote";
      quote.textContent = "“" + item.selectedText + "”";
      lines.append(title, quote);
      open.append(lines);
      open.onclick = () => edit(item);
      const x = document.createElement("button");
      x.type = "button";
      x.className = "pa-x";
      x.textContent = "×";
      x.setAttribute("aria-label", `Remove annotation ${i + 1}`);
      x.onclick = () => remove(item);
      tile.append(open, x);
      row!.append(tile);
      return tile;
    });
    const count = visibleCards(width, tiles.map(tile => tile.getBoundingClientRect().width));
    tiles.slice(count).forEach(tile => tile.remove());
    if (count < items.length) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "pa-more";
      button.textContent = "+" + (items.length - count);
      button.setAttribute("aria-label", "Show all " + label);
      button.onclick = () => more(button);
      row.append(button);
    }
  }
  return { update, dispose };
}
