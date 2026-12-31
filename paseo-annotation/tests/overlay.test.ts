import { expect, it, mock } from "bun:test";
import { AnnotationStore } from "../client/store";

mock.module("react-native", () => ({ Platform: { OS: "web" } }));
const { startWebAnnotationOverlay } = await import("../client/web");

it("hides highlights and badges on New workspace and restores the original session", () => {
  const oldWindow = globalThis.window;
  const oldDocument = globalThis.document;
  let frame;
  let hidden = false;
  const listeners = new Map();
  const element = (tagName) => ({
    tagName, nodeType: 1, style: { setProperty() {} }, children: [], handlers: {},
    getBoundingClientRect: () => ({ left: 0, top: 500, right: 170, bottom: 550, width: 170, height: 50 }),
    append(...nodes) { nodes.forEach(n => this.appendChild(n)); },
    prepend(n) { n.parentElement = this; this.children.unshift(n); },
    replaceChildren() { this.children = []; },
    focus() {}, removeAttribute() {},
    appendChild(child) { child.parentElement = this; this.children.push(child); },
    set innerHTML(value) { this.children = []; },
    closest: () => null, checkVisibility: () => !hidden,
    setAttribute() {}, addEventListener(key, fn) { this.handlers[key] = fn; },
    remove() {
      if (this.parentElement) this.parentElement.children = this.parentElement.children.filter(c => c !== this);
    },
  });
  const body = element("BODY");
  const node = { nodeType: 3, parentElement: body, textContent: "quote" };
  const rect = { left: 10, right: 90, top: 40, bottom: 60, width: 80, height: 20 };
  globalThis.document = {
    body, createElement: element,
    addEventListener: (key, fn) => listeners.set(key, fn),
    removeEventListener: key => listeners.delete(key),
    createTreeWalker: () => {
      const nodes = [node];
      return { nextNode: () => nodes.pop() };
    },
    createRange: () => ({
      startContainer: node, endContainer: node, commonAncestorContainer: node,
      setStart() {}, setEnd() {}, getClientRects: () => [rect], getBoundingClientRect: () => rect,
    }),
  };
  globalThis.window = {
    innerWidth: 800, innerHeight: 600,
    getComputedStyle: () => ({ overflowY: "auto" }),
    setTimeout(fn) { fn(); return 1; },
    addEventListener() {}, removeEventListener() {}, cancelAnimationFrame() {},
    requestAnimationFrame(fn) { frame = fn; return 1; },
  };
  const original = {
    context: "agent", attachments: [],
    removeAttachment() { this.attachments = []; },
    addAttachment(att) { this.attachments.push(att); },
  };
  let focused = original;
  const store = new AnnotationStore({
    getComposers: selector => "focused" in selector ? (focused ? [focused] : []) : [original],
  });
  store.addAnnotation({ agentId: "a", selectedText: "quote", comment: "mine" });
  const seen = store.observeComposerAttachments(original.attachments, null);
  const overlay = startWebAnnotationOverlay(store);
  try {
    const [, highlights, badges] = body.children[0].children;
    const check = count => {
      const draw = frame;
      frame = undefined;
      draw();
      expect(highlights.children).toHaveLength(0);
      expect(badges.children).toHaveLength(count);
    };
    check(1);
    focused = { context: "new-workspace", attachments: [] };
    listeners.get("focusin")();
    check(0);
    focused = null;
    overlay.refresh();
    check(0);
    store.observeComposerAttachments([], seen);
    expect(store.getAnnotations("a")).toHaveLength(1);
    focused = original;
    hidden = true;
    overlay.refresh();
    check(0);
    hidden = false;
    overlay.refresh();
    check(1);

    const tray = element("div");
    tray.clientWidth = 600;
    const pill = element("div");
    pill.textContent = "4 annotations";
    const line = element("div");
    const chips = element("div");
    tray.append(line);
    line.append(chips);
    chips.append(pill);
    const replaced = new Set();
    for (const el of [line, pill]) {
      el.setAttribute = key => { if (key === "data-pa-replaced") replaced.add(el); };
      el.removeAttribute = key => { if (key === "data-pa-replaced") replaced.delete(el); };
    }
    pill.closest = selector => selector.includes("attachment-tray") ? tray : line;
    document.querySelectorAll = () => [pill];
    const scroll = element("div");
    Object.assign(scroll, { scrollTop: 1000, clientHeight: 500, scrollHeight: 3000,
      getBoundingClientRect: () => ({left:0,top:0,bottom:500,right:800,width:800,height:500}) });
    node.parentElement = scroll;
    for (const comment of ["second", "third", "fourth"]) {
      store.addAnnotation({agentId:"a",selectedText:"quote",comment});
    }
    check(4);
    expect(replaced.has(line)).toBe(true);
    const file = element("div");
    chips.append(file);
    overlay.refresh();
    check(4);
    expect(replaced.has(line)).toBe(false);
    expect(replaced.has(pill)).toBe(true);
    file.remove();
    overlay.refresh();
    check(4);
    expect(replaced.has(line)).toBe(true);
    expect(replaced.has(pill)).toBe(false);
    const row = tray.children[0];
    const more = row.children.at(-1);
    expect(more.textContent).toBe("+1");
    more.onclick();
    const floating = body.children[0].children[3];
    const list = floating.children[0];
    expect(list.children.at(-1).textContent).toBe("Remove all");
    const edit = list.children.filter(n => n.className === "pa-list-row")[3].children[2].children[0];
    edit.handlers.click({preventDefault(){},stopPropagation(){}});
    expect(scroll.scrollTop).toBe(800);
    expect(floating.children).toHaveLength(1);
    const editor = floating.children[0];
    expect(editor.children[0].value).toBe("fourth");
    frame();
    expect(highlights.children).toHaveLength(1);
    editor.children.at(-1).children[1].handlers.click();
    check(4);
    expect(original.attachments).toHaveLength(1);
  } finally {
    overlay.dispose();
    globalThis.window = oldWindow;
    globalThis.document = oldDocument;
  }
});


import { visibleCards } from "../client/cards";

it("fits two-line cards and reserves the overflow button only when needed", () => {
  expect(visibleCards(712, [170, 170, 234, 200])).toBe(3);
  expect(visibleCards(900, [170, 170, 234, 200])).toBe(4);
  expect(visibleCards(350, [170, 170, 234, 200])).toBe(1);
  expect(visibleCards(348, [170, 170])).toBe(2);
});
