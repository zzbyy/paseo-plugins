import { afterEach, describe, expect, it, mock } from "bun:test";
import { existsSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BookmarkStore } from "../client/bookmark-store";
import { AnnotationStore } from "../client/store";
import { ServerBookmarkStore } from "../server/bookmark-store";
import {
  formatBookmarkCountLabel,
  formatBookmarkTime,
  truncateBookmarkText,
} from "../shared/bookmarks";

mock.module("react-native", () => ({ Platform: { OS: "web" } }));

const {
  BOOKMARK_UI_ATTR,
  UI_ATTR,
  reanchorBookmarkRange,
  startWebAnnotationOverlay,
} = await import("../client/web");

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "paseo-annotation-bookmarks-test-"));
  tempDirs.push(dir);
  return dir;
}

function makeTempStorePath(filename = "bookmarks.json"): string {
  return join(makeTempDir(), "nested", filename);
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("bookmark shared helpers", () => {
  it("formats counts, truncates previews, and formats timestamps", () => {
    expect(formatBookmarkCountLabel(1)).toBe("1 bookmark");
    expect(formatBookmarkCountLabel(4)).toBe("4 bookmarks");
    expect(truncateBookmarkText("hello   world", 20)).toBe("hello world");
    expect(truncateBookmarkText("abcdefghij", 6)).toBe("abcde…");
    const now = 1_700_000_000_000;
    expect(formatBookmarkTime(now - 10_000, now)).toBe("Just now");
    expect(formatBookmarkTime(now - 5 * 60_000, now)).toBe("5m ago");
    expect(formatBookmarkTime(now - 3 * 3_600_000, now)).toBe("3h ago");
  });
});

describe("ServerBookmarkStore persistence & migration", () => {
  it("persists add/list/remove/clear atomically across instances and enforces 0600 permissions", () => {
    const storePath = makeTempStorePath();
    const store1 = new ServerBookmarkStore(storePath);

    expect(store1.list({ agentId: "agent-1" }).bookmarks).toEqual([]);

    const added1 = store1.add({
      agentId: "agent-1",
      selectedText: "First key conclusion",
      contextBefore: "Summary:",
      contextAfter: "Next steps",
      scrollTop: 420,
      scrollHeight: 2400,
      scrollRatio: 0.25,
    });
    expect(added1.bookmarks).toHaveLength(1);
    expect(added1.bookmark.selectedText).toBe("First key conclusion");

    const added2 = store1.add({
      agentId: "agent-1",
      selectedText: "Second insight",
      scrollRatio: 0.72,
    });
    expect(added2.bookmarks).toHaveLength(2);

    store1.add({
      agentId: "agent-2",
      selectedText: "Other agent quote",
    });

    const mode = statSync(storePath).mode & 0o777;
    expect(mode).toBe(0o600);

    const store2 = new ServerBookmarkStore(storePath);
    const reloaded = store2.list({ agentId: "agent-1" }).bookmarks;
    expect(reloaded).toHaveLength(2);
    expect(reloaded[0].id).toBe(added1.bookmark.id);
    expect(reloaded[0].scrollRatio).toBe(0.25);
    expect(reloaded[1].selectedText).toBe("Second insight");
    expect(store2.list({ agentId: "agent-2" }).bookmarks).toHaveLength(1);

    const afterRemove = store2.remove({
      agentId: "agent-1",
      bookmarkId: added1.bookmark.id,
    });
    expect(afterRemove.bookmarks).toHaveLength(1);
    expect(afterRemove.bookmarks[0].id).toBe(added2.bookmark.id);

    const store3 = new ServerBookmarkStore(storePath);
    expect(store3.list({ agentId: "agent-1" }).bookmarks).toHaveLength(1);

    expect(store3.clear({ agentId: "agent-1" }).bookmarks).toEqual([]);
    const store4 = new ServerBookmarkStore(storePath);
    expect(store4.list({ agentId: "agent-1" }).bookmarks).toEqual([]);
    expect(store4.list({ agentId: "agent-2" }).bookmarks).toHaveLength(1);
  });

  it("migrates legacy bookmarks.json into the new path on first load without deleting the legacy file", () => {
    const dir = makeTempDir();
    const legacyPath = join(dir, "legacy-bookmarks.json");
    const newPath = join(dir, "annotation-state", "bookmarks.json");

    const legacyStore = new ServerBookmarkStore(legacyPath, null);
    legacyStore.add({
      agentId: "agent-legacy",
      selectedText: "Preserved across plugin merge",
      scrollRatio: 0.42,
    });

    expect(existsSync(newPath)).toBe(false);
    const migratedStore = new ServerBookmarkStore(newPath, legacyPath);
    const list = migratedStore.list({ agentId: "agent-legacy" }).bookmarks;
    expect(list).toHaveLength(1);
    expect(list[0].selectedText).toBe("Preserved across plugin merge");
    expect(existsSync(newPath)).toBe(true);
    expect(existsSync(legacyPath)).toBe(true);
    expect(statSync(newPath).mode & 0o777).toBe(0o600);
  });

  it("deduplicates identical (agentId, selectedText, contextBefore, contextAfter) while allowing distinct context", () => {
    const storePath = makeTempStorePath();
    const store = new ServerBookmarkStore(storePath);

    const first = store.add({
      agentId: "agent-1",
      selectedText: "Use atomic rename",
      contextBefore: "Step 1:",
      contextAfter: "to avoid corruption",
    });

    const dup = store.add({
      agentId: "agent-1",
      selectedText: "  Use atomic rename  ",
      contextBefore: "Step 1:",
      contextAfter: "to avoid corruption",
    });

    expect(dup.bookmark.id).toBe(first.bookmark.id);
    expect(dup.bookmarks).toHaveLength(1);

    const distinct = store.add({
      agentId: "agent-1",
      selectedText: "Use atomic rename",
      contextBefore: "Step 9:",
      contextAfter: "during recovery",
    });
    expect(distinct.bookmark.id).not.toBe(first.bookmark.id);
    expect(distinct.bookmarks).toHaveLength(2);
  });

  it("recovers cleanly from corrupt JSON without crashing", () => {
    const storePath = makeTempStorePath();
    const initStore = new ServerBookmarkStore(storePath);
    initStore.add({ agentId: "a", selectedText: "seed" });
    writeFileSync(storePath, "{not valid json!!!", "utf8");

    const origErr = console.error;
    console.error = () => {};
    try {
      const recovered = new ServerBookmarkStore(storePath);
      expect(recovered.list({ agentId: "a" }).bookmarks).toEqual([]);
      const added = recovered.add({ agentId: "a", selectedText: "fresh start" });
      expect(added.bookmarks).toHaveLength(1);
      const reloaded = new ServerBookmarkStore(storePath);
      expect(reloaded.list({ agentId: "a" }).bookmarks).toHaveLength(1);
    } finally {
      console.error = origErr;
    }
  });
});

// Lightweight mock DOM builder for unit & overlay tests.
interface MockRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

class MockNode {
  nodeType: number;
  protected _text: string | null = "";
  parentElement: MockElement | null = null;
  isConnected = true;

  constructor(nodeType: number, textContent: string | null = "") {
    this.nodeType = nodeType;
    this._text = textContent;
  }

  get textContent(): string | null {
    return this._text;
  }

  set textContent(val: string | null) {
    this._text = val;
  }
}

class MockElement extends MockNode {
  tagName: string;
  style: Record<string, string> = {};
  className = "";
  title = "";
  scrollTop = 0;
  scrollHeight = 400;
  scrollWidth = 600;
  clientHeight = 400;
  clientWidth = 600;
  children: MockNode[] = [];
  attrs = new Map<string, string>();
  listeners = new Map<string, Array<(ev: unknown) => void>>();
  rect: MockRect = { left: 0, top: 0, right: 100, bottom: 30, width: 100, height: 30 };
  visible = true;
  scrollCalls: Array<{ top?: number; behavior?: string }> = [];

  constructor(tagName: string) {
    super(1, null);
    this.tagName = tagName.toUpperCase();
  }

  override get textContent(): string | null {
    if (this.children.length === 0) return this._text ?? "";
    return this.children.map((c) => c.textContent ?? "").join("");
  }

  override set textContent(val: string | null) {
    this._text = val ?? "";
    this.children = [];
  }

  get innerHTML(): string {
    return this._html;
  }

  set innerHTML(val: string) {
    this._html = val;
    if (val === "") {
      for (const child of this.children) {
        child.parentElement = null;
        child.isConnected = false;
      }
      this.children = [];
    }
  }

  private _html = "";

  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
  }

  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null;
  }

  removeAttribute(name: string): void {
    this.attrs.delete(name);
  }

  appendChild<T extends MockNode>(child: T): T {
    child.parentElement = this;
    child.isConnected = this.isConnected;
    this.children.push(child);
    return child;
  }

  remove(): void {
    if (this.parentElement) {
      this.parentElement.children = this.parentElement.children.filter((c) => c !== this);
      this.parentElement = null;
    }
    this.isConnected = false;
  }

  contains(node: MockNode | null): boolean {
    let cur = node;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentElement;
    }
    return false;
  }

  matchesSelector(selector: string): boolean {
    const parts = selector.split(",").map((s) => s.trim());
    for (const part of parts) {
      const attrMatch = part.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
      if (attrMatch) {
        const [, attrName, attrVal] = attrMatch;
        if (attrVal === undefined) {
          if (this.attrs.has(attrName)) return true;
        } else if (this.attrs.get(attrName) === attrVal) {
          return true;
        }
        continue;
      }
      if (part.toUpperCase() === this.tagName) return true;
    }
    return false;
  }

  closest(selector: string): MockElement | null {
    let cur: MockElement | null = this;
    while (cur) {
      if (cur.matchesSelector(selector)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  querySelectorAll(selector: string): MockElement[] {
    const out: MockElement[] = [];
    const walk = (el: MockElement) => {
      for (const child of el.children) {
        if (child instanceof MockElement) {
          if (child.matchesSelector(selector)) out.push(child);
          walk(child);
        }
      }
    };
    walk(this);
    return out;
  }

  checkVisibility(): boolean {
    return this.visible;
  }

  getBoundingClientRect(): MockRect {
    return this.rect;
  }

  focus(): void {}

  scrollTo(options: { top?: number; left?: number; behavior?: "auto" | "smooth" }): void {
    this.scrollCalls.push(options);
    if (typeof options.top === "number") {
      this.scrollTop = options.top;
    }
  }

  addEventListener(type: string, listener: (ev: unknown) => void): void {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }

  removeEventListener(type: string, listener: (ev: unknown) => void): void {
    const list = this.listeners.get(type);
    if (!list) return;
    this.listeners.set(
      type,
      list.filter((fn) => fn !== listener),
    );
  }

  dispatch(type: string, extra: Record<string, unknown> = {}): void {
    const ev = {
      type,
      target: this,
      preventDefault() {},
      stopPropagation() {},
      ...extra,
    };
    for (const fn of this.listeners.get(type) ?? []) {
      fn(ev);
    }
  }
}

function collectTextNodes(root: MockNode): MockNode[] {
  const out: MockNode[] = [];
  const walk = (node: MockNode) => {
    if (node.nodeType === 3) {
      out.push(node);
      return;
    }
    if (node instanceof MockElement) {
      for (const child of node.children) {
        walk(child);
      }
    }
  };
  walk(root);
  return out;
}

describe("reanchorBookmarkRange", () => {
  it("disambiguates repeated identical passages using contextBefore and contextAfter and skips excluded UI nodes", () => {
    const body = new MockElement("body");
    const excludedUi = new MockElement("div");
    excludedUi.setAttribute(UI_ATTR, "true");
    excludedUi.appendChild(new MockNode(3, "Alpha: target phrase Beta"));
    body.appendChild(excludedUi);

    const msg1 = new MockElement("div");
    const text1 = new MockNode(3, "Intro one: target phrase ends softly.");
    msg1.appendChild(text1);
    body.appendChild(msg1);

    const msg2 = new MockElement("div");
    const text2 = new MockNode(3, "Critical finding: target phrase requires caching.");
    msg2.appendChild(text2);
    body.appendChild(msg2);

    const doc = {
      body,
      createElement: (tag: string) => new MockElement(tag),
      createTreeWalker: (root: MockNode) => {
        const nodes = collectTextNodes(root);
        let idx = 0;
        return {
          nextNode: () => (idx < nodes.length ? nodes[idx++] : null),
        };
      },
      createRange: () => {
        const range = {
          collapsed: false,
          startContainer: text1 as MockNode,
          startOffset: 0,
          endContainer: text1 as MockNode,
          endOffset: 0,
          commonAncestorContainer: msg1 as MockNode,
          cloneRange() {
            return { ...this };
          },
          toString() {
            return (this.startContainer.textContent ?? "").slice(
              this.startOffset,
              this.endOffset,
            );
          },
          getBoundingClientRect: () => ({ left: 0, top: 0, right: 80, bottom: 20, width: 80, height: 20 }),
          getClientRects: () => [{ left: 0, top: 0, right: 80, bottom: 20, width: 80, height: 20 }],
          setStart(node: MockNode, offset: number) {
            this.startContainer = node;
            this.startOffset = offset;
            this.commonAncestorContainer = node.parentElement ?? node;
          },
          setEnd(node: MockNode, offset: number) {
            this.endContainer = node;
            this.endOffset = offset;
          },
        };
        return range;
      },
      addEventListener() {},
      removeEventListener() {},
    };

    const matched = reanchorBookmarkRange(doc as never, {
      selectedText: "target phrase",
      contextBefore: "Critical finding:",
      contextAfter: "requires caching",
    });

    expect(matched).not.toBeNull();
    expect(matched!.startContainer).toBe(text2);
    expect(matched!.toString()).toBe("target phrase");
  });
});

describe("Unified web overlay: selection pill, bookmark rail, hover popover, live jump, and virtual-scroll fallback", () => {
  it("renders unified selection pill with Add to chat, Quick add, and Bookmark, plus rail, hover popover, and jump", async () => {
    const oldWindow = (globalThis as { window?: unknown }).window;
    const oldDocument = (globalThis as { document?: unknown }).document;

    const body = new MockElement("body");
    const scroller = new MockElement("div");
    scroller.style.overflowY = "auto";
    scroller.scrollTop = 100;
    scroller.scrollHeight = 2600;
    scroller.clientHeight = 600;
    scroller.rect = { left: 240, top: 60, right: 1040, bottom: 660, width: 800, height: 600 };

    const messageEl = new MockElement("div");
    const liveTextNode = new MockNode(3, "Important architectural decision: keep bookmarks persistent.");
    messageEl.appendChild(liveTextNode);
    scroller.appendChild(messageEl);
    body.appendChild(scroller);

    let virtualMounted = false;
    const virtualMsgEl = new MockElement("div");
    const virtualTextNode = new MockNode(3, "Deep archive note from turn 42.");
    virtualMsgEl.appendChild(virtualTextNode);

    const origScrollTo = scroller.scrollTo.bind(scroller);
    scroller.scrollTo = (opts) => {
      origScrollTo(opts);
      if (!virtualMounted && scroller.scrollTop >= 1400) {
        virtualMounted = true;
        scroller.appendChild(virtualMsgEl);
      }
    };

    const rafQueue: Array<() => void> = [];
    const flushRaf = () => {
      const pending = rafQueue.splice(0, rafQueue.length);
      for (const fn of pending) fn();
    };
    const timers: Array<() => void> = [];
    const flushTimers = () => {
      const pending = timers.splice(0, timers.length);
      for (const fn of pending) fn();
    };

    let activeSelectionText = "";
    let selectionCleared = false;
    const makeSelectionRange = () => ({
      collapsed: false,
      startContainer: liveTextNode as MockNode,
      startOffset: 0,
      endContainer: liveTextNode as MockNode,
      endOffset: 32,
      commonAncestorContainer: messageEl as MockNode,
      cloneRange() {
        return { ...this };
      },
      toString: () => activeSelectionText,
      getBoundingClientRect: () => ({ left: 280, top: 200, right: 520, bottom: 222, width: 240, height: 22 }),
      getClientRects: () => [{ left: 280, top: 200, right: 520, bottom: 222, width: 240, height: 22 }],
      setStart() {},
      setEnd() {},
    });

    const docListeners = new Map<string, Array<(ev: unknown) => void>>();
    const mockDoc = {
      body,
      createElement: (tag: string) => new MockElement(tag),
      querySelectorAll: (sel: string) => body.querySelectorAll(sel),
      createTreeWalker: (root: MockNode) => {
        const nodes = collectTextNodes(root);
        let idx = 0;
        return {
          nextNode: () => (idx < nodes.length ? nodes[idx++] : null),
        };
      },
      createRange: () => {
        const range = {
          collapsed: false,
          startContainer: liveTextNode as MockNode,
          startOffset: 0,
          endContainer: liveTextNode as MockNode,
          endOffset: 0,
          commonAncestorContainer: messageEl as MockNode,
          cloneRange() {
            return { ...this };
          },
          toString() {
            return (this.startContainer.textContent ?? "").slice(
              this.startOffset,
              this.endOffset,
            );
          },
          getBoundingClientRect() {
            const baseY = this.startContainer === virtualTextNode ? 1820 : 520;
            const top = scroller.rect.top + (baseY - scroller.scrollTop);
            return { left: 280, top, right: 620, bottom: top + 22, width: 340, height: 22 };
          },
          getClientRects() {
            return [this.getBoundingClientRect()];
          },
          setStart(node: MockNode, offset: number) {
            this.startContainer = node;
            this.startOffset = offset;
            this.commonAncestorContainer = node.parentElement ?? node;
          },
          setEnd(node: MockNode, offset: number) {
            this.endContainer = node;
            this.endOffset = offset;
          },
        };
        return range;
      },
      addEventListener: (type: string, fn: (ev: unknown) => void) => {
        const list = docListeners.get(type) ?? [];
        list.push(fn);
        docListeners.set(type, list);
      },
      removeEventListener: (type: string, fn: (ev: unknown) => void) => {
        const list = docListeners.get(type) ?? [];
        docListeners.set(
          type,
          list.filter((item) => item !== fn),
        );
      },
    };

    const mockWin = {
      innerWidth: 1200,
      innerHeight: 800,
      getSelection: () =>
        activeSelectionText
          ? {
              isCollapsed: false,
              rangeCount: 1,
              anchorNode: liveTextNode,
              focusNode: liveTextNode,
              toString: () => activeSelectionText,
              getRangeAt: () => makeSelectionRange(),
              removeAllRanges: () => {
                selectionCleared = true;
                activeSelectionText = "";
              },
            }
          : null,
      getComputedStyle: (el: MockElement) => ({
        overflowY: el.style.overflowY,
        pointerEvents: el.style.pointerEvents,
      }),
      requestAnimationFrame: (cb: () => void) => {
        rafQueue.push(cb);
        return rafQueue.length;
      },
      cancelAnimationFrame() {},
      setTimeout: (cb: () => void, _ms: number) => {
        timers.push(cb);
        return timers.length;
      },
      clearTimeout() {},
      addEventListener() {},
      removeEventListener() {},
    };

    (globalThis as { window?: unknown }).window = mockWin;
    (globalThis as { document?: unknown }).document = mockDoc;

    const agentComposer = {
      context: "agent",
      prompt: "",
      attachments: [],
      agent: { provider: "codex", model: "gpt", mode: null, thinking: null },
      addAttachment() {},
      removeAttachment() {},
    };
    let focusedComposer: unknown = agentComposer;

    const getComposers = (selector: { focused?: boolean; agentId?: string }) =>
      "focused" in selector
        ? focusedComposer
          ? [focusedComposer as never]
          : []
        : [agentComposer as never];

    const annotationStore = new AnnotationStore({ getComposers });
    const bookmarkStore = new BookmarkStore({ getComposers });
    annotationStore.setAgentWorkspace("agent-1", "ws-1");
    bookmarkStore.setAgentWorkspace("agent-1", "ws-1");

    const bmLive = await bookmarkStore.addBookmark({
      agentId: "agent-1",
      selectedText: "keep bookmarks persistent",
      scrollTop: 100,
      scrollHeight: 2600,
      scrollRatio: 0.05,
    });
    const bmVirtual = await bookmarkStore.addBookmark({
      agentId: "agent-1",
      selectedText: "Deep archive note from turn 42.",
      scrollTop: 1600,
      scrollHeight: 2600,
      scrollRatio: 0.8,
    });
    const bmGone = await bookmarkStore.addBookmark({
      agentId: "agent-1",
      selectedText: "Never mounted virtual text.",
      scrollTop: 1000,
      scrollHeight: 2600,
      scrollRatio: 0.5,
    });

    const overlay = startWebAnnotationOverlay(annotationStore, bookmarkStore);
    try {
      flushRaf();

      // 0. Selecting text renders ONE unified pill with Add to chat | Quick add | Bookmark.
      activeSelectionText = "Important architectural decision";
      for (const fn of docListeners.get("mouseup") ?? []) {
        fn({ type: "mouseup", target: messageEl, preventDefault() {}, stopPropagation() {} });
      }
      flushTimers();
      const pills = body.querySelectorAll('[data-paseo-selection-pill="true"]');
      expect(pills).toHaveLength(1);
      const pillButtons = pills[0].querySelectorAll("button");
      expect(pillButtons.map((b) => b.textContent)).toEqual([
        "Add to chat",
        "Quick add",
        "Bookmark",
      ]);

      // Clicking Bookmark inside the unified pill saves the bookmark and clears the selection.
      pillButtons[2].dispatch("click");
      await Promise.resolve();
      flushRaf();
      expect(selectionCleared).toBe(true);
      expect(bookmarkStore.getBookmarks("agent-1")).toHaveLength(4);
      expect(body.querySelectorAll('[data-paseo-selection-pill="true"]')).toHaveLength(0);

      // Remove the extra bookmark added via pill so the rest of the assertions test the 3 seeded ones.
      const addedViaPill = bookmarkStore
        .getBookmarks("agent-1")
        .find((b) => b.selectedText === "Important architectural decision");
      expect(addedViaPill).toBeDefined();
      await bookmarkStore.removeBookmark("agent-1", addedViaPill!.id);
      flushRaf();

      // 1. Rail renders 3 ticks docked to the right edge of the chat scroll container.
      const rails = body.querySelectorAll('[data-paseo-bookmark-rail="true"]');
      expect(rails).toHaveLength(1);
      const rail = rails[0];
      expect(rail.style.left).toBe(`${1040 - 24 - 14}px`);
      expect(rail.style.backgroundColor).toBe("transparent");
      expect(rail.style.boxShadow).toBe("none");
      const ticks = rail.querySelectorAll("[data-paseo-bookmark-tick]");
      expect(ticks).toHaveLength(3);

      // 2. Hovering first tick opens hover popover to the left with #1 + passage text.
      ticks[0].rect = { left: 1002, top: 340, right: 1026, bottom: 350, width: 24, height: 10 };
      rail.rect = { left: 1002, top: 320, right: 1026, bottom: 360, width: 24, height: 40 };
      ticks[0].dispatch("mouseenter");
      const popovers = body.querySelectorAll('[data-paseo-bookmark-popover="true"]');
      expect(popovers).toHaveLength(1);
      expect(popovers[0].textContent).toContain("#1");
      expect(popovers[0].textContent).toContain("keep bookmarks persistent");
      expect(popovers[0].textContent).toContain("Click bar to jump");

      // 3. Clicking first tick scrolls to center live text and activates pulse highlight.
      ticks[0].dispatch("click");
      flushRaf();
      expect(scroller.scrollCalls.length).toBeGreaterThan(0);
      expect(scroller.scrollTop).toBe(231);
      const pulsingBoxes = body
        .querySelectorAll(`[${BOOKMARK_UI_ATTR}="true"]`)
        .filter((el) => el.className.includes("pb-highlight-pulse"));
      expect(pulsingBoxes.length).toBeGreaterThan(0);

      // 4. Virtual-scroll fallback: jumping to bmVirtual mounts virtual text & centers it.
      const virtualJumpPromise = overlay.jumpToBookmark("agent-1", bmVirtual.id);
      flushRaf();
      const virtualJumped = await virtualJumpPromise;
      expect(virtualJumped).toBe(true);
      expect(virtualMounted).toBe(true);
      expect(scroller.scrollTop).toBe(1531);

      // 5. Permanently unmounted virtual fallback keeps saved scrollRatio position.
      ticks[2].dispatch("mouseenter");
      const goneJumpPromise = overlay.jumpToBookmark("agent-1", bmGone.id);
      flushRaf();
      await Promise.resolve();
      flushRaf();
      await Promise.resolve();
      flushRaf();
      const goneJumped = await goneJumpPromise;
      expect(goneJumped).toBe(true);
      expect(scroller.scrollTop).toBe(1000);
      const updatedPopover = body.querySelectorAll('[data-paseo-bookmark-popover="true"]')[0];
      expect(updatedPopover.textContent).toContain("Scrolled to saved area");

      // 5b. Clicking Delete inside the hover popover removes the bookmark and closes popover.
      const deleteBtns = updatedPopover
        .querySelectorAll("button")
        .filter((btn) => btn.getAttribute("aria-label") === "Delete bookmark");
      expect(deleteBtns).toHaveLength(1);
      deleteBtns[0].dispatch("click");
      flushRaf();
      expect(bookmarkStore.getBookmarks("agent-1")).toHaveLength(2);
      expect(body.querySelectorAll('[data-paseo-bookmark-popover="true"]')).toHaveLength(0);

      // 6. Switching to New workspace hides highlights and rail cleanly.
      focusedComposer = { context: "new-workspace", attachments: [] };
      overlay.refresh();
      flushRaf();
      expect(body.querySelectorAll('[data-paseo-bookmark-rail="true"]')).toHaveLength(0);

      // 7. Restoring the agent session brings back the rail with the 2 remaining bookmarks.
      focusedComposer = agentComposer;
      overlay.refresh();
      flushRaf();
      expect(body.querySelectorAll("[data-paseo-bookmark-tick]")).toHaveLength(2);

      // Verify bmLive id is still present.
      expect(bookmarkStore.getBookmarkById("agent-1", bmLive.id)).toBeDefined();
    } finally {
      overlay.dispose();
      globalThis.window = oldWindow;
      globalThis.document = oldDocument;
    }
  });
});
