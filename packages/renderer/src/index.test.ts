/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseHTML } from "linkedom";
import { DEFAULT_THEME_TOKENS, type PopupDocument } from "@email-popup/schema";
import { renderPopup } from "./index.ts";

function placeholderShell(): PopupDocument["shell"] {
  return {
    id: "shell",
    type: "container",
    props: {},
    style: {},
    children: [{ id: "ph", type: "placeholder", props: {}, style: {} }],
  };
}

function emailDocument(overrides: Partial<PopupDocument> = {}): PopupDocument {
  return {
    version: 2,
    id: "var_1",
    name: "Classic email",
    theme: DEFAULT_THEME_TOKENS,
    shell: placeholderShell(),
    steps: [
      {
        id: "s_capture",
        type: "capture_email",
        name: "Email",
        content: {
          id: "stack",
          type: "container",
          props: {},
          style: {},
          children: [
            {
              id: "headline",
              type: "heading1",
              props: { content: "Join the list", expressionsEnabled: false },
              style: {},
            },
            {
              id: "email",
              type: "input_email",
              props: {
                placeholder: "Email address",
                required: true,
                errorEmpty: "Required",
                errorInvalid: "Invalid",
              },
              style: {},
            },
            {
              id: "go",
              type: "submit_button",
              props: { label: "Subscribe", submitsForm: "f1" },
              style: {},
            },
          ],
        },
      },
    ],
    settings: {
      layout: "modal",
      overlay: { color: "rgba(0,0,0,0.45)", blur: 0 },
      closeButton: { enabled: true, delayMs: 0, position: "top-right" },
      dismissOnOverlayClick: true,
      dismissOnEscape: true,
      floatingButton: { enabled: false, label: "Open", position: "bottom-right" },
      a11yLabel: "Email signup",
    },
    ...overrides,
  };
}

function page() {
  const { window, document } = parseHTML("<html><body></body></html>");
  Object.assign(globalThis, { document, window });
  return document;
}

test("renders a document into a dialog with shell + step content", () => {
  const document = page();
  const result = renderPopup(emailDocument(), { document });
  assert.ok(result);
  const html = result.root.outerHTML;
  assert.match(html, /id="ep-root-var_1"/);
  assert.match(html, /role="dialog"/);
  assert.match(html, /aria-modal="true"/);
  assert.match(html, /aria-label="Email signup"/);
  assert.match(html, /Join the list/);
  assert.match(html, /data-ep-type="input_email"/);
  assert.match(html, /data-ep-close="true"/);
  assert.match(html, /all: revert/);
  assert.match(html, /:host \*:where/);
  assert.match(html, /--ep-color-text:#111111/);
  assert.equal(document.body.contains(result.root), true);
  result.destroy();
  assert.equal(document.body.contains(result.root), false);
});

test("setStep swaps placeholder content", () => {
  const document = page();
  const doc = emailDocument({
    steps: [
      {
        id: "s_one",
        type: "message",
        name: "One",
        content: {
          id: "t1",
          type: "text",
          props: { content: "First step", expressionsEnabled: false },
          style: {},
        },
      },
      {
        id: "s_two",
        type: "message",
        name: "Two",
        content: {
          id: "t2",
          type: "text",
          props: { content: "Second step", expressionsEnabled: false },
          style: {},
        },
      },
    ],
  });
  const result = renderPopup(doc, { document, stepId: "s_one" });
  assert.ok(result);
  assert.match(result.root.outerHTML, /First step/);
  result.setStep("s_two");
  assert.match(result.root.outerHTML, /Second step/);
  assert.doesNotMatch(result.root.outerHTML, /First step/);
  result.destroy();
});

test("setStep keeps the shell node and only replaces placeholder children", () => {
  const document = page();
  const doc = emailDocument({
    steps: [
      {
        id: "s_one",
        type: "message",
        name: "One",
        content: {
          id: "t1",
          type: "text",
          props: { content: "First step", expressionsEnabled: false },
          style: {},
        },
      },
      {
        id: "s_two",
        type: "message",
        name: "Two",
        content: {
          id: "t2",
          type: "text",
          props: { content: "Second step", expressionsEnabled: false },
          style: {},
        },
      },
    ],
  });
  const result = renderPopup(doc, { document, stepId: "s_one" });
  assert.ok(result);
  const shell = result.root.querySelector('[data-ep-id="shell"]');
  const placeholder = result.root.querySelector('[data-ep-type="placeholder"]');
  assert.ok(shell);
  assert.ok(placeholder);
  result.setStep("s_two");
  assert.equal(result.root.querySelector('[data-ep-id="shell"]'), shell);
  assert.equal(result.root.querySelector('[data-ep-type="placeholder"]'), placeholder);
  assert.match(placeholder.textContent || "", /Second step/);
  result.destroy();
});

test("first visible image is eager; later images are lazy", () => {
  const document = page();
  const doc = emailDocument();
  doc.steps[0].content = {
    id: "stack",
    type: "container",
    props: {},
    style: {},
    children: [
      { id: "a", type: "image", props: { assetId: "/a.png", alt: "A" }, style: {} },
      { id: "b", type: "image", props: { assetId: "/b.png", alt: "B" }, style: {} },
    ],
  };
  const result = renderPopup(doc, { document });
  assert.ok(result);
  const imgs = [...result.root.querySelectorAll("img")];
  assert.equal(imgs.length, 2);
  assert.equal(imgs[0].loading, "eager");
  assert.equal(imgs[1].loading, "lazy");
  result.destroy();
});

test("refuses a newer document version without throwing", () => {
  const document = page();
  const warnings: unknown[] = [];
  const original = console.warn;
  console.warn = (...args: unknown[]) => warnings.push(args.join(" "));
  try {
    const newer = emailDocument({ version: 2 });
    (newer as { version: number }).version = 99;
    const result = renderPopup(newer as PopupDocument, { document });
    assert.equal(result, null);
    assert.equal(document.body.querySelector("[role=dialog]"), null);
    assert.equal(warnings.length, 1);
  } finally {
    console.warn = original;
  }
});

test("close button calls onClose", () => {
  const document = page();
  let closed = 0;
  const result = renderPopup(emailDocument(), {
    document,
    onClose: () => {
      closed += 1;
    },
  });
  assert.ok(result);
  const close = result.root.querySelector("[data-ep-close]") as HTMLButtonElement;
  close.click();
  assert.equal(closed, 1);
});
