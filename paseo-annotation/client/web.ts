import { Platform } from "react-native";
import { type Annotation } from "../shared/annotations";
import {
  type Bookmark,
  formatBookmarkTime,
  truncateBookmarkText,
} from "../shared/bookmarks";
import type { BookmarkStore } from "./bookmark-store";
import { cardStyles, createCardRow } from "./cards";
import { ImageDraft } from "./images";
import type { AnnotationStore } from "./store";

// This plugin typechecks without the DOM library. Declare only the minimal DOM shapes used here.

export interface WebRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

interface WebStyle {
  [prop: string]: string;
}

export interface WebNode {
  nodeType: number;
  textContent: string | null;
  parentElement: WebElement | null;
  isConnected?: boolean;
}

export interface WebElement extends WebNode {
  tagName: string;
  checkVisibility?(options: { opacityProperty: boolean; visibilityProperty: boolean }): boolean;
  style: WebStyle;
  className: string;
  innerHTML: string;
  scrollTop: number;
  scrollHeight: number;
  scrollWidth: number;
  clientHeight: number;
  clientWidth: number;
  value?: string;
  placeholder?: string;
  rows?: number;
  title: string;
  setAttribute(name: string, value: string): void;
  getAttribute(name: string): string | null;
  removeAttribute(name: string): void;
  closest(selector: string): WebElement | null;
  contains(node: WebNode | null): boolean;
  appendChild<T extends WebNode>(child: T): T;
  remove(): void;
  focus(): void;
  select?(): void;
  scrollTo?(options: { top?: number; left?: number; behavior?: "auto" | "smooth" }): void;
  getBoundingClientRect(): WebRect;
  addEventListener(type: string, listener: (event: WebEvent) => void, capture?: boolean): void;
  removeEventListener(type: string, listener: (event: WebEvent) => void, capture?: boolean): void;
  querySelectorAll?(selector: string): Iterable<WebElement>;
}

interface WebEvent {
  type: string;
  target: WebNode | null;
  key?: string;
  keyCode?: number;
  shiftKey?: boolean;
  altKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  isComposing?: boolean;
  preventDefault(): void;
  stopPropagation(): void;
}

export interface WebRange {
  collapsed: boolean;
  startContainer: WebNode;
  startOffset: number;
  endContainer: WebNode;
  endOffset: number;
  commonAncestorContainer: WebNode;
  cloneRange(): WebRange;
  toString(): string;
  getBoundingClientRect(): WebRect;
  getClientRects(): { length: number; [index: number]: WebRect };
  setStart(node: WebNode, offset: number): void;
  setEnd(node: WebNode, offset: number): void;
}

interface WebSelection {
  isCollapsed: boolean;
  rangeCount: number;
  anchorNode: WebNode | null;
  focusNode: WebNode | null;
  toString(): string;
  getRangeAt(index: number): WebRange;
  removeAllRanges(): void;
}

interface WebTreeWalker {
  nextNode(): WebNode | null;
}

export interface WebDocument {
  body: WebElement | null;
  createElement(tagName: string): WebElement;
  createRange(): WebRange;
  createTreeWalker(root: WebNode, whatToShow: number): WebTreeWalker;
  querySelectorAll?(selector: string): Iterable<WebElement>;
  addEventListener(type: string, listener: (event: WebEvent) => void, capture?: boolean): void;
  removeEventListener(type: string, listener: (event: WebEvent) => void, capture?: boolean): void;
}

interface WebMutationRecord {
  target: WebNode;
}

interface WebMutationObserver {
  observe(
    target: WebNode,
    options: { childList?: boolean; subtree?: boolean; characterData?: boolean },
  ): void;
  disconnect(): void;
}

interface WebWindow {
  innerWidth: number;
  innerHeight: number;
  location?: { href?: string };
  navigator?: {
    clipboard?: {
      writeText?(text: string): Promise<void>;
    };
  };
  matchMedia?(query: string): { matches: boolean };
  MutationObserver?: new (
    callback: (records: WebMutationRecord[]) => void,
  ) => WebMutationObserver;
  getSelection(): WebSelection | null;
  getComputedStyle(el: WebElement): {
    overflowY?: string;
    overflowX?: string;
    overflow?: string;
    cursor?: string;
    pointerEvents?: string;
    opacity?: string;
    visibility?: string;
    display?: string;
  };
  requestAnimationFrame(cb: () => void): number;
  cancelAnimationFrame(id: number): void;
  setTimeout(cb: () => void, ms: number): number;
  clearTimeout(id: number): void;
  addEventListener(type: string, listener: (event: WebEvent) => void, capture?: boolean): void;
  removeEventListener(type: string, listener: (event: WebEvent) => void, capture?: boolean): void;
}

export const UI_ATTR = "data-paseo-annotation-ui";
export const BOOKMARK_UI_ATTR = "data-paseo-bookmark-ui";
const HOVER_CARD_ATTR = "data-paseo-annotation-hover-card";
const SELECTION_PILL_ATTR = "data-paseo-selection-pill";
const RAIL_ATTR = "data-paseo-bookmark-rail";
const POPOVER_ATTR = "data-paseo-bookmark-popover";
const TICK_ATTR = "data-paseo-bookmark-tick";

const NODE_FILTER_SHOW_TEXT = 4;
const CONTEXT_WINDOW_CHARS = 32;
const RAIL_WIDTH = 24;
const RAIL_EDGE_INSET = 14;

const OVERLAY_STYLES_CSS = `
.pa-preview {display:none}
.pa-bubble:hover .pa-preview,.pa-bubble:focus-visible .pa-preview {display:block}
@keyframes pa-pop-in {
  0% {
    opacity: 0;
    transform: translateY(6px) scale(0.96);
  }
  100% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}
@keyframes pa-pop-out {
  0% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
  100% {
    opacity: 0;
    transform: translateY(4px) scale(0.97);
  }
}
@keyframes pa-card-in {
  0% {
    opacity: 0;
    transform: translateY(8px) scale(0.98);
  }
  100% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}
@keyframes pa-badge-in {
  0% {
    opacity: 0;
    transform: scale(0.45);
  }
  70% {
    opacity: 1;
    transform: scale(1.08);
  }
  100% {
    opacity: 1;
    transform: scale(1);
  }
}
@keyframes pb-popover-in {
  0% {
    opacity: 0;
    transform: translateX(6px) scale(0.98);
  }
  100% {
    opacity: 1;
    transform: translateX(0) scale(1);
  }
}
@keyframes pb-tick-in {
  0% {
    opacity: 0;
    transform: scaleX(0.35);
  }
  100% {
    opacity: 1;
    transform: scaleX(1);
  }
}
@keyframes pb-highlight-pulse {
  0% {
    background-color: rgba(245, 158, 11, 0.56);
    box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.42), 0 0 18px rgba(245, 158, 11, 0.48);
  }
  55% {
    background-color: rgba(245, 158, 11, 0.40);
    box-shadow: 0 0 0 5px rgba(245, 158, 11, 0.22), 0 0 22px rgba(245, 158, 11, 0.30);
  }
  100% {
    background-color: rgba(245, 158, 11, 0.24);
    box-shadow: 0 0 0 0 rgba(245, 158, 11, 0);
  }
}
.pa-anim-pop-in {
  animation: pa-pop-in 190ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
  transform-origin: left bottom;
}
.pa-anim-pill-in {
  animation: pa-pop-in 150ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
  transform-origin: center bottom;
}
.pa-anim-pop-out {
  animation: pa-pop-out 120ms ease-out forwards;
  pointer-events: none !important;
}
.pa-anim-card-in {
  animation: pa-card-in 175ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
  transform-origin: left bottom;
}
.pa-anim-badge-in {
  animation: pa-badge-in 220ms cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
}
.pb-anim-popover-in {
  animation: pb-popover-in 155ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
  transform-origin: right center;
}
.pb-anim-tick-in {
  animation: pb-tick-in 210ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
  transform-origin: right center;
}
.pb-highlight-pulse {
  animation: pb-highlight-pulse 1100ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
.pb-tick-bar {
  transition: width 140ms cubic-bezier(0.16, 1, 0.3, 1),
              opacity 140ms ease,
              background-color 140ms ease;
}
.pb-rail::-webkit-scrollbar {
  display: none;
}
.pa-submit-btn {
  transition: transform 120ms cubic-bezier(0.16, 1, 0.3, 1), opacity 120ms ease;
}
.pa-submit-btn:hover {
  transform: scale(1.06);
}
.pa-submit-btn:active {
  transform: scale(0.93);
}
.pa-icon-btn,
.pb-icon-btn {
  transition: background-color 120ms ease, color 120ms ease, transform 120ms ease;
}
.pa-icon-btn:active,
.pb-icon-btn:active {
  transform: scale(0.92);
}
.pa-comment-input::placeholder {
  opacity: 0.68;
}
@media (prefers-reduced-motion: reduce) {
  .pa-anim-pop-in,
  .pa-anim-pill-in,
  .pa-anim-pop-out,
  .pa-anim-card-in,
  .pa-anim-badge-in,
  .pb-anim-popover-in,
  .pb-anim-tick-in,
  .pb-highlight-pulse {
    animation: none !important;
  }
  .pb-tick-bar,
  .pb-rail,
  .pa-icon-btn,
  .pb-icon-btn {
    transition: none !important;
  }
}
`;

function getWebGlobals(): { win: WebWindow; doc: WebDocument } | null {
  if (Platform.OS !== "web") return null;
  const g = globalThis as unknown as { window?: WebWindow; document?: WebDocument };
  if (!g.window || !g.document || !g.document.body) return null;
  return { win: g.window, doc: g.document };
}

export function getWebLocationHint(): string {
  const globals = getWebGlobals();
  return globals?.win.location?.href ?? "";
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  const globals = getWebGlobals();
  if (!globals) return false;
  try {
    const clip =
      globals.win.navigator?.clipboard ??
      (
        globalThis as unknown as {
          navigator?: { clipboard?: { writeText?(t: string): Promise<void> } };
        }
      ).navigator?.clipboard;
    if (clip && typeof clip.writeText === "function") {
      await clip.writeText(text);
      return true;
    }
  } catch {
    // Fallback below if unavailable.
  }
  return false;
}

export function getCurrentWebSelectionText(): string {
  const globals = getWebGlobals();
  if (!globals) return "";
  const sel = globals.win.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return "";
  const range = sel.getRangeAt(0);
  if (
    isExcludedNode(range.commonAncestorContainer) ||
    isExcludedNode(range.startContainer) ||
    isExcludedNode(range.endContainer)
  ) {
    return "";
  }
  return sel.toString().trim();
}

function nodeToElement(node: WebNode | null): WebElement | null {
  if (!node) return null;
  if (node.nodeType === 1) return node as WebElement;
  return node.parentElement;
}

export function isExcludedNode(node: WebNode | null): boolean {
  const el = nodeToElement(node);
  if (!el) return true;
  if (el.closest(`[${UI_ATTR}="true"]`)) return true;
  if (el.closest(`[${BOOKMARK_UI_ATTR}="true"]`)) return true;
  if (
    el.closest(
      'input, textarea, select, option, [contenteditable="true"], [contenteditable=""], [role="textbox"], [role="dialog"], [aria-modal="true"], nav, [role="navigation"]',
    )
  ) {
    return true;
  }
  return false;
}

function isElementVisible(el: WebElement): boolean {
  if (el.isConnected === false) return false;
  if (el.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
  if (
    typeof el.checkVisibility === "function" &&
    el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) === false
  ) {
    return false;
  }
  return true;
}

function extractSelectionContext(range: WebRange): {
  contextBefore?: string;
  contextAfter?: string;
} {
  const startText = range.startContainer.textContent ?? "";
  const endText = range.endContainer.textContent ?? "";
  const before = startText
    .slice(Math.max(0, range.startOffset - CONTEXT_WINDOW_CHARS), range.startOffset)
    .trim();
  const after = endText
    .slice(range.endOffset, range.endOffset + CONTEXT_WINDOW_CHARS)
    .trim();
  return {
    contextBefore: before.length > 0 ? before : undefined,
    contextAfter: after.length > 0 ? after : undefined,
  };
}

