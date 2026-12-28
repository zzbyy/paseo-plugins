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
    tagName, nodeType: 1, style: {}, children: [],
    appendChild(child) { this.children.push(child); },
    set innerHTML(value) { this.children = []; },
    closest: () => null, checkVisibility: () => !hidden,
    setAttribute() {}, addEventListener() {}, remove() {},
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
    addEventListener() {}, removeEventListener() {}, cancelAnimationFrame() {},
    requestAnimationFrame(fn) { frame = fn; return 1; },
  };
  const original = {
    context: "agent", attachments: [],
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
      expect(highlights.children).toHaveLength(count);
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
  } finally {
    overlay.dispose();
    globalThis.window = oldWindow;
    globalThis.document = oldDocument;
  }
});
