import { Platform } from "react-native";
import {
  type Bookmark,
  formatBookmarkTime,
  truncateBookmarkText,
} from "../shared/bookmarks";
import type { BookmarkStore } from "./store";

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
  checkVisibility?(options: {
    opacityProperty: boolean;
    visibilityProperty: boolean;
  }): boolean;
  style: WebStyle;
  className: string;
  innerHTML: string;
  scrollTop: number;
  scrollHeight: number;
  scrollWidth: number;
  clientHeight: number;
  clientWidth: number;
  title: string;
  setAttribute(name: string, value: string): void;
  getAttribute(name: string): string | null;
  removeAttribute(name: string): void;
  closest(selector: string): WebElement | null;
  contains(node: WebNode | null): boolean;
  appendChild<T extends WebNode>(child: T): T;
  remove(): void;
  focus(): void;
  scrollTo?(options: { top?: number; left?: number; behavior?: "auto" | "smooth" }): void;
  getBoundingClientRect(): WebRect;
  addEventListener(
    type: string,
    listener: (event: WebEvent) => void,
    capture?: boolean,
  ): void;
  removeEventListener(
    type: string,
    listener: (event: WebEvent) => void,
    capture?: boolean,
  ): void;
  querySelectorAll?(selector: string): Iterable<WebElement>;
}

interface WebEvent {
  type: string;
  target: WebNode | null;
  key?: string;
  shiftKey?: boolean;
  altKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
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
  addEventListener(
    type: string,
    listener: (event: WebEvent) => void,
    capture?: boolean,
  ): void;
  removeEventListener(
    type: string,
    listener: (event: WebEvent) => void,
    capture?: boolean,
  ): void;
}

interface WebMutationRecord {
  target: WebNode;
}

interface WebMutationObserver {
  observe(target: WebNode, options: { childList?: boolean; subtree?: boolean; characterData?: boolean }): void;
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
    pointerEvents?: string;
    opacity?: string;
    visibility?: string;
    display?: string;
  };
  requestAnimationFrame(cb: () => void): number;
  cancelAnimationFrame(id: number): void;
  setTimeout(cb: () => void, ms: number): number;
  clearTimeout(id: number): void;
  addEventListener(
    type: string,
    listener: (event: WebEvent) => void,
    capture?: boolean,
  ): void;
  removeEventListener(
    type: string,
    listener: (event: WebEvent) => void,
    capture?: boolean,
  ): void;
}

export const BOOKMARK_UI_ATTR = "data-paseo-bookmark-ui";
export const ANNOTATION_UI_ATTR = "data-paseo-annotation-ui";
const RAIL_ATTR = "data-paseo-bookmark-rail";
const POPOVER_ATTR = "data-paseo-bookmark-popover";
const TICK_ATTR = "data-paseo-bookmark-tick";
const PILL_ATTR = "data-paseo-bookmark-pill";

const NODE_FILTER_SHOW_TEXT = 4;
const CONTEXT_WINDOW_CHARS = 32;
const PILL_ESTIMATED_WIDTH = 116;
const PILL_ESTIMATED_HEIGHT = 36;
const RAIL_WIDTH = 34;

const OVERLAY_STYLES_CSS = `
@keyframes pb-pill-in {
  0% {
    opacity: 0;
    transform: translateY(5px) scale(0.96);
  }
  100% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}
@keyframes pb-pill-out {
  0% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
  100% {
    opacity: 0;
    transform: translateY(3px) scale(0.97);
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
.pb-anim-pill-in {
  animation: pb-pill-in 150ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
  transform-origin: center bottom;
}
.pb-anim-pill-out {
  animation: pb-pill-out 110ms ease-out forwards;
  pointer-events: none !important;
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
  transition: width 150ms cubic-bezier(0.16, 1, 0.3, 1),
              height 150ms cubic-bezier(0.16, 1, 0.3, 1),
              opacity 150ms ease,
              background-color 150ms ease,
              box-shadow 150ms ease;
}
.pb-rail {
  transition: background-color 160ms ease, border-color 160ms ease, box-shadow 160ms ease;
}
.pb-icon-btn {
  transition: background-color 120ms ease, color 120ms ease, transform 120ms ease;
}
.pb-icon-btn:active {
  transform: scale(0.92);
}
@media (prefers-reduced-motion: reduce) {
  .pb-anim-pill-in,
  .pb-anim-pill-out,
  .pb-anim-popover-in,
  .pb-anim-tick-in,
  .pb-highlight-pulse {
    animation: none !important;
  }
  .pb-tick-bar,
  .pb-rail,
  .pb-icon-btn {
    transition: none !important;
  }
}
`;

const BOOKMARK_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"></path></svg>`;
const COPY_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"></rect><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"></path></svg>`;
const CHECK_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
const JUMP_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><path d="m10 8 4 4-4 4"></path></svg>`;
const TRASH_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"></path><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path><line x1="10" x2="10" y1="11" y2="17"></line><line x1="14" x2="14" y1="11" y2="17"></line></svg>`;

function getWebGlobals(): { win: WebWindow; doc: WebDocument } | null {
  if (Platform.OS !== "web") return null;
  const g = globalThis as unknown as {
    window?: WebWindow;
    document?: WebDocument;
  };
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
      (globalThis as unknown as { navigator?: { clipboard?: { writeText?(t: string): Promise<void> } } })
        .navigator?.clipboard;
    if (clip && typeof clip.writeText === "function") {
      await clip.writeText(text);
      return true;
    }
  } catch {
    // Fallback below if unavailable.
  }
  return false;
}