function findScrollContainer(win: WebWindow, node: WebNode): WebElement | null {
  let el = nodeToElement(node);
  while (el && el.tagName !== "BODY" && el.tagName !== "HTML") {
    const computed =
      typeof win.getComputedStyle === "function" ? win.getComputedStyle(el) : {};
    const overflowY = computed.overflowY ?? computed.overflow ?? el.style.overflowY ?? "";
    if (
      (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") &&
      el.scrollHeight > el.clientHeight + 2
    ) {
      return el;
    }
    el = el.parentElement;
  }
  return null;
}

function findPrimaryChatScrollContainer(
  win: WebWindow,
  doc: WebDocument,
): WebElement | null {
  if (!doc.body || typeof doc.querySelectorAll !== "function") return null;
  let best: WebElement | null = null;
  let bestScore = -1;

  for (const el of doc.querySelectorAll("div, main, section")) {
    if (
      el.closest(`[${UI_ATTR}="true"]`) ||
      el.closest(`[${BOOKMARK_UI_ATTR}="true"]`) ||
      el.closest('nav, [role="navigation"], [role="dialog"], [aria-modal="true"]')
    ) {
      continue;
    }
    if (!isElementVisible(el)) continue;
    const computed =
      typeof win.getComputedStyle === "function" ? win.getComputedStyle(el) : {};
    const overflowY = computed.overflowY ?? computed.overflow ?? el.style.overflowY ?? "";
    if (overflowY !== "auto" && overflowY !== "scroll" && overflowY !== "overlay") {
      continue;
    }
    if (el.scrollHeight <= el.clientHeight + 2) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width < 220 || rect.height < 180) continue;
    const area = rect.width * rect.height;
    const centerBias = rect.left + rect.width / 2 > win.innerWidth * 0.25 ? 1.15 : 1;
    const score = area * centerBias;
    if (score > bestScore) {
      bestScore = score;
      best = el;
    }
  }
  return best;
}

function intersectRect(a: WebRect, b: WebRect): WebRect | null {
  const left = Math.max(a.left, b.left);
  const top = Math.max(a.top, b.top);
  const right = Math.min(a.right, b.right);
  const bottom = Math.min(a.bottom, b.bottom);
  const width = right - left;
  const height = bottom - top;
  if (width < 1 || height < 1) return null;
  return { left, top, right, bottom, width, height };
}

function isRangeLive(range: WebRange): boolean {
  try {
    if (range.startContainer.isConnected === false || range.endContainer.isConnected === false) {
      return false;
    }
    const rect = range.getBoundingClientRect();
    return rect.width > 0 || rect.height > 0;
  } catch {
    return false;
  }
}

function getRangeAnchorRect(range: WebRange): WebRect {
  const rects = range.getClientRects();
  for (let i = 0; i < rects.length; i += 1) {
    const r = rects[i];
    if (r && r.width >= 1 && r.height >= 1) {
      return r;
    }
  }
  return range.getBoundingClientRect();
}

/**
 * Re-anchors an annotation or bookmark in the current DOM using selectedText plus
 * contextBefore / contextAfter disambiguation.
 */
export function reanchorTextRange(
  doc: WebDocument,
  target: { selectedText: string; contextBefore?: string; contextAfter?: string },
): WebRange | null {
  if (!doc.body) return null;
  const needle = target.selectedText;
  if (!needle) return null;

  interface TextSegment {
    node: WebNode;
    start: number;
    end: number;
  }

  const segments: TextSegment[] = [];
  const parts: string[] = [];
  let cursor = 0;

  const walker = doc.createTreeWalker(doc.body, NODE_FILTER_SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    const text = node.textContent ?? "";
    if (text.length > 0 && !isExcludedNode(node)) {
      segments.push({ node, start: cursor, end: cursor + text.length });
      parts.push(text);
      cursor += text.length;
    }
    node = walker.nextNode();
  }

  if (segments.length === 0) return null;
  const fullText = parts.join("");

  let bestIdx = -1;
  let bestScore = -1;
  let searchFrom = 0;
  while (searchFrom <= fullText.length - needle.length) {
    const idx = fullText.indexOf(needle, searchFrom);
    if (idx === -1) break;
    let score = 0;
    if (target.contextBefore) {
      const beforeSlice = fullText.slice(Math.max(0, idx - CONTEXT_WINDOW_CHARS * 2), idx);
      if (beforeSlice.endsWith(target.contextBefore)) {
        score += 4;
      } else if (beforeSlice.includes(target.contextBefore)) {
        score += 2;
      }
    }
    if (target.contextAfter) {
      const afterSlice = fullText.slice(
        idx + needle.length,
        idx + needle.length + CONTEXT_WINDOW_CHARS * 2,
      );
      if (afterSlice.startsWith(target.contextAfter)) {
        score += 4;
      } else if (afterSlice.includes(target.contextAfter)) {
        score += 2;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
    searchFrom = idx + 1;
  }

  if (bestIdx === -1) return null;
  const matchEnd = bestIdx + needle.length;

  let startSeg: TextSegment | null = null;
  let endSeg: TextSegment | null = null;
  for (const seg of segments) {
    if (!startSeg && bestIdx >= seg.start && bestIdx < seg.end) {
      startSeg = seg;
    }
    if (matchEnd > seg.start && matchEnd <= seg.end) {
      endSeg = seg;
      break;
    }
  }
  if (!startSeg || !endSeg) return null;

  try {
    const range = doc.createRange();
    range.setStart(startSeg.node, bestIdx - startSeg.start);
    range.setEnd(endSeg.node, matchEnd - endSeg.start);
    return range;
  } catch {
    return null;
  }
}

export const reanchorBookmarkRange = reanchorTextRange;

interface Palette {
  isDark: boolean;
  surface: string;
  surfaceElevated: string;
  surfaceHover: string;
  border: string;
  foreground: string;
  foregroundMuted: string;
  accent: string;
  accentForeground: string;
  danger: string;
  success: string;
  highlightFill: string;
  badgeBg: string;
  badgeFg: string;
  checkBg: string;
  checkFg: string;
  amber: string;
  amberStrong: string;
  amberSoft: string;
  amberBorder: string;
  bookmarkHighlightFill: string;
  bookmarkHighlightBorder: string;
  shadow: string;
}

function parseHexLuminance(color: string): number | null {
  const hex = color.trim().replace(/^#/, "");
  if (hex.length !== 3 && hex.length !== 6) return null;
  const full =
    hex.length === 3
      ? hex
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : hex;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function getPalette(store: AnnotationStore, bookmarkStore?: BookmarkStore): Palette {
  const colors = store.getTheme()?.colors ?? bookmarkStore?.getTheme()?.colors;
  const surface0 = colors?.surface0 ?? "#ffffff";
  const lum = parseHexLuminance(surface0);
  const isDark = lum !== null ? lum < 0.45 : false;

  return {
    isDark,
    surface: colors?.surface1 ?? (isDark ? "#1e1f23" : "#ffffff"),
    surfaceElevated: colors?.surface1 ?? (isDark ? "#1c1c20" : "#ffffff"),
    surfaceHover: colors?.surface2 ?? (isDark ? "#2c2e33" : "#f4f4f5"),
    border: colors?.border ?? (isDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.10)"),
    foreground: colors?.foreground ?? (isDark ? "#f4f4f5" : "#111111"),
    foregroundMuted: colors?.foregroundMuted ?? (isDark ? "#9ca3af" : "#71717a"),
    accent: colors?.accent ?? "#0A84FF",
    accentForeground: colors?.accentForeground ?? "#ffffff",
    danger: colors?.statusDanger ?? "#ef4444",
    success: colors?.statusSuccess ?? "#22c55e",
    highlightFill: isDark ? "rgba(59, 130, 246, 0.30)" : "rgba(59, 130, 246, 0.24)",
    badgeBg: isDark ? "#50baff" : "#168ff5",
    badgeFg: "#ffffff",
    checkBg: isDark ? "#f4f4f5" : "#111111",
    checkFg: isDark ? "#111111" : "#ffffff",
    amber: isDark ? "#F59E0B" : "#D97706",
    amberStrong: "#F59E0B",
    amberSoft: isDark ? "rgba(245, 158, 11, 0.15)" : "rgba(245, 158, 11, 0.12)",
    amberBorder: isDark ? "rgba(245, 158, 11, 0.36)" : "rgba(217, 119, 6, 0.30)",
    bookmarkHighlightFill: isDark
      ? "rgba(245, 158, 11, 0.28)"
      : "rgba(245, 158, 11, 0.22)",
    bookmarkHighlightBorder: "rgba(245, 158, 11, 0.65)",
    shadow: isDark
      ? "0 10px 32px rgba(0, 0, 0, 0.52), 0 2px 8px rgba(0, 0, 0, 0.34)"
      : "0 8px 28px rgba(0, 0, 0, 0.12), 0 1px 4px rgba(0, 0, 0, 0.06)",
  };
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function setStyles(el: WebElement, styles: Record<string, string>): void {
  for (const [k, v] of Object.entries(styles)) {
    el.style[k] = v;
  }
}

const CHECK_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
const SMALL_CHECK_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
const PENCIL_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"></path></svg>`;
const TRASH_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"></path><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path><line x1="10" x2="10" y1="11" y2="17"></line><line x1="14" x2="14" y1="11" y2="17"></line></svg>`;
const BOOKMARK_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"></path></svg>`;
const COPY_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"></rect><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"></path></svg>`;
const JUMP_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><path d="m10 8 4 4-4 4"></path></svg>`;

interface PendingDraft {
  agentId: string;
  range: WebRange;
  selectedText: string;
  contextBefore?: string;
  contextAfter?: string;
  scrollTop?: number;
  scrollHeight?: number;
  scrollRatio?: number;
}

export interface WebAnnotationController {
  openForCurrentSelection(initialComment?: string): boolean;
  bookmarkCurrentSelection(): Promise<boolean>;
  jumpToBookmark(agentId: string, bookmarkId: string): Promise<boolean>;
  refresh(): void;
  dispose(): void;
}

export function startWebAnnotationOverlay(
  store: AnnotationStore,
  bookmarkStore?: BookmarkStore,
): WebAnnotationController {
  const globals = getWebGlobals();
  if (!globals) {
    return {
      openForCurrentSelection: () => false,
      bookmarkCurrentSelection: async () => false,
      jumpToBookmark: async () => false,
      refresh: () => {},
      dispose: () => {},
    };
  }

  const { win, doc } = globals;

  function imageStrip(
    parent: WebElement,
    input: WebElement | null,
    images?: Annotation["images"],
    reposition?: () => void,
  ) {
    const strip = doc.createElement("div");
    strip.setAttribute(UI_ATTR, "true");
    setStyles(strip, {
      gap: "6px",
      flexWrap: "wrap",
      alignItems: "center",
      fontSize: "12px",
      color: getPalette(store, bookmarkStore).foreground,
      padding: "4px 0",
    });
    parent.appendChild(strip);
    const draft = new ImageDraft(store, render, images);
    function render() {
      strip.textContent = "";
      strip.style.display = draft.items.length || draft.error ? "flex" : "none";
      draft.items.forEach((item, i) => {
        const tile = doc.createElement("div");
        setStyles(tile, { position: "relative", width: "52px", height: "48px" });
        if (item.url) {
          const img = doc.createElement("img");
          img.setAttribute("src", item.url);
          img.setAttribute("alt", `Image ${i + 1}`);
          setStyles(img, {
            width: "100%",
            height: "100%",
            objectFit: "cover",
            borderRadius: "8px",
          });
          tile.appendChild(img);
        } else {
          tile.textContent = item.saved ? `Image ${i + 1}` : "…";
        }
        if (input && !draft.saving) {
          const remove = doc.createElement("button");
          remove.setAttribute("type", "button");
          remove.setAttribute("aria-label", `Remove image ${i + 1}`);
          remove.textContent = "×";
          setStyles(remove, {
            position: "absolute",
            top: "-3px",
            right: "-3px",
            width: "18px",
            height: "18px",
            padding: "0",
            borderRadius: "50%",
            cursor: "pointer",
            background: "#222",
            border: "1px solid #fff",
            color: "#fff",
            lineHeight: "14px",
          });
          remove.addEventListener("click", (e) => {
            e.stopPropagation();
            draft.remove(item);
            input.focus();
          });
          tile.appendChild(remove);
        }
        strip.appendChild(tile);
      });
      if (draft.saving || draft.error) {
        const status = doc.createElement("span");
        status.setAttribute("role", "status");
        status.textContent = draft.error || "Uploading…";
        strip.appendChild(status);
      }
      if (input) {
        if (draft.saving) input.setAttribute("readonly", "");
        else input.removeAttribute("readonly");
      }
      if (strip.isConnected) reposition?.();
    }
    input?.addEventListener("paste", draft.paste, true);
    render();
    return draft;
  }

  // Annotation overlay state
  const rangesByAnnotationId = new Map<string, WebRange>();
  const animatedBadgeIds = new Set<string>();

  let selectionPillEl: WebElement | null = null;
  let commentBarEl: WebElement | null = null;
  let badgeCardEl: WebElement | null = null;
  let hoverCardEl: WebElement | null = null;
  let hoverAnchorEl: WebElement | null = null;
  let hoverAgentId: string | null = null;

  let pendingDraft: PendingDraft | null = null;
  let editingBadgeId: string | null = null;

  // Bookmark overlay state
  const rangesByBookmarkId = new Map<string, WebRange>();
  const animatedTickIds = new Set<string>();

  let railEl: WebElement | null = null;
  let isRailHovered = false;
  let hoveredBookmarkId: string | null = null;
  let hoveredTickRect: WebRect | null = null;

  let bookmarkPopoverEl: WebElement | null = null;
  let bookmarkPopoverId: string | null = null;
  let bookmarkPopoverStatusHint: string | null = null;
  let bookmarkPopoverCopiedId: string | null = null;
  let bookmarkPopoverCloseTimer: number | null = null;
  let bookmarkPopoverFeedbackTimer: number | null = null;

  let pulsingBookmarkId: string | null = null;
  let pulseTimer: number | null = null;
  let lastKnownScroller: WebElement | null = null;

  // Shared scheduling state
  let selectionTimer: number | null = null;
  let mutationTimer: number | null = null;
  let rafId: number | null = null;
  let renderedAgentId: string | null = null;
  let disposed = false;

  // Root overlay container owned solely by this plugin.
  // Keep child indices [0..3] stable: styleTag, highlightsLayer, badgesLayer, floatingLayer.
  const root = doc.createElement("div");
  root.setAttribute(UI_ATTR, "true");
  setStyles(root, {
    position: "fixed",
    inset: "0",
    pointerEvents: "none",
    zIndex: "9990",
    overflow: "visible",
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  });

  const styleTag = doc.createElement("style");
  styleTag.setAttribute(UI_ATTR, "true");
  styleTag.textContent = OVERLAY_STYLES_CSS + cardStyles;
  root.appendChild(styleTag);

  const highlightsLayer = doc.createElement("div");
  highlightsLayer.setAttribute(UI_ATTR, "true");
  setStyles(highlightsLayer, {
    position: "fixed",
    inset: "0",
    pointerEvents: "none",
    zIndex: "9990",
  });

  const badgesLayer = doc.createElement("div");
  badgesLayer.setAttribute(UI_ATTR, "true");
  setStyles(badgesLayer, {
    position: "fixed",
    inset: "0",
    pointerEvents: "none",
    zIndex: "9992",
  });

  const floatingLayer = doc.createElement("div");
  floatingLayer.setAttribute(UI_ATTR, "true");
  setStyles(floatingLayer, {
    position: "fixed",
    inset: "0",
    pointerEvents: "none",
    zIndex: "9995",
  });

  const railLayer = doc.createElement("div");
  railLayer.setAttribute(UI_ATTR, "true");
  railLayer.setAttribute(BOOKMARK_UI_ATTR, "true");
  setStyles(railLayer, {
    position: "fixed",
    inset: "0",
    pointerEvents: "none",
    zIndex: "9993",
  });

  const bookmarkHighlightsLayer = doc.createElement("div");
  bookmarkHighlightsLayer.setAttribute(UI_ATTR, "true");
  bookmarkHighlightsLayer.setAttribute(BOOKMARK_UI_ATTR, "true");
  setStyles(bookmarkHighlightsLayer, {
    position: "fixed",
    inset: "0",
    pointerEvents: "none",
    zIndex: "9989",
  });

  root.appendChild(highlightsLayer);
  root.appendChild(badgesLayer);
  root.appendChild(floatingLayer);
  root.appendChild(railLayer);
  root.appendChild(bookmarkHighlightsLayer);
  doc.body!.appendChild(root);

  function clearElement(el: WebElement): void {
    el.innerHTML = "";
  }

  function prefersReducedMotion(): boolean {
    if (typeof win.matchMedia !== "function") return false;
    try {
      return win.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  }

  function animateAndRemove(el: WebElement): void {
    el.className = "pa-anim-pop-out";
    win.setTimeout(() => {
      el.remove();
    }, 125);
  }

  function closeSelectionPill(immediate = false): void {
    if (!selectionPillEl) return;
    const el = selectionPillEl;
    selectionPillEl = null;
    if (immediate) {
      el.remove();
    } else {
      animateAndRemove(el);
    }
  }

  function closeCommentBar(immediate = false): void {
    if (commentBarEl) {
      const el = commentBarEl;
      commentBarEl = null;
      if (immediate) {
        el.remove();
      } else {
        animateAndRemove(el);
      }
    }
    pendingDraft = null;
    scheduleRenderOverlays();
  }

  function closeBadgeCard(immediate = false): void {
    if (badgeCardEl) {
      const el = badgeCardEl;
      badgeCardEl = null;
      if (immediate) {
        el.remove();
      } else {
        animateAndRemove(el);
      }
    }
    if (editingBadgeId) scheduleRenderOverlays();
    editingBadgeId = null;
  }

  function closeHoverCard(immediate = false): void {
    if (hoverCardEl) {
      const el = hoverCardEl;
      hoverCardEl = null;
      if (immediate) {
        el.remove();
      } else {
        animateAndRemove(el);
      }
    }
    hoverAnchorEl = null;
    hoverAgentId = null;
  }

  function cancelBookmarkPopoverCloseTimer(): void {
    if (bookmarkPopoverCloseTimer !== null) {
      win.clearTimeout(bookmarkPopoverCloseTimer);
      bookmarkPopoverCloseTimer = null;
    }
  }

  function closeBookmarkPopover(immediate = false): void {
    cancelBookmarkPopoverCloseTimer();
    hoveredBookmarkId = null;
    hoveredTickRect = null;
    bookmarkPopoverId = null;
    bookmarkPopoverStatusHint = null;
    if (!bookmarkPopoverEl) return;
    const el = bookmarkPopoverEl;
    bookmarkPopoverEl = null;
    if (immediate) {
      el.remove();
    } else {
      animateAndRemove(el);
    }
    updateRailTickStyles();
  }

  function scheduleBookmarkPopoverClose(delayMs = 200): void {
    cancelBookmarkPopoverCloseTimer();
    bookmarkPopoverCloseTimer = win.setTimeout(() => {
      bookmarkPopoverCloseTimer = null;
      closeBookmarkPopover();
    }, delayMs);
  }

  function closeAllPopovers(): void {
    closeSelectionPill();
    closeCommentBar();
    closeBadgeCard();
    closeHoverCard();
    closeBookmarkPopover();
  }

  function resolveFocusedAgentId(): string | null {
    return store.resolveFocusedAgentId() ?? bookmarkStore?.resolveFocusedAgentId() ?? null;
  }

  function positionFloatingAboveRect(
    el: WebElement,
    anchorRect: WebRect,
    estimatedWidth: number,
    estimatedHeight: number,
    options: { gap?: number; align?: "left" | "center" } = {},
  ): void {
    const gap = options.gap ?? 10;
    const align = options.align ?? "center";
    const desiredLeft =
      align === "left"
        ? anchorRect.left
        : anchorRect.left + anchorRect.width / 2 - estimatedWidth / 2;
    const left = clamp(
      desiredLeft,
      12,
      Math.max(12, win.innerWidth - estimatedWidth - 12),
    );
    const fitsAbove = anchorRect.top - estimatedHeight - gap >= 10;
    const top = fitsAbove
      ? anchorRect.top - estimatedHeight - gap
      : clamp(
          anchorRect.bottom + gap,
          10,
          Math.max(10, win.innerHeight - estimatedHeight - 10),
        );
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
  }

  function getClippedRects(range: WebRange): WebRect[] {
    // Paseo can keep inactive transcripts mounted with measurable DOM ranges.
    const source = nodeToElement(range.startContainer);
    if (!source || !isElementVisible(source)) {
      return [];
    }
    const raw = range.getClientRects();
    if (!raw || raw.length === 0) return [];
    const scroller = findScrollContainer(win, range.commonAncestorContainer);
    if (scroller) {
      lastKnownScroller = scroller;
    }
    const viewport: WebRect = {
      left: 0,
      top: 0,
      right: win.innerWidth,
      bottom: win.innerHeight,
      width: win.innerWidth,
      height: win.innerHeight,
    };
    const clipRect = scroller ? intersectRect(scroller.getBoundingClientRect(), viewport) : viewport;
    if (!clipRect) return [];

    const out: WebRect[] = [];
    for (let i = 0; i < raw.length; i += 1) {
      const r = raw[i];
      if (!r || r.width < 1 || r.height < 1) continue;
      const clipped = intersectRect(r, clipRect);
      if (clipped) out.push(clipped);
    }
    return out;
  }

  function paintRects(rects: readonly WebRect[], fill: string): void {
    for (const r of rects) {
      const box = doc.createElement("div");
      box.setAttribute(UI_ATTR, "true");
      setStyles(box, {
        position: "fixed",
        left: `${Math.round(r.left)}px`,
        top: `${Math.round(r.top)}px`,
        width: `${Math.round(r.width)}px`,
        height: `${Math.round(r.height)}px`,
        backgroundColor: fill,
        borderRadius: "2px",
        pointerEvents: "none",
      });
      highlightsLayer.appendChild(box);
    }
  }

  function paintBookmarkRects(
    rects: readonly WebRect[],
    palette: Palette,
    isPulsing: boolean,
  ): void {
    for (const r of rects) {
      const box = doc.createElement("div");
      box.setAttribute(UI_ATTR, "true");
      box.setAttribute(BOOKMARK_UI_ATTR, "true");
      if (isPulsing) {
        box.className = "pb-highlight-pulse";
      }
      setStyles(box, {
        position: "fixed",
        left: `${Math.round(r.left)}px`,
        top: `${Math.round(r.top)}px`,
        width: `${Math.round(r.width)}px`,
        height: `${Math.round(r.height)}px`,
        backgroundColor: palette.bookmarkHighlightFill,
        borderBottom: `2px solid ${palette.bookmarkHighlightBorder}`,
        borderRadius: "2px",
        boxSizing: "border-box",
        pointerEvents: "none",
      });
      bookmarkHighlightsLayer.appendChild(box);
    }
  }

  function resolveActiveScroller(): WebElement | null {
    if (lastKnownScroller && isElementVisible(lastKnownScroller)) {
      const rect = lastKnownScroller.getBoundingClientRect();
      if (rect.width >= 180 && rect.height >= 120) {
        return lastKnownScroller;
      }
    }
    const discovered = findPrimaryChatScrollContainer(win, doc);
    if (discovered) {
      lastKnownScroller = discovered;
      return discovered;
    }
    return null;
  }

  function scrollContainerTo(scroller: WebElement, targetTop: number, smooth: boolean): void {
    const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    const clampedTop = clamp(Math.round(targetTop), 0, maxScroll);
    if (typeof scroller.scrollTo === "function") {
      scroller.scrollTo({
        top: clampedTop,
        behavior: smooth && !prefersReducedMotion() ? "smooth" : "auto",
      });
    } else {
      scroller.scrollTop = clampedTop;
    }
  }

  function centerRangeInScroller(range: WebRange, smooth: boolean): boolean {
    const anchorRect = getRangeAnchorRect(range);
    if (anchorRect.width < 1 && anchorRect.height < 1) return false;
    const scroller =
      findScrollContainer(win, range.commonAncestorContainer) ?? resolveActiveScroller();
    if (!scroller) return true;
    lastKnownScroller = scroller;
    const scrollerRect = scroller.getBoundingClientRect();
    const targetTop =
      scroller.scrollTop +
      (anchorRect.top - scrollerRect.top) -
      Math.max(0, (scrollerRect.height - anchorRect.height) / 2);
    scrollContainerTo(scroller, targetTop, smooth);
    return true;
  }

  function waitNextFrame(): Promise<void> {
    return new Promise((resolve) => {
      if (disposed) {
        resolve();
        return;
      }
      win.requestAnimationFrame(() => resolve());
    });
  }

  function setTemporaryBookmarkPopoverHint(hint: string, durationMs = 2200): void {
    bookmarkPopoverStatusHint = hint;
    if (bookmarkPopoverFeedbackTimer !== null) {
      win.clearTimeout(bookmarkPopoverFeedbackTimer);
      bookmarkPopoverFeedbackTimer = null;
    }
    bookmarkPopoverFeedbackTimer = win.setTimeout(() => {
      bookmarkPopoverFeedbackTimer = null;
      if (bookmarkPopoverStatusHint === hint) {
        bookmarkPopoverStatusHint = null;
        if (bookmarkPopoverEl && bookmarkPopoverId && renderedAgentId && bookmarkStore) {
          const bm = bookmarkStore.getBookmarkById(renderedAgentId, bookmarkPopoverId);
          if (bm) {
            const list = bookmarkStore.getBookmarks(renderedAgentId);
            const idx = list.findIndex((item) => item.id === bm.id);
            if (idx >= 0) {
              renderBookmarkPopover(renderedAgentId, bm, idx, hoveredTickRect, {
                animate: false,
              });
            }
          }
        }
      }
    }, durationMs);
  }

  function triggerBookmarkPulse(bookmarkId: string): void {
    pulsingBookmarkId = bookmarkId;
    if (pulseTimer !== null) {
      win.clearTimeout(pulseTimer);
      pulseTimer = null;
    }
    pulseTimer = win.setTimeout(() => {
      pulseTimer = null;
      if (pulsingBookmarkId === bookmarkId) {
        pulsingBookmarkId = null;
        scheduleRenderOverlays();
      }
    }, 1150);
    scheduleRenderOverlays();
  }

  async function jumpToBookmark(agentId: string, bookmarkId: string): Promise<boolean> {
    if (disposed || !bookmarkStore) return false;
    const bookmark = bookmarkStore.getBookmarkById(agentId, bookmarkId);
    if (!bookmark) return false;

    // 1. Live DOM match (fast path).
    let range = rangesByBookmarkId.get(bookmark.id);
    if (!range || !isRangeLive(range)) {
      const reanchored = reanchorTextRange(doc, bookmark);
      if (reanchored) {
        range = reanchored;
        rangesByBookmarkId.set(bookmark.id, reanchored);
      }
    }

    if (range && isRangeLive(range)) {
      centerRangeInScroller(range, true);
      triggerBookmarkPulse(bookmark.id);
      scheduleRenderOverlays();
      return true;
    }

    // 2. Virtual-scroll / long-chat fallback using saved scrollRatio / scrollTop.
    const scroller = resolveActiveScroller();
    if (!scroller) {
      return false;
    }

    const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    let savedTarget: number | null = null;
    if (typeof bookmark.scrollRatio === "number" && Number.isFinite(bookmark.scrollRatio)) {
      savedTarget = clamp(bookmark.scrollRatio, 0, 1) * maxScroll;
    } else if (typeof bookmark.scrollTop === "number" && Number.isFinite(bookmark.scrollTop)) {
      savedTarget = clamp(bookmark.scrollTop, 0, maxScroll);
    }

    if (savedTarget === null) {
      return false;
    }

    scrollContainerTo(scroller, savedTarget, false);

    const probeOffsets = [0, -scroller.clientHeight * 0.35, scroller.clientHeight * 0.35];
    for (const offset of probeOffsets) {
      if (disposed) return false;
      if (offset !== 0) {
        scrollContainerTo(scroller, savedTarget + offset, false);
      }
      await waitNextFrame();
      if (disposed) return false;
      const reanchored = reanchorTextRange(doc, bookmark);
      if (reanchored && isRangeLive(reanchored)) {
        rangesByBookmarkId.set(bookmark.id, reanchored);
        centerRangeInScroller(reanchored, true);
        triggerBookmarkPulse(bookmark.id);
        scheduleRenderOverlays();
        return true;
      }
    }

    scrollContainerTo(scroller, savedTarget, false);
    scheduleRenderOverlays();
    setTemporaryBookmarkPopoverHint("Scrolled to saved area", 2600);
    if (bookmarkPopoverEl && bookmarkPopoverId === bookmark.id) {
      const list = bookmarkStore.getBookmarks(agentId);
      const idx = list.findIndex((item) => item.id === bookmark.id);
      if (idx >= 0) {
        renderBookmarkPopover(agentId, bookmark, idx, hoveredTickRect, { animate: false });
      }
    }
    return true;
  }

  function updateRailTickStyles(): void {
    if (!railEl) return;
    const palette = getPalette(store, bookmarkStore);

    if (typeof railEl.querySelectorAll !== "function") return;
    for (const btn of railEl.querySelectorAll(`[${TICK_ATTR}]`)) {
      const id = btn.getAttribute(TICK_ATTR);
      const isActive = id === hoveredBookmarkId || id === bookmarkPopoverId;
      const isPulsing = id === pulsingBookmarkId;
      const bar =
        typeof btn.querySelectorAll === "function"
          ? Array.from(btn.querySelectorAll("span"))[0]
          : null;
      if (!bar) continue;
      if (isActive || isPulsing) {
        setStyles(bar, {
          width: "16px",
          height: "2px",
          opacity: "1",
          backgroundColor: palette.amber,
        });
      } else {
        setStyles(bar, {
          width: isRailHovered ? "10px" : "8px",
          height: "2px",
          opacity: isRailHovered ? "0.62" : palette.isDark ? "0.42" : "0.38",
          backgroundColor: palette.amber,
        });
      }
    }
  }

  function renderBookmarkPopover(
    agentId: string,
    bookmark: Bookmark,
    index: number,
    tickRect: WebRect | null,
    options: { animate?: boolean } = {},
  ): void {
    if (!bookmarkStore) return;
    const palette = getPalette(store, bookmarkStore);
    const cardWidth = Math.min(340, Math.max(252, win.innerWidth - 68));
    const estHeight = 164;

    const railRect = railEl?.getBoundingClientRect();
    const anchorRight = railRect ? railRect.left - 10 : win.innerWidth - RAIL_WIDTH - 22;
    const left = clamp(anchorRight - cardWidth, 12, Math.max(12, win.innerWidth - cardWidth - 12));
    const anchorCenterY = tickRect
      ? tickRect.top + tickRect.height / 2
      : railRect
        ? railRect.top + railRect.height / 2
        : win.innerHeight / 2;
    const top = clamp(
      anchorCenterY - estHeight / 2,
      12,
      Math.max(12, win.innerHeight - estHeight - 12),
    );

    let card = bookmarkPopoverEl;
    const isNew = !card;
    if (!card) {
      card = doc.createElement("div");
      card.setAttribute(UI_ATTR, "true");
      card.setAttribute(BOOKMARK_UI_ATTR, "true");
      card.setAttribute(POPOVER_ATTR, "true");
      card.addEventListener("mouseenter", () => {
        cancelBookmarkPopoverCloseTimer();
      });
      card.addEventListener("mouseleave", () => {
        scheduleBookmarkPopoverClose(200);
      });
      card.addEventListener("mousedown", (ev) => {
        ev.stopPropagation();
      });
      floatingLayer.appendChild(card);
      bookmarkPopoverEl = card;
    }

    bookmarkPopoverId = bookmark.id;

    if (isNew && options.animate !== false) {
      card.className = "pb-anim-popover-in";
    } else if (isNew) {
      card.className = "";
    }

    setStyles(card, {
      position: "fixed",
      left: `${Math.round(left)}px`,
      top: `${Math.round(top)}px`,
      width: `${Math.round(cardWidth)}px`,
      backgroundColor: palette.surfaceElevated,
      border: `1px solid ${palette.border}`,
      borderRadius: "12px",
      boxShadow: palette.shadow,
      pointerEvents: "auto",
      color: palette.foreground,
      boxSizing: "border-box",
      overflow: "hidden",
    });

    clearElement(card);

    // Header
    const header = doc.createElement("div");
    header.setAttribute(UI_ATTR, "true");
    header.setAttribute(BOOKMARK_UI_ATTR, "true");
    setStyles(header, {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "8px",
      padding: "9px 10px 8px 12px",
      borderBottom: `1px solid ${palette.border}`,
    });

    const meta = doc.createElement("div");
    meta.setAttribute(UI_ATTR, "true");
    meta.setAttribute(BOOKMARK_UI_ATTR, "true");
    setStyles(meta, {
      display: "flex",
      alignItems: "center",
      gap: "7px",
      minWidth: "0",
    });

    const badge = doc.createElement("span");
    badge.setAttribute(UI_ATTR, "true");
    badge.setAttribute(BOOKMARK_UI_ATTR, "true");
    badge.textContent = `#${index + 1}`;
    setStyles(badge, {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "1px 7px",
      borderRadius: "9999px",
      backgroundColor: palette.amberSoft,
      border: `1px solid ${palette.amberBorder}`,
      color: palette.amberStrong,
      fontSize: "11px",
      fontWeight: "700",
      lineHeight: "16px",
      letterSpacing: "0.01em",
    });

    const timeEl = doc.createElement("span");
    timeEl.setAttribute(UI_ATTR, "true");
    timeEl.setAttribute(BOOKMARK_UI_ATTR, "true");
    timeEl.textContent = formatBookmarkTime(bookmark.createdAt);
    setStyles(timeEl, {
      fontSize: "11px",
      color: palette.foregroundMuted,
      whiteSpace: "nowrap",
    });

    meta.appendChild(badge);
    meta.appendChild(timeEl);

    const actions = doc.createElement("div");
    actions.setAttribute(UI_ATTR, "true");
    actions.setAttribute(BOOKMARK_UI_ATTR, "true");
    setStyles(actions, {
      display: "flex",
      alignItems: "center",
      gap: "2px",
      flexShrink: "0",
    });

    const createActionBtn = (
      svg: string,
      title: string,
      hoverColor: string,
      onClick: () => void,
      activeColor?: string,
    ): WebElement => {
      const btn = doc.createElement("button");
      btn.setAttribute(UI_ATTR, "true");
      btn.setAttribute(BOOKMARK_UI_ATTR, "true");
      btn.setAttribute("type", "button");
      btn.className = "pb-icon-btn";
      btn.title = title;
      btn.setAttribute("aria-label", title);
      btn.innerHTML = svg;
      setStyles(btn, {
        border: "none",
        background: "transparent",
        color: activeColor ?? palette.foregroundMuted,
        cursor: "pointer",
        padding: "5px",
        borderRadius: "6px",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
      });
      btn.addEventListener("mouseenter", () => {
        btn.style.backgroundColor = palette.surfaceHover;
        btn.style.color = hoverColor;
      });
      btn.addEventListener("mouseleave", () => {
        btn.style.backgroundColor = "transparent";
        btn.style.color = activeColor ?? palette.foregroundMuted;
      });
      btn.addEventListener("mousedown", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
      });
      btn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        onClick();
      });
      return btn;
    };

    const isCopied = bookmarkPopoverCopiedId === bookmark.id;
    const copyBtn = createActionBtn(
      isCopied ? SMALL_CHECK_SVG : COPY_SVG,
      isCopied ? "Copied" : "Copy text",
      isCopied ? palette.success : palette.foreground,
      () => {
        void copyTextToClipboard(bookmark.selectedText).then((ok) => {
          if (!ok || disposed) return;
          bookmarkPopoverCopiedId = bookmark.id;
          setTemporaryBookmarkPopoverHint("Copied to clipboard", 1400);
          renderBookmarkPopover(agentId, bookmark, index, hoveredTickRect, { animate: false });
          win.setTimeout(() => {
            if (bookmarkPopoverCopiedId === bookmark.id) {
              bookmarkPopoverCopiedId = null;
              if (bookmarkPopoverEl && bookmarkPopoverId === bookmark.id) {
                renderBookmarkPopover(agentId, bookmark, index, hoveredTickRect, {
                  animate: false,
                });
              }
            }
          }, 1400);
        });
      },
      isCopied ? palette.success : undefined,
    );

    const jumpBtn = createActionBtn(
      JUMP_SVG,
      "Jump to bookmark",
      palette.amberStrong,
      () => {
        void jumpToBookmark(agentId, bookmark.id);
      },
    );

    const deleteBtn = createActionBtn(
      TRASH_SVG,
      "Delete bookmark",
      palette.danger,
      () => {
        rangesByBookmarkId.delete(bookmark.id);
        animatedTickIds.delete(bookmark.id);
        closeBookmarkPopover(true);
        void bookmarkStore.removeBookmark(agentId, bookmark.id);
      },
    );

    actions.appendChild(copyBtn);
    actions.appendChild(jumpBtn);
    actions.appendChild(deleteBtn);
    header.appendChild(meta);
    header.appendChild(actions);

    // Body
    const bodyWrap = doc.createElement("div");
    bodyWrap.setAttribute(UI_ATTR, "true");
    bodyWrap.setAttribute(BOOKMARK_UI_ATTR, "true");
    setStyles(bodyWrap, {
      padding: "10px 12px",
      maxHeight: "220px",
      overflowY: "auto",
    });

    const passage = doc.createElement("div");
    passage.setAttribute(UI_ATTR, "true");
    passage.setAttribute(BOOKMARK_UI_ATTR, "true");
    passage.textContent = bookmark.selectedText;
    setStyles(passage, {
      borderLeft: `2.5px solid ${palette.amberStrong}`,
      paddingLeft: "10px",
      fontSize: "13px",
      lineHeight: "1.55",
      color: palette.foreground,
      whiteSpace: "pre-wrap",
      wordBreak: "break-word",
    });
    bodyWrap.appendChild(passage);

    // Footer
    const footer = doc.createElement("div");
    footer.setAttribute(UI_ATTR, "true");
    footer.setAttribute(BOOKMARK_UI_ATTR, "true");
    footer.textContent = bookmarkPopoverStatusHint ?? "Click bar to jump";
    setStyles(footer, {
      padding: "6px 12px 8px 12px",
      fontSize: "11px",
      color: bookmarkPopoverStatusHint ? palette.amberStrong : palette.foregroundMuted,
      borderTop: `1px solid ${palette.border}`,
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
    });

    card.appendChild(header);
    card.appendChild(bodyWrap);
    card.appendChild(footer);

    // Re-clamp vertically once real height is known.
    const actualRect = card.getBoundingClientRect();
    if (actualRect.height > 0) {
      const clampedTop = clamp(
        anchorCenterY - actualRect.height / 2,
        12,
        Math.max(12, win.innerHeight - actualRect.height - 12),
      );
      card.style.top = `${Math.round(clampedTop)}px`;
    }
  }

  function renderBookmarkRail(
    agentId: string,
    bookmarks: readonly Bookmark[],
    palette: Palette,
  ): void {
    clearElement(railLayer);
    railEl = null;

    if (bookmarks.length === 0) {
      if (bookmarkPopoverEl) closeBookmarkPopover(true);
      return;
    }

    const scroller = resolveActiveScroller();
    const scrollerRect = scroller ? scroller.getBoundingClientRect() : null;
    const hasValidScroller =
      scrollerRect !== null && scrollerRect.width >= 180 && scrollerRect.height >= 120;

    const railLeft = hasValidScroller
      ? clamp(
          Math.round(scrollerRect!.right - RAIL_WIDTH - RAIL_EDGE_INSET),
          12,
          Math.max(12, win.innerWidth - RAIL_WIDTH - 10),
        )
      : Math.max(12, win.innerWidth - RAIL_WIDTH - RAIL_EDGE_INSET);

    const railCenterY = hasValidScroller
      ? clamp(
          Math.round(scrollerRect!.top + scrollerRect!.height / 2),
          64,
          Math.max(64, win.innerHeight - 64),
        )
      : Math.round(win.innerHeight / 2);

    const maxRailHeight = hasValidScroller
      ? Math.max(120, Math.round(scrollerRect!.height - 32))
      : Math.max(120, Math.round(win.innerHeight - 96));

    const rail = doc.createElement("div");
    rail.setAttribute(UI_ATTR, "true");
    rail.setAttribute(BOOKMARK_UI_ATTR, "true");
    rail.setAttribute(RAIL_ATTR, "true");
    rail.setAttribute("role", "navigation");
    rail.setAttribute("aria-label", "Conversation bookmarks");
    rail.className = "pb-rail";

    setStyles(rail, {
      position: "fixed",
      left: `${railLeft}px`,
      top: `${railCenterY}px`,
      transform: "translateY(-50%)",
      width: `${RAIL_WIDTH}px`,
      maxHeight: `${maxRailHeight}px`,
      overflowY: "auto",
      overflowX: "hidden",
      scrollbarWidth: "none",
      display: "flex",
      flexDirection: "column",
      alignItems: "flex-end",
      gap: "0px",
      padding: "4px 0",
      border: "none",
      backgroundColor: "transparent",
      boxShadow: "none",
      pointerEvents: "auto",
      boxSizing: "border-box",
      userSelect: "none",
    });

    rail.addEventListener("mouseenter", () => {
      cancelBookmarkPopoverCloseTimer();
      isRailHovered = true;
      updateRailTickStyles();
    });

    rail.addEventListener("mouseleave", () => {
      isRailHovered = false;
      updateRailTickStyles();
      scheduleBookmarkPopoverClose(200);
    });

    rail.addEventListener("mousedown", (ev) => {
      ev.stopPropagation();
    });

    bookmarks.forEach((bookmark, index) => {
      const btn = doc.createElement("button");
      btn.setAttribute(UI_ATTR, "true");
      btn.setAttribute(BOOKMARK_UI_ATTR, "true");
      btn.setAttribute(TICK_ATTR, bookmark.id);
      btn.setAttribute("type", "button");
      btn.setAttribute(
        "aria-label",
        `Bookmark #${index + 1}: ${truncateBookmarkText(bookmark.selectedText, 64)}`,
      );
      setStyles(btn, {
        width: `${RAIL_WIDTH}px`,
        height: "10px",
        padding: "0",
        margin: "0",
        border: "none",
        background: "transparent",
        cursor: "pointer",
        display: "flex",
        alignItems: "center",
        justifyContent: "flex-end",
        flexShrink: "0",
        outline: "none",
      });

      const bar = doc.createElement("span");
      bar.setAttribute(UI_ATTR, "true");
      bar.setAttribute(BOOKMARK_UI_ATTR, "true");
      const isNewTick = !animatedTickIds.has(bookmark.id);
      if (isNewTick) {
        animatedTickIds.add(bookmark.id);
        bar.className = "pb-tick-bar pb-anim-tick-in";
      } else {
        bar.className = "pb-tick-bar";
      }

      const isActive =
        bookmark.id === hoveredBookmarkId ||
        bookmark.id === bookmarkPopoverId ||
        bookmark.id === pulsingBookmarkId;

      setStyles(bar, {
        display: "block",
        width: isActive ? "16px" : isRailHovered ? "10px" : "8px",
        height: "2px",
        borderRadius: "1px",
        backgroundColor: palette.amber,
        opacity: isActive ? "1" : isRailHovered ? "0.62" : palette.isDark ? "0.42" : "0.38",
        pointerEvents: "none",
      });

      btn.appendChild(bar);

      btn.addEventListener("mouseenter", () => {
        cancelBookmarkPopoverCloseTimer();
        isRailHovered = true;
        hoveredBookmarkId = bookmark.id;
        hoveredTickRect = btn.getBoundingClientRect();
        updateRailTickStyles();
        renderBookmarkPopover(agentId, bookmark, index, hoveredTickRect, {
          animate: bookmarkPopoverId !== bookmark.id,
        });
      });

      btn.addEventListener("focus", () => {
        cancelBookmarkPopoverCloseTimer();
        hoveredBookmarkId = bookmark.id;
        hoveredTickRect = btn.getBoundingClientRect();
        updateRailTickStyles();
        renderBookmarkPopover(agentId, bookmark, index, hoveredTickRect, {
          animate: bookmarkPopoverId !== bookmark.id,
        });
      });

      btn.addEventListener("mousedown", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
      });

      btn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        hoveredBookmarkId = bookmark.id;
        hoveredTickRect = btn.getBoundingClientRect();
        void jumpToBookmark(agentId, bookmark.id);
      });

      rail.appendChild(btn);
    });

    railLayer.appendChild(rail);
    railEl = rail;
  }

  const positions = new WeakMap<Annotation, { scroller: WebElement; top: number }>();
  function rememberPosition(item: Annotation, range: WebRange) {
    const scroller = findScrollContainer(win, range.commonAncestorContainer);
    if (scroller) positions.set(item, { scroller, top: scroller.scrollTop });
  }

  let jumpRequest = 0;
  function jumpToAnnotation(item: Annotation) {
    closeHoverCard(true);
    closeBadgeCard(true);
    closeBookmarkPopover(true);
    const saved = positions.get(item);
    const request = ++jumpRequest;
    function locate(attempt: number) {
      if (
        disposed ||
        request !== jumpRequest ||
        resolveFocusedAgentId() !== item.agentId ||
        store.getAnnotationById(item.agentId, item.id) !== item
      ) {
        return;
      }
      let range = rangesByAnnotationId.get(item.id);
      if (!range || !isRangeLive(range)) range = reanchorTextRange(doc, item) ?? undefined;
      if (range && isRangeLive(range)) {
        rangesByAnnotationId.set(item.id, range);
        const scroller = findScrollContainer(win, range.commonAncestorContainer);
        const anchor = getRangeAnchorRect(range);
        if (scroller) {
          const box = scroller.getBoundingClientRect();
          if (anchor.top < box.top + 135 || anchor.bottom > box.bottom - 40) {
            scroller.scrollTop += anchor.top - box.top - box.height * 0.48;
          }
        }
        const rects = getClippedRects(range);
        if (rects.length) {
          const end = rects[rects.length - 1];
          const center = getRangeAnchorRect(range);
          openBadgeEditorCard(
            item.agentId,
            item,
            store.getAnnotations(item.agentId).indexOf(item) + 1,
            { ...center, top: end.top - 28, bottom: end.bottom },
          );
          return;
        }
      }
      if (!attempt && saved?.scroller.isConnected) saved.scroller.scrollTop = saved.top;
      if (attempt < 8) win.setTimeout(() => locate(attempt + 1), 50);
      else {
        openBadgeEditorCard(
          item.agentId,
          item,
          store.getAnnotations(item.agentId).indexOf(item) + 1,
          null,
        );
      }
    }
    locate(0);
  }

  const cards = createCardRow(
    jumpToAnnotation,
    (item) => store.removeAnnotation(item.agentId, item.id),
    (button) => {
      if (hoverCardEl) return closeHoverCard(true);
      if (renderedAgentId) renderHoverCard(renderedAgentId, button as unknown as WebElement);
    },
    scheduleRenderOverlays,
  );

  function renderHoverCard(
    agentId: string,
    anchorEl: WebElement,
    options: { animate?: boolean } = {},
  ): void {
    const annotations = store.getAnnotations(agentId);
    if (annotations.length === 0) {
      closeHoverCard(true);
      return;
    }

    const palette = getPalette(store, bookmarkStore);
    const chipRect = anchorEl.getBoundingClientRect();
    if (chipRect.width < 1 || chipRect.height < 1) {
      closeHoverCard(true);
      return;
    }

    const cardWidth = Math.min(392, Math.max(280, win.innerWidth - 24));
    const left = clamp(
      chipRect.right - cardWidth,
      12,
      Math.max(12, win.innerWidth - cardWidth - 12),
    );
    const bottom = clamp(win.innerHeight - chipRect.top + 8, 12, win.innerHeight - 60);

    let card = hoverCardEl;
    const isNew = !card;
    if (!card) {
      card = doc.createElement("div");
      card.setAttribute(UI_ATTR, "true");
      card.setAttribute(HOVER_CARD_ATTR, "true");
      card.addEventListener("mousedown", (ev) => {
        ev.stopPropagation();
      });
      floatingLayer.appendChild(card);
      hoverCardEl = card;
    }

    hoverAnchorEl = anchorEl;
    hoverAgentId = agentId;

    if (isNew && options.animate !== false) {
      card.className = "pa-anim-card-in";
    } else if (isNew) {
      card.className = "";
    }

    setStyles(card, {
      position: "fixed",
      left: `${Math.round(left)}px`,
      bottom: `${Math.round(bottom)}px`,
      width: `${Math.round(cardWidth)}px`,
      maxHeight: `${Math.min(360, Math.max(160, Math.round(chipRect.top - 24)))}px`,
      overflowY: "auto",
      backgroundColor: palette.surface,
      border: `1px solid ${palette.border}`,
      borderRadius: "16px",
      boxShadow: palette.shadow,
      pointerEvents: "auto",
      color: palette.foreground,
      boxSizing: "border-box",
    });

    clearElement(card);

    (card.style as unknown as CSSStyleDeclaration).setProperty("--pa-hover", palette.surfaceHover);

    annotations.forEach((annotation, idx) => {
      if (idx > 0) {
        const divider = doc.createElement("div");
        divider.setAttribute(UI_ATTR, "true");
        setStyles(divider, {
          height: "1px",
          backgroundColor: palette.border,
          margin: "0",
        });
        card!.appendChild(divider);
      }

      const row = doc.createElement("div");
      row.setAttribute(UI_ATTR, "true");
      row.className = "pa-list-row";
      setStyles(row, {
        display: "flex",
        alignItems: "flex-start",
        gap: "8px",
        padding: "13px 16px",
      });

      const num = doc.createElement("span");
      num.setAttribute(UI_ATTR, "true");
      num.textContent = `${idx + 1}.`;
      setStyles(num, {
        fontSize: "13px",
        fontWeight: "500",
        color: palette.foregroundMuted,
        minWidth: "18px",
        lineHeight: "20px",
        flexShrink: "0",
      });

      const body = doc.createElement("div");
      body.setAttribute(UI_ATTR, "true");
      setStyles(body, {
        flex: "1",
        minWidth: "0",
        display: "flex",
        flexDirection: "column",
        gap: "3px",
      });

      const selLabel = doc.createElement("div");
      selLabel.setAttribute(UI_ATTR, "true");
      selLabel.textContent = "Selected text:";
      setStyles(selLabel, {
        fontSize: "13px",
        fontWeight: "400",
        color: palette.foregroundMuted,
        lineHeight: "20px",
      });

      const selText = doc.createElement("div");
      selText.setAttribute(UI_ATTR, "true");
      selText.textContent =
        annotation.selectedText.length > 220
          ? `${annotation.selectedText.slice(0, 220)}…`
          : annotation.selectedText;
      setStyles(selText, {
        fontSize: "14px",
        lineHeight: "1.45",
        color: palette.foreground,
        whiteSpace: "pre-wrap",
        wordBreak: "break-word",
      });

      body.appendChild(selLabel);
      body.appendChild(selText);

      const trimmedComment = annotation.comment.trim();
      if (trimmedComment.length > 0) {
        const commentLabel = doc.createElement("div");
        commentLabel.setAttribute(UI_ATTR, "true");
        commentLabel.textContent = "User comment:";
        setStyles(commentLabel, {
          fontSize: "13px",
          fontWeight: "400",
          color: palette.foregroundMuted,
          lineHeight: "20px",
          marginTop: "8px",
        });
        body.appendChild(commentLabel);

        const commentEl = doc.createElement("div");
        commentEl.setAttribute(UI_ATTR, "true");
        commentEl.textContent = trimmedComment;
        setStyles(commentEl, {
          fontSize: "14px",
          lineHeight: "1.45",
          color: palette.foreground,
          whiteSpace: "pre-wrap",
          wordBreak: "break-word",
        });
        body.appendChild(commentEl);
      }

      if (annotation.images?.length) imageStrip(body, null, annotation.images);
      const actions = doc.createElement("div");
      actions.setAttribute(UI_ATTR, "true");
      setStyles(actions, {
        display: "flex",
        alignItems: "center",
        gap: "4px",
        flexShrink: "0",
        marginLeft: "8px",
      });

      const createRowIconBtn = (
        svg: string,
        title: string,
        hoverColor: string,
        onClick: () => void,
      ): WebElement => {
        const btn = doc.createElement("button");
        btn.setAttribute(UI_ATTR, "true");
        btn.setAttribute("type", "button");
        btn.className = "pa-icon-btn";
        btn.title = title;
        btn.innerHTML = svg;
        setStyles(btn, {
          border: "none",
          background: "transparent",
          color: palette.foregroundMuted,
          cursor: "pointer",
          padding: "5px",
          borderRadius: "7px",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
        });
        btn.addEventListener("mouseenter", () => {
          btn.style.backgroundColor = palette.surfaceHover;
          btn.style.color = hoverColor;
        });
        btn.addEventListener("mouseleave", () => {
          btn.style.backgroundColor = "transparent";
          btn.style.color = palette.foregroundMuted;
        });
        btn.addEventListener("mousedown", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
        });
        btn.addEventListener("click", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          onClick();
        });
        return btn;
      };

      const editBtn = createRowIconBtn(PENCIL_SVG, "Edit comment", palette.foreground, () => {
        jumpToAnnotation(annotation);
      });

      const deleteBtn = createRowIconBtn(TRASH_SVG, "Delete annotation", palette.danger, () => {
        rangesByAnnotationId.delete(annotation.id);
        animatedBadgeIds.delete(annotation.id);
        store.removeAnnotation(agentId, annotation.id);
      });

      actions.appendChild(editBtn);
      actions.appendChild(deleteBtn);

      row.appendChild(num);
      row.appendChild(body);
      row.appendChild(actions);
      card!.appendChild(row);
    });

    const clear = doc.createElement("button");
    clear.className = "pa-clear";
    clear.setAttribute("type", "button");
    clear.textContent = "Remove all";
    setStyles(clear, {
      position: "sticky",
      bottom: "0",
      width: "100%",
      padding: "10px 16px",
      textAlign: "right",
      backgroundColor: palette.surface,
      borderTop: "1px solid " + palette.border,
    });
    clear.addEventListener("click", () => {
      closeHoverCard(true);
      store.clearForAgent(agentId);
    });
    card.appendChild(clear);
  }

  function renderOverlays(): void {
    if (disposed) return;
    rafId = null;

    clearElement(highlightsLayer);
    clearElement(badgesLayer);
    clearElement(bookmarkHighlightsLayer);

    const palette = getPalette(store, bookmarkStore);

    const focusedAgentId = resolveFocusedAgentId();
    if (renderedAgentId !== focusedAgentId || !focusedAgentId) {
      ++jumpRequest;
      renderedAgentId = focusedAgentId;
      closeSelectionPill(true);
      closeBadgeCard(true);
      closeHoverCard(true);
      closeBookmarkPopover(true);
      rangesByAnnotationId.clear();
      animatedBadgeIds.clear();
      rangesByBookmarkId.clear();
      animatedTickIds.clear();
      pulsingBookmarkId = null;
      lastKnownScroller = null;
      if (focusedAgentId && bookmarkStore) {
        void bookmarkStore.ensureLoaded(focusedAgentId);
      }
    }
    if (pendingDraft && pendingDraft.agentId !== focusedAgentId) closeCommentBar(true);
    if (!focusedAgentId) {
      cards.dispose();
      clearElement(railLayer);
      railEl = null;
      return;
    }
    cards.update(store.getAnnotations(focusedAgentId), palette);
    if (editingBadgeId && !store.getAnnotationById(focusedAgentId, editingBadgeId)) {
      closeBadgeCard(true);
    }

    // 1. Render temporary highlight for active comment draft.
    if (pendingDraft && isRangeLive(pendingDraft.range)) {
      const rects = getClippedRects(pendingDraft.range);
      paintRects(rects, palette.highlightFill);
      if (commentBarEl && rects.length > 0) {
        const anchor = getRangeAnchorRect(pendingDraft.range);
        const barRect = commentBarEl.getBoundingClientRect();
        positionFloatingAboveRect(
          commentBarEl,
          anchor,
          barRect.width || 368,
          barRect.height || 48,
          { gap: 10, align: "left" },
        );
      }
    }

    // Dismiss the overflow list when its trigger disappears.
    if (hoverCardEl && hoverAgentId && hoverAnchorEl) {
      const currentList = store.getAnnotations(hoverAgentId);
      if (currentList.length === 0 || hoverAnchorEl.isConnected === false) {
        closeHoverCard(true);
      }
    }

    // 2. Render persistent warm-amber highlights + right-side rail for bookmarks.
    if (bookmarkStore) {
      const bookmarks = bookmarkStore.getBookmarks(focusedAgentId);
      const activeBookmarkIds = new Set(bookmarks.map((b) => b.id));
      for (const id of rangesByBookmarkId.keys()) {
        if (!activeBookmarkIds.has(id)) {
          rangesByBookmarkId.delete(id);
          animatedTickIds.delete(id);
        }
      }

      for (const bookmark of bookmarks) {
        let range = rangesByBookmarkId.get(bookmark.id);
        if (!range || !isRangeLive(range)) {
          const reanchored = reanchorTextRange(doc, bookmark);
          if (reanchored) {
            range = reanchored;
            rangesByBookmarkId.set(bookmark.id, reanchored);
          } else {
            continue;
          }
        }
        const rects = getClippedRects(range);
        if (rects.length === 0) continue;
        paintBookmarkRects(rects, palette, pulsingBookmarkId === bookmark.id);
      }

      renderBookmarkRail(focusedAgentId, bookmarks, palette);

      if (bookmarkPopoverEl && bookmarkPopoverId) {
        const idx = bookmarks.findIndex((item) => item.id === bookmarkPopoverId);
        if (idx === -1) {
          closeBookmarkPopover(true);
        } else {
          renderBookmarkPopover(focusedAgentId, bookmarks[idx], idx, hoveredTickRect, {
            animate: false,
          });
        }
      }
    } else {
      clearElement(railLayer);
      railEl = null;
    }

    // 3. Render persistent highlights + numbered blue badges for focused agent annotations.
    const annotations = store.getAnnotations(focusedAgentId);
    const activeIds = new Set(annotations.map((a) => a.id));

    for (const id of rangesByAnnotationId.keys()) {
      if (!activeIds.has(id)) {
        rangesByAnnotationId.delete(id);
        animatedBadgeIds.delete(id);
      }
    }

    annotations.forEach((annotation, idx) => {
      let range = rangesByAnnotationId.get(annotation.id);
      if (!range || !isRangeLive(range)) {
        const reanchored = reanchorTextRange(doc, annotation);
        if (reanchored) {
          range = reanchored;
          rangesByAnnotationId.set(annotation.id, reanchored);
        } else {
          return;
        }
      }

      const rects = getClippedRects(range);
      if (rects.length === 0) return;

      if (!positions.has(annotation)) rememberPosition(annotation, range);
      if (editingBadgeId === annotation.id && badgeCardEl) {
        paintRects(rects, palette.highlightFill);
        const box = badgeCardEl.getBoundingClientRect();
        const end = rects[rects.length - 1];
        positionFloatingAboveRect(
          badgeCardEl,
          { ...rects[0], top: end.top - 28, bottom: end.bottom },
          box.width,
          box.height,
          { gap: 6 },
        );
      }

      const anchor = rects[rects.length - 1];
      const badge = doc.createElement("button");
      badge.setAttribute(UI_ATTR, "true");
      badge.setAttribute("type", "button");
      if (!animatedBadgeIds.has(annotation.id)) {
        animatedBadgeIds.add(annotation.id);
        badge.className = "pa-anim-badge-in";
      }
      badge.setAttribute(
        "aria-label",
        `Annotation ${idx + 1}${annotation.comment ? `: ${annotation.comment}` : ""}`,
      );
      badge.textContent = String(idx + 1);

      const badgeLeft = clamp(anchor.right - 14, 4, win.innerWidth - 32);
      const badgeTop = clamp(anchor.top - 28, 4, win.innerHeight - 32);

      const preview = doc.createElement("span");
      preview.className = "pa-preview";
      preview.textContent = annotation.comment || annotation.selectedText;
      setStyles(preview, {
        position: "absolute",
        bottom: "calc(100% + 10px)",
        left: clamp(anchor.right, 158, Math.max(158, win.innerWidth - 158)) - badgeLeft + "px",
        transform: "translateX(-50%)",
        maxWidth: "min(294px, 90vw)",
        width: "max-content",
        padding: "5px 9px",
        borderRadius: "8px",
        border: "1px solid " + palette.border,
        color: palette.foreground,
        backgroundColor: palette.surface,
        boxShadow: palette.shadow,
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
        fontSize: "13px",
        lineHeight: "19px",
        fontWeight: "400",
        pointerEvents: "none",
      });
      badge.appendChild(preview);
      badge.className += " pa-bubble";
      setStyles(badge, {
        position: "fixed",
        left: `${Math.round(badgeLeft)}px`,
        top: `${Math.round(badgeTop)}px`,
        minWidth: "28px",
        height: "28px",
        boxSizing: "border-box",
        padding: "0 6px",
        borderRadius: "16px 16px 16px 4px",
        border: "1px solid white",
        backgroundColor: palette.badgeBg,
        color: palette.badgeFg,
        fontSize: "12px",
        fontWeight: "600",
        lineHeight: "22px",
        textAlign: "center",
        cursor: "pointer",
        pointerEvents: "auto",
        boxShadow: "none",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
      });

      badge.addEventListener("mousedown", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
      });
      badge.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        jumpToAnnotation(annotation);
      });

      badgesLayer.appendChild(badge);
    });
  }

  function scheduleRenderOverlays(): void {
    if (disposed || rafId !== null) return;
    rafId = win.requestAnimationFrame(renderOverlays);
  }

  function openBadgeEditorCard(
    agentId: string,
    annotation: Annotation,
    indexNumber: number,
    badgeRect: WebRect | null,
  ): void {
    closeSelectionPill(true);
    closeCommentBar(true);
    closeHoverCard(true);
    closeBookmarkPopover(true);
    if (editingBadgeId === annotation.id && badgeCardEl) {
      closeBadgeCard();
      return;
    }
    closeBadgeCard(true);
    editingBadgeId = annotation.id;

    const palette = getPalette(store, bookmarkStore);
    const card = doc.createElement("div");
    card.setAttribute(UI_ATTR, "true");
    card.className = "pa-anim-card-in";
    setStyles(card, {
      position: "fixed",
      width: "296px",
      boxSizing: "border-box",
      maxWidth: "calc(100vw - 24px)",
      backgroundColor: palette.surface,
      border: `1px solid ${palette.border}`,
      borderRadius: "22px",
      boxShadow: palette.shadow,
      padding: "12px 14px",
      pointerEvents: "auto",
      color: palette.foreground,
      display: "flex",
      flexDirection: "column",
      gap: "8px",
    });

    const deleteBtn = doc.createElement("button");
    deleteBtn.setAttribute(UI_ATTR, "true");
    deleteBtn.setAttribute("type", "button");
    deleteBtn.className = "pa-icon-btn";
    deleteBtn.title = "Delete annotation";
    deleteBtn.innerHTML = TRASH_SVG;
    setStyles(deleteBtn, {
      border: "none",
      background: "transparent",
      color: palette.danger,
      cursor: "pointer",
      padding: "4px",
      borderRadius: "6px",
      display: "inline-flex",
      alignItems: "center",
    });
    deleteBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      rangesByAnnotationId.delete(annotation.id);
      animatedBadgeIds.delete(annotation.id);
      store.removeAnnotation(agentId, annotation.id);
      closeBadgeCard();
    });

    const cancelBtn = doc.createElement("button");
    cancelBtn.setAttribute("type", "button");
    cancelBtn.textContent = "Cancel";
    setStyles(cancelBtn, {
      borderRadius: "16px",
      border: "1px solid " + palette.border,
      background: "transparent",
      color: palette.foreground,
      padding: "5px 10px",
      cursor: "pointer",
    });
    cancelBtn.addEventListener("click", () => closeBadgeCard());
    deleteBtn.style.marginRight = "auto";
    deleteBtn.style.color = palette.foregroundMuted;

    const textarea = doc.createElement("textarea");
    textarea.setAttribute(UI_ATTR, "true");
    textarea.value = annotation.comment;
    textarea.placeholder = "Add a comment or paste an image…";
    textarea.rows = Math.min(5, Math.max(1, Math.ceil(annotation.comment.length / 25)));
    setStyles(textarea, {
      width: "100%",
      boxSizing: "border-box",
      border: "none",
      backgroundColor: "transparent",
      color: palette.foreground,
      fontSize: "13px",
      lineHeight: "1.4",
      padding: "8px 10px",
      resize: "none",
      outline: "none",
      fontFamily: "inherit",
    });

    const footer = doc.createElement("div");
    footer.setAttribute(UI_ATTR, "true");
    setStyles(footer, {
      display: "flex",
      justifyContent: "flex-end",
      gap: "8px",
    });

    const saveComment = () =>
      pictures.save((images) => {
        if (badgeCardEl !== card) return;
        store.updateAnnotation(agentId, annotation.id, textarea.value ?? "", images);
        closeBadgeCard();
      });

    const saveBtn = doc.createElement("button");
    saveBtn.setAttribute(UI_ATTR, "true");
    saveBtn.setAttribute("type", "button");
    saveBtn.textContent = "Save";
    setStyles(saveBtn, {
      border: "none",
      borderRadius: "8px",
      backgroundColor: palette.checkBg,
      color: palette.checkFg,
      fontSize: "12px",
      fontWeight: "600",
      padding: "6px 12px",
      cursor: "pointer",
    });
    saveBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      saveComment();
    });

    textarea.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        closeBadgeCard();
        return;
      }
      if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing && ev.keyCode !== 229) {
        ev.preventDefault();
        saveComment();
      }
    });

    saveBtn.style.borderRadius = "16px";
    footer.appendChild(deleteBtn);
    footer.appendChild(cancelBtn);
    footer.appendChild(saveBtn);
    if (!badgeRect) {
      const quote = doc.createElement("div");
      quote.textContent = `#${indexNumber} · Original text unavailable: “${annotation.selectedText.slice(0, 96)}”`;
      setStyles(quote, {
        color: palette.foregroundMuted,
        fontSize: "12px",
        overflowWrap: "anywhere",
      });
      card.appendChild(quote);
    }
    card.appendChild(textarea);
    const reposition = () => {
      const box = card.getBoundingClientRect();
      if (badgeRect) positionFloatingAboveRect(card, badgeRect, box.width, box.height, { gap: 6 });
      else {
        card.style.top = Math.max(10, (win.innerHeight - box.height) / 2) + "px";
        card.style.left = Math.max(10, (win.innerWidth - box.width) / 2) + "px";
      }
    };
    const pictures = imageStrip(card, textarea, annotation.images, reposition);
    card.appendChild(footer);
    floatingLayer.appendChild(card);
    reposition();
    badgeCardEl = card;
    scheduleRenderOverlays();
    win.setTimeout(() => textarea.focus(), 0);
  }

  function openCommentBarForDraft(draft: PendingDraft, initialComment = ""): void {
    closeSelectionPill(true);
    closeBadgeCard(true);
    closeHoverCard(true);
    closeBookmarkPopover(true);
    closeCommentBar(true);

    pendingDraft = draft;
    const palette = getPalette(store, bookmarkStore);

    const bar = doc.createElement("div");
    bar.setAttribute(UI_ATTR, "true");
    bar.className = "pa-anim-pop-in";
    setStyles(bar, {
      position: "fixed",
      minWidth: "320px",
      maxWidth: "min(440px, calc(100vw - 24px))",
      width: "368px",
      backgroundColor: palette.surface,
      border: `1px solid ${palette.border}`,
      borderRadius: "25px",
      boxShadow: palette.shadow,
      padding: "7px 8px 7px 18px",
      display: "flex",
      alignItems: "center",
      gap: "10px",
      pointerEvents: "auto",
      boxSizing: "border-box",
    });

    const input = doc.createElement("textarea");
    input.setAttribute(UI_ATTR, "true");
    input.className = "pa-comment-input";
    input.placeholder = "Add a comment or paste an image…";
    input.rows = 1;
    input.value = initialComment;
    setStyles(input, {
      flex: "1",
      display: "block",
      boxSizing: "border-box",
      border: "none",
      outline: "none",
      background: "transparent",
      color: palette.foreground,
      fontSize: "14px",
      lineHeight: "20px",
      height: "34px",
      minHeight: "34px",
      maxHeight: "94px",
      margin: "0",
      padding: "7px 0",
      resize: "none",
      overflowY: "hidden",
      fontFamily: "inherit",
    });

    const autoResize = () => {
      input.style.height = "34px";
      const val = input.value ?? "";
      const isSingleLine = !val.includes("\n") && input.scrollHeight <= 38;
      if (isSingleLine) {
        input.style.height = "34px";
        input.style.overflowY = "hidden";
        bar.style.alignItems = "center";
      } else {
        const nextHeight = Math.min(94, Math.max(34, input.scrollHeight));
        input.style.height = `${nextHeight}px`;
        input.style.overflowY = input.scrollHeight > 94 ? "auto" : "hidden";
        bar.style.alignItems = "flex-end";
      }
    };
    input.addEventListener("input", autoResize);

    const submit = () =>
      pictures.save((images) => {
        if (pendingDraft !== draft) return;
        const current = pendingDraft;
        const created = store.addAnnotation({
          agentId: current.agentId,
          selectedText: current.selectedText,
          comment: input.value ?? "",
          images,
          contextBefore: current.contextBefore,
          contextAfter: current.contextAfter,
        });
        rememberPosition(created, current.range);
        rangesByAnnotationId.set(created.id, current.range);
        closeCommentBar();
        const sel = win.getSelection();
        sel?.removeAllRanges();
      });

    const submitBtn = doc.createElement("button");
    submitBtn.setAttribute(UI_ATTR, "true");
    submitBtn.setAttribute("type", "button");
    submitBtn.className = "pa-submit-btn";
    submitBtn.setAttribute("aria-label", "Add annotation");
    submitBtn.title = "Add annotation (Enter)";
    submitBtn.innerHTML = CHECK_SVG;
    setStyles(submitBtn, {
      width: "34px",
      height: "34px",
      borderRadius: "50%",
      border: "none",
      backgroundColor: palette.checkBg,
      color: palette.checkFg,
      cursor: "pointer",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: "0",
    });

    submitBtn.addEventListener("mousedown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    submitBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      submit();
    });

    input.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        closeCommentBar();
        return;
      }
      if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing && ev.keyCode !== 229) {
        ev.preventDefault();
        submit();
      }
    });

    const field = doc.createElement("div");
    setStyles(field, { flex: "1", minWidth: "0" });
    setStyles(input, { width: "100%" });
    field.appendChild(input);
    const pictures = imageStrip(field, input, [], scheduleRenderOverlays);
    bar.appendChild(field);
    bar.appendChild(submitBtn);

    const anchorRect = getRangeAnchorRect(draft.range);
    positionFloatingAboveRect(bar, anchorRect, 368, 48, { gap: 10, align: "left" });
    floatingLayer.appendChild(bar);
    commentBarEl = bar;

    scheduleRenderOverlays();
    win.setTimeout(() => {
      input.focus();
      autoResize();
    }, 0);
  }

  async function saveSelectionAsBookmark(draft: PendingDraft): Promise<boolean> {
    if (!bookmarkStore) return false;
    closeSelectionPill(true);
    const clonedRange = draft.range.cloneRange();

    let optimisticId: string | null = null;
    try {
      const saved = await bookmarkStore.addBookmark(
        {
          agentId: draft.agentId,
          selectedText: draft.selectedText,
          contextBefore: draft.contextBefore,
          contextAfter: draft.contextAfter,
          scrollTop: draft.scrollTop,
          scrollHeight: draft.scrollHeight,
          scrollRatio: draft.scrollRatio,
        },
        (optimistic) => {
          optimisticId = optimistic.id;
          rangesByBookmarkId.set(optimistic.id, clonedRange);
          win.getSelection()?.removeAllRanges();
          scheduleRenderOverlays();
        },
      );
      if (optimisticId && optimisticId !== saved.id) {
        rangesByBookmarkId.delete(optimisticId);
      }
      rangesByBookmarkId.set(saved.id, clonedRange);
      scheduleRenderOverlays();
      return true;
    } catch {
      if (optimisticId) {
        rangesByBookmarkId.delete(optimisticId);
      }
      scheduleRenderOverlays();
      return false;
    }
  }

  function showSelectionPill(draft: PendingDraft): void {
    closeSelectionPill(true);
    if (commentBarEl || badgeCardEl) return;

    const palette = getPalette(store, bookmarkStore);
    const pill = doc.createElement("div");
    pill.setAttribute(UI_ATTR, "true");
    pill.setAttribute(SELECTION_PILL_ATTR, "true");
    pill.className = "pa-anim-pill-in";
    setStyles(pill, {
      position: "fixed",
      display: "inline-flex",
      alignItems: "center",
      backgroundColor: palette.surface,
      border: `1px solid ${palette.border}`,
      borderRadius: "9999px",
      boxShadow: palette.shadow,
      overflow: "hidden",
      pointerEvents: "auto",
      userSelect: "none",
    });

    const createPillDivider = (): WebElement => {
      const divider = doc.createElement("div");
      divider.setAttribute(UI_ATTR, "true");
      setStyles(divider, {
        width: "1px",
        height: "18px",
        backgroundColor: palette.border,
        flexShrink: "0",
      });
      return divider;
    };

    const createPillButton = (
      label: string,
      onTrigger: () => void,
      options?: { iconSvg?: string; iconColor?: string; title?: string; ariaLabel?: string },
    ): WebElement => {
      const btn = doc.createElement("button");
      btn.setAttribute(UI_ATTR, "true");
      btn.setAttribute("type", "button");
      if (options?.title) btn.title = options.title;
      if (options?.ariaLabel) btn.setAttribute("aria-label", options.ariaLabel);
      setStyles(btn, {
        border: "none",
        background: "transparent",
        color: palette.foreground,
        fontSize: "13px",
        fontWeight: "500",
        padding: options?.iconSvg ? "8px 13px 8px 11px" : "8px 14px",
        cursor: "pointer",
        whiteSpace: "nowrap",
        fontFamily: "inherit",
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        transition: "background-color 120ms ease",
      });

      if (options?.iconSvg) {
        const iconSpan = doc.createElement("span");
        iconSpan.setAttribute(UI_ATTR, "true");
        iconSpan.innerHTML = options.iconSvg;
        setStyles(iconSpan, {
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          color: options.iconColor ?? palette.foreground,
          flexShrink: "0",
        });
        const labelSpan = doc.createElement("span");
        labelSpan.setAttribute(UI_ATTR, "true");
        labelSpan.textContent = label;
        btn.appendChild(iconSpan);
        btn.appendChild(labelSpan);
      } else {
        btn.textContent = label;
      }

      btn.addEventListener("mouseenter", () => {
        btn.style.backgroundColor = palette.surfaceHover;
      });
      btn.addEventListener("mouseleave", () => {
        btn.style.backgroundColor = "transparent";
      });
      btn.addEventListener("mousedown", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
      });
      btn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        onTrigger();
      });
      return btn;
    };

    const addBtn = createPillButton("Add to chat", () => {
      openCommentBarForDraft(draft);
    });

    const quickBtn = createPillButton("Quick add", () => {
      const created = store.addAnnotation({
        agentId: draft.agentId,
        selectedText: draft.selectedText,
        comment: "",
        contextBefore: draft.contextBefore,
        contextAfter: draft.contextAfter,
      });
      rememberPosition(created, draft.range);
      rangesByAnnotationId.set(created.id, draft.range);
      closeSelectionPill();
      win.getSelection()?.removeAllRanges();
    });

    pill.appendChild(addBtn);
    pill.appendChild(createPillDivider());
    pill.appendChild(quickBtn);

    if (bookmarkStore) {
      const bookmarkBtn = createPillButton(
        "Bookmark",
        () => {
          void saveSelectionAsBookmark(draft);
        },
        {
          iconSvg: BOOKMARK_SVG,
          iconColor: palette.amberStrong,
          title: "Bookmark passage (Alt+Shift+B)",
          ariaLabel: "Bookmark selected text",
        },
      );
      pill.appendChild(createPillDivider());
      pill.appendChild(bookmarkBtn);
    }

    const anchorRect = getRangeAnchorRect(draft.range);
    const estimatedWidth = bookmarkStore ? 316 : 206;
    positionFloatingAboveRect(pill, anchorRect, estimatedWidth, 36, { gap: 10, align: "left" });
    floatingLayer.appendChild(pill);
    selectionPillEl = pill;
  }

  function captureCurrentSelectionDraft(): PendingDraft | null {
    const agentId = resolveFocusedAgentId();
    if (!agentId) return null;

    const sel = win.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;

    const selectedText = sel.toString().trim();
    if (!selectedText) return null;

    const range = sel.getRangeAt(0);
    if (
      isExcludedNode(range.commonAncestorContainer) ||
      isExcludedNode(range.startContainer) ||
      isExcludedNode(range.endContainer)
    ) {
      return null;
    }

    const rect = range.getBoundingClientRect();
    if (rect.width < 1 && rect.height < 1) return null;

    const ctx = extractSelectionContext(range);
    const scroller =
      findScrollContainer(win, range.commonAncestorContainer) ?? resolveActiveScroller();

    let scrollTop: number | undefined;
    let scrollHeight: number | undefined;
    let scrollRatio: number | undefined;
    if (scroller) {
      lastKnownScroller = scroller;
      scrollTop = scroller.scrollTop;
      scrollHeight = scroller.scrollHeight;
      const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
      scrollRatio = maxScroll > 0 ? clamp(scroller.scrollTop / maxScroll, 0, 1) : 0;
    }

    return {
      agentId,
      range: range.cloneRange(),
      selectedText,
      contextBefore: ctx.contextBefore,
      contextAfter: ctx.contextAfter,
      scrollTop,
      scrollHeight,
      scrollRatio,
    };
  }

  function evaluateSelection(): void {
    if (disposed || commentBarEl) return;
    const draft = captureCurrentSelectionDraft();
    if (!draft) {
      closeSelectionPill();
      return;
    }
    showSelectionPill(draft);
  }

  function scheduleSelectionCheck(delayMs = 40): void {
    if (selectionTimer !== null) {
      win.clearTimeout(selectionTimer);
      selectionTimer = null;
    }
    selectionTimer = win.setTimeout(() => {
      selectionTimer = null;
      evaluateSelection();
    }, delayMs);
  }

  const onMouseUp = (ev: WebEvent) => {
    const targetEl = nodeToElement(ev.target);
    if (
      targetEl?.closest(`[${UI_ATTR}="true"]`) ||
      targetEl?.closest(`[${BOOKMARK_UI_ATTR}="true"]`)
    ) {
      return;
    }
    scheduleSelectionCheck(30);
  };

  const onKeyUp = (ev: WebEvent) => {
    if (ev.shiftKey) {
      scheduleSelectionCheck(30);
    }
  };

  const onKeyDown = (ev: WebEvent) => {
    if (ev.key === "Escape") {
      ++jumpRequest;
      if (commentBarEl || badgeCardEl || selectionPillEl || hoverCardEl || bookmarkPopoverEl) {
        closeAllPopovers();
      }
      return;
    }
    const isAltA = Boolean(
      ev.altKey && !ev.ctrlKey && !ev.metaKey && (ev.key === "a" || ev.key === "A"),
    );
    const isModShiftA = Boolean(
      (ev.metaKey || ev.ctrlKey) && ev.shiftKey && (ev.key === "a" || ev.key === "A"),
    );
    if (isAltA || isModShiftA) {
      const draft = captureCurrentSelectionDraft();
      if (draft) {
        ev.preventDefault();
        openCommentBarForDraft(draft);
      }
      return;
    }
    if (bookmarkStore) {
      const isAltShiftB = Boolean(
        ev.altKey &&
          ev.shiftKey &&
          !ev.ctrlKey &&
          !ev.metaKey &&
          (ev.key === "b" || ev.key === "B"),
      );
      if (isAltShiftB) {
        const draft = captureCurrentSelectionDraft();
        if (draft) {
          ev.preventDefault();
          void saveSelectionAsBookmark(draft);
        }
      }
    }
  };

  const onMouseDown = (ev: WebEvent) => {
    ++jumpRequest;
    const targetEl = nodeToElement(ev.target);
    const insideBookmarkUi = Boolean(targetEl?.closest(`[${BOOKMARK_UI_ATTR}="true"]`));
    const insideAnnotationUi =
      Boolean(targetEl?.closest(`[${UI_ATTR}="true"]`)) && !insideBookmarkUi;

    if (!insideAnnotationUi) {
      if (commentBarEl) closeCommentBar();
      if (badgeCardEl) closeBadgeCard();
      if (selectionPillEl) closeSelectionPill();
      if (hoverCardEl) closeHoverCard();
    }
    if (!insideBookmarkUi && bookmarkPopoverEl) {
      closeBookmarkPopover();
    }
  };

  const onSelectionChange = () => {
    if (commentBarEl) return;
    const sel = win.getSelection();
    if (!sel || sel.isCollapsed) {
      closeSelectionPill();
    }
  };

  const onScrollOrResize = (ev: WebEvent) => {
    const targetEl = nodeToElement(ev.target);
    if (
      targetEl?.closest(`[${UI_ATTR}="true"]`) ||
      targetEl?.closest(`[${BOOKMARK_UI_ATTR}="true"]`)
    ) {
      return;
    }
    if (selectionPillEl) {
      closeSelectionPill(true);
    }
    scheduleRenderOverlays();
  };

  doc.addEventListener("focusin", scheduleRenderOverlays, true);
  doc.addEventListener("mouseup", onMouseUp, true);
  doc.addEventListener("mousedown", onMouseDown, true);
  doc.addEventListener("keyup", onKeyUp, true);
  doc.addEventListener("keydown", onKeyDown, true);
  doc.addEventListener("selectionchange", onSelectionChange, false);
  doc.addEventListener("scroll", onScrollOrResize, true);
  win.addEventListener("resize", onScrollOrResize, false);

  let mutationObserver: WebMutationObserver | null = null;
  if (bookmarkStore && typeof win.MutationObserver === "function" && doc.body) {
    try {
      mutationObserver = new win.MutationObserver((records) => {
        if (disposed) return;
        const hasExternalMutation = records.some((rec) => {
          const el = nodeToElement(rec.target);
          return (
            !el?.closest(`[${UI_ATTR}="true"]`) &&
            !el?.closest(`[${BOOKMARK_UI_ATTR}="true"]`)
          );
        });
        if (!hasExternalMutation) return;
        if (mutationTimer !== null) return;
        mutationTimer = win.setTimeout(() => {
          mutationTimer = null;
          scheduleRenderOverlays();
        }, 120);
      });
      mutationObserver.observe(doc.body, {
        childList: true,
        subtree: true,
        characterData: false,
      });
    } catch {
      mutationObserver = null;
    }
  }

  const unsubStore = store.subscribe(() => {
    scheduleRenderOverlays();
  });
  const unsubTheme = store.subscribeTheme(() => {
    scheduleRenderOverlays();
  });
  const unsubBookmarkStore = bookmarkStore?.subscribe(() => {
    scheduleRenderOverlays();
  });
  const unsubBookmarkTheme = bookmarkStore?.subscribeTheme(() => {
    scheduleRenderOverlays();
  });
  const unsubJump = bookmarkStore?.registerJumpHandler((agentId, bookmarkId) =>
    jumpToBookmark(agentId, bookmarkId),
  );

  scheduleRenderOverlays();

  return {
    openForCurrentSelection(initialComment = ""): boolean {
      const draft = captureCurrentSelectionDraft();
      if (!draft) return false;
      openCommentBarForDraft(draft, initialComment);
      return true;
    },
    async bookmarkCurrentSelection(): Promise<boolean> {
      const draft = captureCurrentSelectionDraft();
      if (!draft) return false;
      return saveSelectionAsBookmark(draft);
    },
    jumpToBookmark,
    refresh(): void {
      scheduleRenderOverlays();
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      cancelBookmarkPopoverCloseTimer();
      if (bookmarkPopoverFeedbackTimer !== null) {
        win.clearTimeout(bookmarkPopoverFeedbackTimer);
        bookmarkPopoverFeedbackTimer = null;
      }
      if (pulseTimer !== null) {
        win.clearTimeout(pulseTimer);
        pulseTimer = null;
      }
      if (selectionTimer !== null) {
        win.clearTimeout(selectionTimer);
        selectionTimer = null;
      }
      if (mutationTimer !== null) {
        win.clearTimeout(mutationTimer);
        mutationTimer = null;
      }
      if (rafId !== null) {
        win.cancelAnimationFrame(rafId);
        rafId = null;
      }
      mutationObserver?.disconnect();
      mutationObserver = null;
      doc.removeEventListener("focusin", scheduleRenderOverlays, true);
      doc.removeEventListener("mouseup", onMouseUp, true);
      doc.removeEventListener("mousedown", onMouseDown, true);
      doc.removeEventListener("keyup", onKeyUp, true);
      doc.removeEventListener("keydown", onKeyDown, true);
      doc.removeEventListener("selectionchange", onSelectionChange, false);
      doc.removeEventListener("scroll", onScrollOrResize, true);
      win.removeEventListener("resize", onScrollOrResize, false);
      unsubJump?.();
      unsubBookmarkStore?.();
      unsubBookmarkTheme?.();
      unsubStore();
      unsubTheme();
      rangesByAnnotationId.clear();
      animatedBadgeIds.clear();
      rangesByBookmarkId.clear();
      animatedTickIds.clear();
      cards.dispose();
      root.remove();
    },
  };
}