function nodeToElement(node: WebNode | null): WebElement | null {
  if (!node) return null;
  if (node.nodeType === 1) return node as WebElement;
  return node.parentElement;
}

export function isExcludedNode(node: WebNode | null): boolean {
  const el = nodeToElement(node);
  if (!el) return true;
  if (el.closest(`[${BOOKMARK_UI_ATTR}="true"]`)) return true;
  if (el.closest(`[${ANNOTATION_UI_ATTR}="true"]`)) return true;
  if (
    el.closest(
      'input, textarea, select, option, [contenteditable="true"], [contenteditable=""], [role="textbox"], [role="dialog"], [aria-modal="true"], nav, [role="navigation"]',
    )
  ) {
    return true;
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

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function setStyles(el: WebElement, styles: Record<string, string>): void {
  for (const [k, v] of Object.entries(styles)) {
    el.style[k] = v;
  }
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

function findScrollContainer(win: WebWindow, node: WebNode): WebElement | null {
  let el = nodeToElement(node);
  while (el && el.tagName !== "BODY" && el.tagName !== "HTML") {
    const computed =
      typeof win.getComputedStyle === "function" ? win.getComputedStyle(el) : {};
    const overflowY = computed.overflowY ?? computed.overflow ?? el.style.overflowY ?? "";
    const isScrollableStyle =
      overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay";
    if (isScrollableStyle && el.scrollHeight > el.clientHeight + 2) {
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
      el.closest(`[${BOOKMARK_UI_ATTR}="true"]`) ||
      el.closest(`[${ANNOTATION_UI_ATTR}="true"]`) ||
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
    // Prefer the largest visible scrollable container in the main content region.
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

function isRangeLive(range: WebRange): boolean {
  try {
    if (
      range.startContainer.isConnected === false ||
      range.endContainer.isConnected === false
    ) {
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
 * Re-anchors a saved bookmark in the current DOM using selectedText plus
 * contextBefore / contextAfter disambiguation.
 */
export function reanchorBookmarkRange(
  doc: WebDocument,
  bookmark: Pick<Bookmark, "selectedText" | "contextBefore" | "contextAfter">,
): WebRange | null {
  if (!doc.body) return null;
  const needle = bookmark.selectedText;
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
    if (bookmark.contextBefore) {
      const beforeSlice = fullText.slice(
        Math.max(0, idx - CONTEXT_WINDOW_CHARS * 2),
        idx,
      );
      if (beforeSlice.endsWith(bookmark.contextBefore)) {
        score += 4;
      } else if (beforeSlice.includes(bookmark.contextBefore)) {
        score += 2;
      }
    }
    if (bookmark.contextAfter) {
      const afterSlice = fullText.slice(
        idx + needle.length,
        idx + needle.length + CONTEXT_WINDOW_CHARS * 2,
      );
      if (afterSlice.startsWith(bookmark.contextAfter)) {
        score += 4;
      } else if (afterSlice.includes(bookmark.contextAfter)) {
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

export interface SelectionPillPositionInput {
  selectionRect: WebRect;
  pillWidth: number;
  pillHeight: number;
  annotationPillRect: WebRect | null;
  viewportWidth: number;
  viewportHeight: number;
  gap?: number;
  margin?: number;
}

export interface SelectionPillPosition {
  left: number;
  top: number;
  placement: "beside-right" | "beside-left" | "above" | "below";
}

/**
 * Pure positioning helper for the selection Bookmark pill.
 * When a visible paseo-annotation pill sits near the selection, aligns on the same
 * vertical baseline 8px to its right (or 8px to its left near the right viewport edge)
 * so both pills form a cohesive, collision-free pair. Otherwise centers cleanly above
 * the selection.
 */
export function computeSelectionPillPosition(
  input: SelectionPillPositionInput,
): SelectionPillPosition {
  const margin = input.margin ?? 12;
  const pairGap = input.gap ?? 8;
  const {
    selectionRect,
    pillWidth,
    pillHeight,
    annotationPillRect,
    viewportWidth,
    viewportHeight,
  } = input;

  if (annotationPillRect && annotationPillRect.width > 0 && annotationPillRect.height > 0) {
    const alignedTop = clamp(
      annotationPillRect.top + (annotationPillRect.height - pillHeight) / 2,
      10,
      Math.max(10, viewportHeight - pillHeight - 10),
    );

    const rightCandidate = annotationPillRect.right + pairGap;
    if (rightCandidate + pillWidth <= viewportWidth - margin) {
      return {
        left: Math.round(rightCandidate),
        top: Math.round(alignedTop),
        placement: "beside-right",
      };
    }

    const leftCandidate = annotationPillRect.left - pillWidth - pairGap;
    if (leftCandidate >= margin) {
      return {
        left: Math.round(leftCandidate),
        top: Math.round(alignedTop),
        placement: "beside-left",
      };
    }

    // Ultra-narrow fallback: stack cleanly above or below the annotation pill.
    const stackedLeft = clamp(
      annotationPillRect.left,
      margin,
      Math.max(margin, viewportWidth - pillWidth - margin),
    );
    const fitsAboveAnn = annotationPillRect.top - pillHeight - 6 >= 10;
    return {
      left: Math.round(stackedLeft),
      top: Math.round(
        fitsAboveAnn
          ? annotationPillRect.top - pillHeight - 6
          : clamp(
              annotationPillRect.bottom + 6,
              10,
              Math.max(10, viewportHeight - pillHeight - 10),
            ),
      ),
      placement: fitsAboveAnn ? "above" : "below",
    };
  }

  const verticalGap = 10;
  const centeredLeft = clamp(
    selectionRect.left + selectionRect.width / 2 - pillWidth / 2,
    margin,
    Math.max(margin, viewportWidth - pillWidth - margin),
  );
  const fitsAbove = selectionRect.top - pillHeight - verticalGap >= 10;
  const top = fitsAbove
    ? selectionRect.top - pillHeight - verticalGap
    : clamp(
        selectionRect.bottom + verticalGap,
        10,
        Math.max(10, viewportHeight - pillHeight - 10),
      );
  return {
    left: Math.round(centeredLeft),
    top: Math.round(top),
    placement: fitsAbove ? "above" : "below",
  };
}

/**
 * Finds a visible floating selection pill owned by paseo-annotation near `selectionRect`.
 */
export function findVisibleAnnotationPillRect(
  doc: WebDocument,
  win: Pick<WebWindow, "innerWidth" | "innerHeight" | "getComputedStyle">,
  selectionRect: WebRect,
): WebRect | null {
  if (typeof doc.querySelectorAll !== "function") return null;

  let bestRect: WebRect | null = null;
  let bestScore = -1;

  for (const el of doc.querySelectorAll(`[${ANNOTATION_UI_ATTR}="true"]`)) {
    if (!isElementVisible(el)) continue;
    const computed =
      typeof win.getComputedStyle === "function" ? win.getComputedStyle(el) : {};
    const pointerEvents = el.style.pointerEvents || computed.pointerEvents || "";
    if (pointerEvents === "none") continue;
    if (el.style.opacity === "0" || computed.opacity === "0") continue;
    if (el.style.display === "none" || computed.display === "none") continue;
    if (el.className && el.className.includes("pop-out")) continue;

    const rect = el.getBoundingClientRect();
    // Skip full-screen overlay roots and tiny badges (22x22) or tall cards (> 72px).
    if (rect.width < 56 || rect.width > 460 || rect.height < 26 || rect.height > 72) {
      continue;
    }
    if (rect.width >= win.innerWidth - 20 || rect.height >= win.innerHeight - 20) {
      continue;
    }

    // Check vertical and horizontal proximity to the current text selection.
    const verticalDist = Math.min(
      Math.abs(selectionRect.top - rect.bottom),
      Math.abs(rect.top - selectionRect.bottom),
      Math.abs(selectionRect.top - rect.top),
    );
    if (verticalDist > 120) continue;

    const horizontalGap = Math.max(
      0,
      rect.left - selectionRect.right,
      selectionRect.left - rect.right,
    );
    if (horizontalGap > 280) continue;

    // Prefer the outer pill container (wider than an individual child button).
    const isContainer = el.tagName !== "BUTTON";
    const score = (isContainer ? 1000 : 0) + rect.width - verticalDist;
    if (score > bestScore) {
      bestScore = score;
      bestRect = rect;
    }
  }

  return bestRect;
}

interface Palette {
  isDark: boolean;
  surface: string;
  surfaceElevated: string;
  surfaceHover: string;
  border: string;
  foreground: string;
  foregroundMuted: string;
  danger: string;
  success: string;
  amber: string;
  amberStrong: string;
  amberSoft: string;
  amberBorder: string;
  highlightFill: string;
  highlightBorder: string;
  railHoverBg: string;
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

function getPalette(store: BookmarkStore): Palette {
  const colors = store.getTheme()?.colors;
  const surface0 = colors?.surface0 ?? "#ffffff";
  const lum = parseHexLuminance(surface0);
  const isDark = lum !== null ? lum < 0.45 : false;

  return {
    isDark,
    surface: colors?.surface1 ?? (isDark ? "#18181b" : "#ffffff"),
    surfaceElevated: colors?.surface1 ?? (isDark ? "#1c1c20" : "#ffffff"),
    surfaceHover: colors?.surface2 ?? (isDark ? "#27272a" : "#f4f4f5"),
    border:
      colors?.border ??
      (isDark ? "rgba(255, 255, 255, 0.11)" : "rgba(0, 0, 0, 0.09)"),
    foreground: colors?.foreground ?? (isDark ? "#fafafa" : "#09090b"),
    foregroundMuted: colors?.foregroundMuted ?? (isDark ? "#a1a1aa" : "#71717a"),
    danger: colors?.statusDanger ?? "#ef4444",
    success: colors?.statusSuccess ?? "#22c55e",
    amber: isDark ? "#F59E0B" : "#D97706",
    amberStrong: "#F59E0B",
    amberSoft: isDark ? "rgba(245, 158, 11, 0.15)" : "rgba(245, 158, 11, 0.12)",
    amberBorder: isDark ? "rgba(245, 158, 11, 0.36)" : "rgba(217, 119, 6, 0.30)",
    highlightFill: isDark
      ? "rgba(245, 158, 11, 0.28)"
      : "rgba(245, 158, 11, 0.22)",
    highlightBorder: "rgba(245, 158, 11, 0.65)",
    railHoverBg: isDark
      ? "rgba(24, 24, 27, 0.86)"
      : "rgba(255, 255, 255, 0.90)",
    shadow: isDark
      ? "0 12px 32px rgba(0, 0, 0, 0.54), 0 2px 8px rgba(0, 0, 0, 0.34)"
      : "0 10px 28px rgba(0, 0, 0, 0.11), 0 1px 4px rgba(0, 0, 0, 0.06)",
  };
}

interface PendingSelection {
  agentId: string;
  range: WebRange;
  selectedText: string;
  contextBefore?: string;
  contextAfter?: string;
  scrollTop?: number;
  scrollHeight?: number;
  scrollRatio?: number;
}

export interface WebBookmarkController {
  bookmarkCurrentSelection(): Promise<boolean>;
  jumpToBookmark(agentId: string, bookmarkId: string): Promise<boolean>;
  refresh(): void;
  dispose(): void;
}

export function startWebBookmarkOverlay(
  store: BookmarkStore,
): WebBookmarkController {
  const globals = getWebGlobals();
  if (!globals) {
    return {
      bookmarkCurrentSelection: async () => false,
      jumpToBookmark: async () => false,
      refresh: () => {},
      dispose: () => {},
    };
  }

  const { win, doc } = globals;

  const rangesByBookmarkId = new Map<string, WebRange>();
  const animatedTickIds = new Set<string>();

  let selectionPillEl: WebElement | null = null;
  let selectionPillSelection: PendingSelection | null = null;
  let pillRepositionTimer: number | null = null;
  let pillRepositionRaf: number | null = null;

  let railEl: WebElement | null = null;
  let isRailHovered = false;
  let hoveredBookmarkId: string | null = null;
  let hoveredTickRect: WebRect | null = null;

  let popoverEl: WebElement | null = null;
  let popoverBookmarkId: string | null = null;
  let popoverStatusHint: string | null = null;
  let popoverCopiedId: string | null = null;
  let popoverCloseTimer: number | null = null;
  let popoverFeedbackTimer: number | null = null;

  let pulsingBookmarkId: string | null = null;
  let pulseTimer: number | null = null;

  let selectionTimer: number | null = null;
  let mutationTimer: number | null = null;
  let rafId: number | null = null;
  let renderedAgentId: string | null = null;
  let lastKnownScroller: WebElement | null = null;
  let disposed = false;

  // Root overlay container owned solely by this plugin.
  const root = doc.createElement("div");
  root.setAttribute(BOOKMARK_UI_ATTR, "true");
  setStyles(root, {
    position: "fixed",
    inset: "0",
    pointerEvents: "none",
    zIndex: "9989",
    overflow: "visible",
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  });

  const styleTag = doc.createElement("style");
  styleTag.setAttribute(BOOKMARK_UI_ATTR, "true");
  styleTag.textContent = OVERLAY_STYLES_CSS;
  root.appendChild(styleTag);

  const highlightsLayer = doc.createElement("div");
  highlightsLayer.setAttribute(BOOKMARK_UI_ATTR, "true");
  setStyles(highlightsLayer, {
    position: "fixed",
    inset: "0",
    pointerEvents: "none",
    zIndex: "9989",
  });

  const railLayer = doc.createElement("div");
  railLayer.setAttribute(BOOKMARK_UI_ATTR, "true");
  setStyles(railLayer, {
    position: "fixed",
    inset: "0",
    pointerEvents: "none",
    zIndex: "9993",
  });

  const floatingLayer = doc.createElement("div");
  floatingLayer.setAttribute(BOOKMARK_UI_ATTR, "true");
  setStyles(floatingLayer, {
    position: "fixed",
    inset: "0",
    pointerEvents: "none",
    zIndex: "9996",
  });

  root.appendChild(highlightsLayer);
  root.appendChild(railLayer);
  root.appendChild(floatingLayer);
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
    el.className = "pb-anim-pill-out";
    win.setTimeout(() => {
      el.remove();
    }, 115);
  }

  function clearPillRepositionTimers(): void {
    if (pillRepositionTimer !== null) {
      win.clearTimeout(pillRepositionTimer);
      pillRepositionTimer = null;
    }
    if (pillRepositionRaf !== null) {
      win.cancelAnimationFrame(pillRepositionRaf);
      pillRepositionRaf = null;
    }
  }

  function closeSelectionPill(immediate = false): void {
    clearPillRepositionTimers();
    selectionPillSelection = null;
    if (!selectionPillEl) return;
    const el = selectionPillEl;
    selectionPillEl = null;
    if (immediate) {
      el.remove();
    } else {
      animateAndRemove(el);
    }
  }

  function cancelPopoverCloseTimer(): void {
    if (popoverCloseTimer !== null) {
      win.clearTimeout(popoverCloseTimer);
      popoverCloseTimer = null;
    }
  }

  function closePopover(immediate = false): void {
    cancelPopoverCloseTimer();
    hoveredBookmarkId = null;
    hoveredTickRect = null;
    popoverBookmarkId = null;
    popoverStatusHint = null;
    if (!popoverEl) return;
    const el = popoverEl;
    popoverEl = null;
    if (immediate) {
      el.remove();
    } else {
      animateAndRemove(el);
    }
    updateRailTickStyles();
  }

  function schedulePopoverClose(delayMs = 200): void {
    cancelPopoverCloseTimer();
    popoverCloseTimer = win.setTimeout(() => {
      popoverCloseTimer = null;
      closePopover();
    }, delayMs);
  }

  function setTemporaryPopoverHint(hint: string, durationMs = 2200): void {
    popoverStatusHint = hint;
    if (popoverFeedbackTimer !== null) {
      win.clearTimeout(popoverFeedbackTimer);
      popoverFeedbackTimer = null;
    }
    popoverFeedbackTimer = win.setTimeout(() => {
      popoverFeedbackTimer = null;
      if (popoverStatusHint === hint) {
        popoverStatusHint = null;
        if (popoverEl && popoverBookmarkId && renderedAgentId) {
          const bm = store.getBookmarkById(renderedAgentId, popoverBookmarkId);
          if (bm) {
            const list = store.getBookmarks(renderedAgentId);
            const idx = list.findIndex((item) => item.id === bm.id);
            if (idx >= 0) {
              renderPopover(renderedAgentId, bm, idx, hoveredTickRect, { animate: false });
            }
          }
        }
      }
    }, durationMs);
  }

  function triggerPulse(bookmarkId: string): void {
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

  function getClippedRects(range: WebRange): WebRect[] {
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
    const clipRect = scroller
      ? intersectRect(scroller.getBoundingClientRect(), viewport)
      : viewport;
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

  function paintBookmarkRects(
    rects: readonly WebRect[],
    palette: Palette,
    isPulsing: boolean,
  ): void {
    for (const r of rects) {
      const box = doc.createElement("div");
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
        backgroundColor: palette.highlightFill,
        borderBottom: `2px solid ${palette.highlightBorder}`,
        borderRadius: "2px",
        boxSizing: "border-box",
        pointerEvents: "none",
      });
      highlightsLayer.appendChild(box);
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

  async function jumpToBookmark(agentId: string, bookmarkId: string): Promise<boolean> {
    if (disposed) return false;
    const bookmark = store.getBookmarkById(agentId, bookmarkId);
    if (!bookmark) return false;

    // 1. Live DOM match (fast path).
    let range = rangesByBookmarkId.get(bookmark.id);
    if (!range || !isRangeLive(range)) {
      const reanchored = reanchorBookmarkRange(doc, bookmark);
      if (reanchored) {
        range = reanchored;
        rangesByBookmarkId.set(bookmark.id, reanchored);
      }
    }

    if (range && isRangeLive(range)) {
      centerRangeInScroller(range, true);
      triggerPulse(bookmark.id);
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

    // Jump to saved region and probe across frames for virtualized list mounting.
    scrollContainerTo(scroller, savedTarget, false);

    const probeOffsets = [0, -scroller.clientHeight * 0.35, scroller.clientHeight * 0.35];
    for (const offset of probeOffsets) {
      if (disposed) return false;
      if (offset !== 0) {
        scrollContainerTo(scroller, savedTarget + offset, false);
      }
      await waitNextFrame();
      if (disposed) return false;
      const reanchored = reanchorBookmarkRange(doc, bookmark);
      if (reanchored && isRangeLive(reanchored)) {
        rangesByBookmarkId.set(bookmark.id, reanchored);
        centerRangeInScroller(reanchored, true);
        triggerPulse(bookmark.id);
        scheduleRenderOverlays();
        return true;
      }
    }

    // Still unmounted in virtualized DOM: keep saved scrolled position and inform user cleanly.
    scrollContainerTo(scroller, savedTarget, false);
    scheduleRenderOverlays();
    setTemporaryPopoverHint("Scrolled to saved area", 2600);
    if (popoverEl && popoverBookmarkId === bookmark.id) {
      const list = store.getBookmarks(agentId);
      const idx = list.findIndex((item) => item.id === bookmark.id);
      if (idx >= 0) {
        renderPopover(agentId, bookmark, idx, hoveredTickRect, { animate: false });
      }
    }
    return true;
  }

  function updateRailTickStyles(): void {
    if (!railEl) return;
    const palette = getPalette(store);

    setStyles(railEl, {
      backgroundColor: isRailHovered ? palette.railHoverBg : "transparent",
      borderColor: isRailHovered ? palette.border : "transparent",
      boxShadow: isRailHovered ? palette.shadow : "none",
    });

    if (typeof railEl.querySelectorAll !== "function") return;
    for (const btn of railEl.querySelectorAll(`[${TICK_ATTR}]`)) {
      const id = btn.getAttribute(TICK_ATTR);
      const isActive = id === hoveredBookmarkId || id === popoverBookmarkId;
      const isPulsing = id === pulsingBookmarkId;
      const bar =
        typeof btn.querySelectorAll === "function"
          ? Array.from(btn.querySelectorAll("span"))[0]
          : null;
      if (!bar) continue;
      if (isActive || isPulsing) {
        setStyles(bar, {
          width: "22px",
          height: "4px",
          opacity: "1",
          backgroundColor: palette.amberStrong,
          boxShadow: "0 0 8px rgba(245, 158, 11, 0.48)",
        });
      } else {
        setStyles(bar, {
          width: isRailHovered ? "16px" : "14px",
          height: "3.5px",
          opacity: isRailHovered ? "0.78" : "0.56",
          backgroundColor: palette.amber,
          boxShadow: "none",
        });
      }
    }
  }

  function renderPopover(
    agentId: string,
    bookmark: Bookmark,
    index: number,
    tickRect: WebRect | null,
    options: { animate?: boolean } = {},
  ): void {
    const palette = getPalette(store);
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

    let card = popoverEl;
    const isNew = !card;
    if (!card) {
      card = doc.createElement("div");
      card.setAttribute(BOOKMARK_UI_ATTR, "true");
      card.setAttribute(POPOVER_ATTR, "true");
      card.addEventListener("mouseenter", () => {
        cancelPopoverCloseTimer();
      });
      card.addEventListener("mouseleave", () => {
        schedulePopoverClose(200);
      });
      card.addEventListener("mousedown", (ev) => {
        ev.stopPropagation();
      });
      floatingLayer.appendChild(card);
      popoverEl = card;
    }

    popoverBookmarkId = bookmark.id;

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
    meta.setAttribute(BOOKMARK_UI_ATTR, "true");
    setStyles(meta, {
      display: "flex",
      alignItems: "center",
      gap: "7px",
      minWidth: "0",
    });

    const badge = doc.createElement("span");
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

    const isCopied = popoverCopiedId === bookmark.id;
    const copyBtn = createActionBtn(
      isCopied ? CHECK_SVG : COPY_SVG,
      isCopied ? "Copied" : "Copy text",
      isCopied ? palette.success : palette.foreground,
      () => {
        void copyTextToClipboard(bookmark.selectedText).then((ok) => {
          if (!ok || disposed) return;
          popoverCopiedId = bookmark.id;
          setTemporaryPopoverHint("Copied to clipboard", 1400);
          renderPopover(agentId, bookmark, index, hoveredTickRect, { animate: false });
          win.setTimeout(() => {
            if (popoverCopiedId === bookmark.id) {
              popoverCopiedId = null;
              if (popoverEl && popoverBookmarkId === bookmark.id) {
                renderPopover(agentId, bookmark, index, hoveredTickRect, { animate: false });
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
        closePopover(true);
        void store.removeBookmark(agentId, bookmark.id);
      },
    );

    actions.appendChild(copyBtn);
    actions.appendChild(jumpBtn);
    actions.appendChild(deleteBtn);
    header.appendChild(meta);
    header.appendChild(actions);

    // Body
    const bodyWrap = doc.createElement("div");
    bodyWrap.setAttribute(BOOKMARK_UI_ATTR, "true");
    setStyles(bodyWrap, {
      padding: "10px 12px",
      maxHeight: "220px",
      overflowY: "auto",
    });

    const passage = doc.createElement("div");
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
    footer.setAttribute(BOOKMARK_UI_ATTR, "true");
    footer.textContent = popoverStatusHint ?? "Click bar to jump";
    setStyles(footer, {
      padding: "6px 12px 8px 12px",
      fontSize: "11px",
      color: popoverStatusHint ? palette.amberStrong : palette.foregroundMuted,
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
      if (popoverEl) closePopover(true);
      return;
    }

    const scroller = resolveActiveScroller();
    const scrollerRect = scroller ? scroller.getBoundingClientRect() : null;
    const hasValidScroller =
      scrollerRect !== null && scrollerRect.width >= 180 && scrollerRect.height >= 120;

    const railLeft = hasValidScroller
      ? clamp(
          Math.round(scrollerRect!.right - RAIL_WIDTH - 12),
          12,
          Math.max(12, win.innerWidth - RAIL_WIDTH - 10),
        )
      : Math.max(12, win.innerWidth - RAIL_WIDTH - 12);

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
      display: "flex",
      flexDirection: "column",
      alignItems: "flex-end",
      gap: "2px",
      padding: "7px 4px",
      borderRadius: "9999px",
      border: `1px solid ${isRailHovered ? palette.border : "transparent"}`,
      backgroundColor: isRailHovered ? palette.railHoverBg : "transparent",
      boxShadow: isRailHovered ? palette.shadow : "none",
      pointerEvents: "auto",
      boxSizing: "border-box",
      userSelect: "none",
    });

    rail.addEventListener("mouseenter", () => {
      cancelPopoverCloseTimer();
      isRailHovered = true;
      updateRailTickStyles();
    });

    rail.addEventListener("mouseleave", () => {
      isRailHovered = false;
      updateRailTickStyles();
      schedulePopoverClose(200);
    });

    rail.addEventListener("mousedown", (ev) => {
      ev.stopPropagation();
    });

    bookmarks.forEach((bookmark, index) => {
      const btn = doc.createElement("button");
      btn.setAttribute(BOOKMARK_UI_ATTR, "true");
      btn.setAttribute(TICK_ATTR, bookmark.id);
      btn.setAttribute("type", "button");
      btn.setAttribute(
        "aria-label",
        `Bookmark #${index + 1}: ${truncateBookmarkText(bookmark.selectedText, 64)}`,
      );
      setStyles(btn, {
        width: "26px",
        height: "14px",
        padding: "0 2px",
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
        bookmark.id === popoverBookmarkId ||
        bookmark.id === pulsingBookmarkId;

      setStyles(bar, {
        display: "block",
        width: isActive ? "22px" : isRailHovered ? "16px" : "14px",
        height: isActive ? "4px" : "3.5px",
        borderRadius: "9999px",
        backgroundColor: isActive ? palette.amberStrong : palette.amber,
        opacity: isActive ? "1" : isRailHovered ? "0.78" : "0.56",
        boxShadow: isActive ? "0 0 8px rgba(245, 158, 11, 0.48)" : "none",
        pointerEvents: "none",
      });

      btn.appendChild(bar);

      btn.addEventListener("mouseenter", () => {
        cancelPopoverCloseTimer();
        isRailHovered = true;
        hoveredBookmarkId = bookmark.id;
        hoveredTickRect = btn.getBoundingClientRect();
        updateRailTickStyles();
        renderPopover(agentId, bookmark, index, hoveredTickRect, {
          animate: popoverBookmarkId !== bookmark.id,
        });
      });

      btn.addEventListener("focus", () => {
        cancelPopoverCloseTimer();
        hoveredBookmarkId = bookmark.id;
        hoveredTickRect = btn.getBoundingClientRect();
        updateRailTickStyles();
        renderPopover(agentId, bookmark, index, hoveredTickRect, {
          animate: popoverBookmarkId !== bookmark.id,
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

  function renderOverlays(): void {
    if (disposed) return;
    rafId = null;

    clearElement(highlightsLayer);

    const palette = getPalette(store);
    const focusedAgentId = store.resolveFocusedAgentId();

    if (renderedAgentId !== focusedAgentId || !focusedAgentId) {
      renderedAgentId = focusedAgentId;
      closeSelectionPill(true);
      closePopover(true);
      rangesByBookmarkId.clear();
      animatedTickIds.clear();
      pulsingBookmarkId = null;
      lastKnownScroller = null;
      if (focusedAgentId) {
        void store.ensureLoaded(focusedAgentId);
      }
    }

    if (!focusedAgentId) {
      clearElement(railLayer);
      railEl = null;
      return;
    }

    const bookmarks = store.getBookmarks(focusedAgentId);
    const activeIds = new Set(bookmarks.map((b) => b.id));
    for (const id of rangesByBookmarkId.keys()) {
      if (!activeIds.has(id)) {
        rangesByBookmarkId.delete(id);
        animatedTickIds.delete(id);
      }
    }

    // 1. Re-anchor and render warm-amber highlights for visible bookmarks.
    for (const bookmark of bookmarks) {
      let range = rangesByBookmarkId.get(bookmark.id);
      if (!range || !isRangeLive(range)) {
        const reanchored = reanchorBookmarkRange(doc, bookmark);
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

    // 2. Render right-side bookmark tick rail.
    renderBookmarkRail(focusedAgentId, bookmarks, palette);

    // 3. Keep hover popover synchronized if open.
    if (popoverEl && popoverBookmarkId) {
      const idx = bookmarks.findIndex((item) => item.id === popoverBookmarkId);
      if (idx === -1) {
        closePopover(true);
      } else {
        renderPopover(focusedAgentId, bookmarks[idx], idx, hoveredTickRect, {
          animate: false,
        });
      }
    }
  }

  function scheduleRenderOverlays(): void {
    if (disposed || rafId !== null) return;
    rafId = win.requestAnimationFrame(renderOverlays);
  }

  function positionSelectionPill(pill: WebElement, selection: PendingSelection): void {
    if (!isRangeLive(selection.range)) {
      closeSelectionPill(true);
      return;
    }
    const selectionRect = getRangeAnchorRect(selection.range);
    const annotationPillRect = findVisibleAnnotationPillRect(doc, win, selectionRect);
    const measured = pill.getBoundingClientRect();
    const pillWidth = measured.width >= 60 ? measured.width : PILL_ESTIMATED_WIDTH;
    const pillHeight = measured.height >= 24 ? measured.height : PILL_ESTIMATED_HEIGHT;

    const pos = computeSelectionPillPosition({
      selectionRect,
      pillWidth,
      pillHeight,
      annotationPillRect,
      viewportWidth: win.innerWidth,
      viewportHeight: win.innerHeight,
    });

    pill.style.left = `${pos.left}px`;
    pill.style.top = `${pos.top}px`;
  }

  async function saveSelectionAsBookmark(selection: PendingSelection): Promise<boolean> {
    closeSelectionPill(true);
    const clonedRange = selection.range.cloneRange();

    let optimisticId: string | null = null;
    try {
      const saved = await store.addBookmark(
        {
          agentId: selection.agentId,
          selectedText: selection.selectedText,
          contextBefore: selection.contextBefore,
          contextAfter: selection.contextAfter,
          scrollTop: selection.scrollTop,
          scrollHeight: selection.scrollHeight,
          scrollRatio: selection.scrollRatio,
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

  function showSelectionPill(selection: PendingSelection): void {
    closeSelectionPill(true);

    const palette = getPalette(store);
    const pill = doc.createElement("div");
    pill.setAttribute(BOOKMARK_UI_ATTR, "true");
    pill.setAttribute(PILL_ATTR, "true");
    pill.className = "pb-anim-pill-in";
    setStyles(pill, {
      position: "fixed",
      display: "inline-flex",
      alignItems: "center",
      height: `${PILL_ESTIMATED_HEIGHT}px`,
      backgroundColor: palette.surface,
      border: `1px solid ${palette.border}`,
      borderRadius: "9999px",
      boxShadow: palette.shadow,
      overflow: "hidden",
      pointerEvents: "auto",
      userSelect: "none",
      boxSizing: "border-box",
    });

    const btn = doc.createElement("button");
    btn.setAttribute(BOOKMARK_UI_ATTR, "true");
    btn.setAttribute("type", "button");
    btn.setAttribute("aria-label", "Bookmark selected text");
    btn.title = "Bookmark passage (Alt+Shift+B)";
    setStyles(btn, {
      border: "none",
      background: "transparent",
      color: palette.foreground,
      fontSize: "13px",
      fontWeight: "500",
      padding: "0 13px 0 11px",
      height: "100%",
      cursor: "pointer",
      whiteSpace: "nowrap",
      fontFamily: "inherit",
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      transition: "background-color 120ms ease",
    });

    const iconSpan = doc.createElement("span");
    iconSpan.setAttribute(BOOKMARK_UI_ATTR, "true");
    iconSpan.innerHTML = BOOKMARK_SVG;
    setStyles(iconSpan, {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      color: palette.amberStrong,
      flexShrink: "0",
    });

    const labelSpan = doc.createElement("span");
    labelSpan.setAttribute(BOOKMARK_UI_ATTR, "true");
    labelSpan.textContent = "Bookmark";

    btn.appendChild(iconSpan);
    btn.appendChild(labelSpan);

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
      void saveSelectionAsBookmark(selection);
    });

    pill.appendChild(btn);
    floatingLayer.appendChild(pill);
    selectionPillEl = pill;
    selectionPillSelection = selection;

    positionSelectionPill(pill, selection);

    // Re-check once after RAF and ~65ms so if paseo-annotation mounts its selection pill
    // slightly after us, we glide cleanly beside it with zero overlap.
    pillRepositionRaf = win.requestAnimationFrame(() => {
      pillRepositionRaf = null;
      if (selectionPillEl === pill && selectionPillSelection === selection) {
        positionSelectionPill(pill, selection);
      }
    });
    pillRepositionTimer = win.setTimeout(() => {
      pillRepositionTimer = null;
      if (selectionPillEl === pill && selectionPillSelection === selection) {
        positionSelectionPill(pill, selection);
      }
    }, 65);
  }

  function captureCurrentSelection(): PendingSelection | null {
    const agentId = store.resolveFocusedAgentId();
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
    if (disposed) return;
    const selection = captureCurrentSelection();
    if (!selection) {
      closeSelectionPill();
      return;
    }
    showSelectionPill(selection);
  }

  function scheduleSelectionCheck(delayMs = 45): void {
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
      targetEl?.closest(`[${BOOKMARK_UI_ATTR}="true"]`) ||
      targetEl?.closest(`[${ANNOTATION_UI_ATTR}="true"]`)
    ) {
      return;
    }
    scheduleSelectionCheck(45);
  };

  const onMouseDown = (ev: WebEvent) => {
    const targetEl = nodeToElement(ev.target);
    if (targetEl?.closest(`[${BOOKMARK_UI_ATTR}="true"]`)) return;
    if (selectionPillEl) closeSelectionPill();
    if (popoverEl) closePopover();
  };

  const onKeyUp = (ev: WebEvent) => {
    if (ev.shiftKey) {
      scheduleSelectionCheck(45);
    }
  };

  const onKeyDown = (ev: WebEvent) => {
    if (ev.key === "Escape") {
      if (selectionPillEl) closeSelectionPill();
      if (popoverEl) closePopover();
      return;
    }
    const isAltShiftB = Boolean(
      ev.altKey &&
        ev.shiftKey &&
        !ev.ctrlKey &&
        !ev.metaKey &&
        (ev.key === "b" || ev.key === "B"),
    );
    if (isAltShiftB) {
      const selection = captureCurrentSelection();
      if (selection) {
        ev.preventDefault();
        void saveSelectionAsBookmark(selection);
      }
    }
  };

  const onSelectionChange = () => {
    const sel = win.getSelection();
    if (!sel || sel.isCollapsed) {
      closeSelectionPill();
    }
  };

  const onScrollOrResize = () => {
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
  if (typeof win.MutationObserver === "function" && doc.body) {
    try {
      mutationObserver = new win.MutationObserver((records) => {
        if (disposed) return;
        const hasExternalMutation = records.some((rec) => {
          const el = nodeToElement(rec.target);
          return (
            !el?.closest(`[${BOOKMARK_UI_ATTR}="true"]`) &&
            !el?.closest(`[${ANNOTATION_UI_ATTR}="true"]`)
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
  const unsubJump = store.registerJumpHandler((agentId, bookmarkId) =>
    jumpToBookmark(agentId, bookmarkId),
  );

  scheduleRenderOverlays();

  return {
    async bookmarkCurrentSelection(): Promise<boolean> {
      const selection = captureCurrentSelection();
      if (!selection) return false;
      return saveSelectionAsBookmark(selection);
    },
    jumpToBookmark,
    refresh(): void {
      scheduleRenderOverlays();
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      clearPillRepositionTimers();
      cancelPopoverCloseTimer();
      if (popoverFeedbackTimer !== null) {
        win.clearTimeout(popoverFeedbackTimer);
        popoverFeedbackTimer = null;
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
      unsubJump();
      unsubStore();
      unsubTheme();
      rangesByBookmarkId.clear();
      animatedTickIds.clear();
      root.remove();
    },
  };
}
