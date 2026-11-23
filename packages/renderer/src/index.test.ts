/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseHTML } from "linkedom";
import { DEFAULT_THEME_TOKENS, type PopupDocument } from "@email-popup/schema";
import { renderPopup } from "./index.ts";
import { styleBlockToCss } from "./css.ts";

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
  assert.match(html, /svg,path,text,tspan,circle/);
  assert.match(html, /:host \*:where/);
  assert.match(html, /#ep-root-var_1 \*:where/);
  assert.match(html, /--ep-color-text:#111111/);
  assert.match(html, /data-ep-type="placeholder"/);
  assert.match(result.root.getAttribute("style") ?? "", /--ep-color-text:#111111/);
  assert.equal(document.body.contains(result.root), true);
  const shell = result.root.querySelector("[data-ep-id='shell']") as HTMLElement | null;
  assert.ok(shell);
  assert.match(shell.getAttribute("style") ?? "", /background:var\(--ep-color-background\)/);
  assert.match(shell.getAttribute("style") ?? "", /padding:28px 24px/);
  const overlay = result.root.querySelector("[data-ep-overlay]") as HTMLElement | null;
  assert.ok(overlay);
  assert.match(overlay.getAttribute("style") ?? "", /overflow-y:auto/);
  assert.match(overlay.getAttribute("style") ?? "", /-webkit-overflow-scrolling:touch/);
  const stage = result.root.querySelector("[data-ep-stage]") as HTMLElement | null;
  assert.ok(stage);
  assert.match(stage.getAttribute("style") ?? "", /margin-top:auto/);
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
  const shell = result.root.querySelector("[data-ep-id='shell']");
  const slot = result.root.querySelector("[data-ep-type='placeholder']");
  assert.ok(shell);
  assert.ok(slot);
  assert.match(result.root.outerHTML, /First step/);
  result.setStep("s_two");
  assert.equal(result.root.querySelector("[data-ep-id='shell']"), shell);
  assert.equal(result.root.querySelector("[data-ep-type='placeholder']"), slot);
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
  assert.equal(imgs[0].getAttribute("loading"), "eager");
  assert.equal(imgs[1].getAttribute("loading"), "lazy");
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
    const again = renderPopup(newer as PopupDocument, { document });
    assert.equal(again, null);
    assert.equal(warnings.length, 2);
  } finally {
    console.warn = original;
  }
});

test("destroy restores body overflow and drops the keydown listener", () => {
  const document = page();
  document.body.style.overflow = "auto";
  const doc = emailDocument();
  doc.settings.layout = "fullscreen";
  doc.settings.closeButton.delayMs = 3000;
  const removed: string[] = [];
  const originalRemove = document.removeEventListener.bind(document);
  document.removeEventListener = ((type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions) => {
    removed.push(type);
    return originalRemove(type, listener, options);
  }) as typeof document.removeEventListener;
  const result = renderPopup(doc, { document });
  assert.ok(result);
  assert.equal(document.body.style.overflow, "hidden");
  result.destroy();
  assert.equal(document.body.style.overflow, "auto");
  assert.equal(removed.includes("keydown"), true);
});

test("customCss is sanitized before it is applied", () => {
  const blocked = styleBlockToCss(
    { customCss: "@import url(https://evil.example); color: red" },
    "desktop",
  );
  assert.equal(blocked.includes("@import"), false);
  assert.equal(blocked.includes("evil.example"), false);
  const fixed = styleBlockToCss({ customCss: "position: fixed; color: blue" }, "desktop");
  assert.equal(/position\s*:\s*fixed/i.test(fixed), false);
  const allowed = styleBlockToCss({ customCss: "letter-spacing: 2px" }, "desktop");
  assert.match(allowed, /letter-spacing: 2px/);
});

test("image backgrounds paint url, size, and position", () => {
  const css = styleBlockToCss(
    {
      background: {
        kind: "image",
        assetId: "https://images.unsplash.com/photo-1",
        fit: "cover",
        posX: 50,
        posY: 50,
      },
    },
    "desktop",
  );
  assert.match(css, /background-image:url\("https:\/\/images\.unsplash\.com\/photo-1"\)/);
  assert.match(css, /background-size:cover/);
  assert.match(css, /background-position:50% 50%/);
});

test("shell image backgrounds reach the painted node", () => {
  const document = page();
  const doc = emailDocument({
    settings: {
      ...emailDocument().settings,
      layout: "fullscreen",
    },
    shell: {
      id: "shell",
      type: "container",
      props: {},
      style: {
        background: {
          kind: "image",
          assetId: "https://images.unsplash.com/photo-hero",
          fit: "cover",
          posX: 50,
          posY: 50,
        },
      },
      children: [
        {
          id: "scrim",
          type: "container",
          props: {},
          style: { customCss: "background:rgba(20,18,16,0.55)" },
        },
        { id: "ph", type: "placeholder", props: {}, style: {} },
      ],
    },
  });
  const result = renderPopup(doc, { document });
  assert.ok(result);
  const shell = result.root.querySelector("[data-ep-id='shell']");
  assert.match(shell?.getAttribute("style") ?? "", /background-image:url\("https:\/\/images\.unsplash\.com\/photo-hero"\)/);
  const scrim = result.root.querySelector("[data-ep-id='scrim']");
  assert.match(scrim?.getAttribute("style") ?? "", /rgba\(20,18,16,0\.55\)/);
  result.destroy();
});

test("eager-loads the first image and lazy-loads the rest", () => {
  const document = page();
  const doc = emailDocument();
  doc.steps[0].content.children = [
    {
      id: "hero",
      type: "image",
      props: { assetId: "https://cdn.example/hero.png", alt: "Hero" },
      style: {},
    },
    {
      id: "badge",
      type: "image",
      props: { assetId: "https://cdn.example/badge.png", alt: "Badge" },
      style: {},
    },
  ];
  const result = renderPopup(doc, { document });
  assert.ok(result);
  const images = [...result.root.querySelectorAll("img")];
  assert.equal(images[0]?.getAttribute("loading"), "eager");
  assert.equal(images[1]?.getAttribute("loading"), "lazy");
  result.destroy();
});

test("No thanks closes the popup without submitting the form", () => {
  const document = page();
  const doc = emailDocument();
  const step = doc.steps[0];
  assert.ok(step);
  step.content = {
    id: "form",
    type: "form",
    props: { id: "form" },
    style: {},
    children: [
      {
        id: "email",
        type: "input_email",
        props: { placeholder: "Email address", required: true, errorEmpty: "Required", errorInvalid: "Invalid" },
        style: {},
      },
      {
        id: "thanks",
        type: "plain_button",
        props: { label: "No thanks" },
        style: {},
      },
    ],
  };
  let closed = 0;
  let submitted = 0;
  const result = renderPopup(doc, {
    document,
    onClose: () => {
      closed += 1;
    },
  });
  assert.ok(result);
  const form = result.root.querySelector("form");
  form?.addEventListener("submit", (event) => {
    event.preventDefault();
    submitted += 1;
  });
  const button = result.root.querySelector("[data-ep-type='plain_button']") as HTMLButtonElement;
  assert.equal(button.type, "button");
  button.click();
  assert.equal(closed, 1);
  assert.equal(submitted, 0);
  assert.equal(result.root.isConnected, false);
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

test("styleRef selects a named shared text style", () => {
  const document = page();
  const doc = emailDocument();
  const headline = doc.steps[0].content.children?.[0];
  assert.ok(headline);
  headline.styleRef = "body";
  const result = renderPopup(doc, { document });
  assert.ok(result);
  const el = result.root.querySelector("[data-ep-id='headline']") as HTMLElement;
  assert.match(el.getAttribute("style") || "", /font-size:15px/);
  result.destroy();
});

test("element style overrides win over the shared style", () => {
  const document = page();
  const doc = emailDocument();
  const go = doc.steps[0].content.children?.find((child) => child.id === "go");
  assert.ok(go);
  go.style = { background: { kind: "color", token: "text" } };
  const result = renderPopup(doc, { document });
  assert.ok(result);
  const el = result.root.querySelector("[data-ep-id='go']") as HTMLElement;
  const css = el.getAttribute("style") || "";
  const bgColor = css.lastIndexOf("background-color");
  const bg = css.lastIndexOf("background:");
  assert.equal(bgColor > bg, true);
  assert.match(css, /background-color:var\(--ep-color-text\)/);
  result.destroy();
});

test("choice_group stamps questionKey onto option inputs", () => {
  const document = page();
  const doc = emailDocument({
    steps: [
      {
        id: "s_quiz",
        type: "question",
        name: "Quiz",
        content: {
          id: "stack",
          type: "form",
          props: {},
          style: {},
          children: [
            {
              id: "q",
              type: "choice_group",
              props: { questionKey: "skin_type", questionText: "Skin type", multiSelect: false },
              style: {},
              children: [
                { id: "a", type: "choice", props: { label: "Dry", value: "dry" }, style: {} },
                { id: "b", type: "choice", props: { label: "Oily", value: "oily" }, style: {} },
              ],
            },
          ],
        },
      },
    ],
  });
  const result = renderPopup(doc, { document });
  assert.ok(result);
  const radios = result.root.querySelectorAll("[data-question-key='skin_type']");
  assert.equal(radios.length >= 2, true);
  const dry = result.root.querySelector("input[value='dry']") as HTMLInputElement;
  assert.equal(dry.getAttribute("data-question-key"), "skin_type");
  assert.equal(dry.type, "radio");
  assert.equal(dry.name, "ep-q-q");
  assert.match(dry.getAttribute("style") || "", /appearance:\s*none/);
  const row = dry.closest("[data-ep-type='choice']") as HTMLElement;
  assert.match(row.getAttribute("style") || "", /flex-direction:\s*row/);
  const group = result.root.querySelector("[data-ep-type='choice_group']") as HTMLElement;
  assert.match(group.getAttribute("style") || "", /border:\s*(?:0|none)/);
  assert.match(result.root.querySelector("style")?.textContent || "", /input\[type="radio"\]:checked/);
  result.destroy();
});

function countFocusCalls(document: Document): { focused: { n: number }; restore: () => void } {
  const focused = { n: 0 };
  const original = document.createElement.bind(document);
  document.createElement = ((tagName: string, options?: unknown) => {
    const el = original(tagName, options as never);
    Object.defineProperty(el, "focus", {
      configurable: true,
      value() {
        focused.n += 1;
      },
    });
    return el;
  }) as typeof document.createElement;
  return {
    focused,
    restore: () => {
      document.createElement = original;
    },
  };
}

test("storefront focuses the first trap target", () => {
  const document = page();
  const spy = countFocusCalls(document);
  try {
    const result = renderPopup(emailDocument(), { document });
    assert.ok(result);
    assert.ok(spy.focused.n > 0);
    result.destroy();
  } finally {
    spy.restore();
  }
});

test("manageFocus false skips dialog focus so host editors keep the caret", () => {
  const document = page();
  const spy = countFocusCalls(document);
  const opener = document.createElement("button");
  Object.defineProperty(opener, "focus", {
    configurable: true,
    value() {
      spy.focused.n += 1;
    },
  });
  document.body.appendChild(opener);
  Object.defineProperty(document, "activeElement", {
    configurable: true,
    get: () => opener,
  });
  try {
    const result = renderPopup(emailDocument(), { document, manageFocus: false });
    assert.ok(result);
    assert.equal(spy.focused.n, 0);
    result.destroy();
    assert.equal(spy.focused.n, 0);
  } finally {
    spy.restore();
  }
});

test("destroy restores focus to the opener", () => {
  const document = page();
  const opener = document.createElement("button");
  opener.id = "opener";
  document.body.appendChild(opener);
  let focused = 0;
  opener.focus = () => {
    focused += 1;
  };
  Object.defineProperty(document, "activeElement", {
    configurable: true,
    get: () => opener,
  });
  const result = renderPopup(emailDocument(), { document });
  assert.ok(result);
  const before = focused;
  result.destroy();
  assert.ok(focused > before);
});

test("inputs carry empty and invalid error copy for the storefront", () => {
  const document = page();
  const result = renderPopup(emailDocument(), { document });
  assert.ok(result);
  const input = result.root.querySelector("[data-ep-type='input_email']");
  assert.equal(input?.getAttribute("data-ep-error-empty"), "Required");
  assert.equal(input?.getAttribute("data-ep-error-invalid"), "Invalid");
  result.destroy();
});

test("isolation CSS shows focus rings and honors reduced motion", () => {
  const document = page();
  const result = renderPopup(emailDocument(), { document, reducedMotion: true });
  assert.ok(result);
  const css = result.root.querySelector("style")?.textContent || "";
  assert.match(css, /:focus-visible/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /animation: none !important/);
  assert.match(css, /svg,path,text,tspan,circle,g,line,rect,ellipse,polygon,polyline/);
  result.destroy();
});

test("game host carries gameId and JSON config for lazy mount", () => {
  const document = page();
  const doc = emailDocument({
    steps: [
      {
        id: "s_game",
        type: "game",
        name: "Wheel",
        content: {
          id: "g",
          type: "game",
          props: { gameId: "spin_wheel", config: { buttonLabel: "SPIN TO WIN" } },
          style: {},
        },
      },
    ],
  });
  const result = renderPopup(doc, { document });
  assert.ok(result);
  const host = result.root.querySelector("[data-ep-game='spin_wheel']");
  assert.ok(host);
  const json = host.querySelector("script[data-ep-game-config]")?.textContent;
  assert.equal(JSON.parse(json || "{}").buttonLabel, "SPIN TO WIN");
  result.destroy();
});

test("expressions replace prize when enabled and stay literal when off", () => {
  const document = page();
  const enabled = emailDocument();
  const heading = enabled.steps[0]?.content.children?.find((node) => node.id === "headline");
  assert.ok(heading);
  heading.props.content = "You won {{prize}}";
  heading.props.expressionsEnabled = true;
  const result = renderPopup(enabled, { document, expressionValues: { prize: "20% OFF" } });
  assert.ok(result);
  assert.match(result.root.textContent || "", /You won 20% OFF/);
  result.setExpressions({ prize: "Free shipping" });
  assert.match(result.root.textContent || "", /You won Free shipping/);
  result.destroy();
  const off = emailDocument();
  const offHeading = off.steps[0]?.content.children?.find((node) => node.id === "headline");
  assert.ok(offHeading);
  offHeading.props.content = "You won {{prize}}";
  offHeading.props.expressionsEnabled = false;
  const again = renderPopup(off, { document, expressionValues: { prize: "20% OFF" } });
  assert.ok(again);
  assert.match(again.root.textContent || "", /You won \{\{prize\}\}/);
  again.destroy();
});

test("button labels interpolate prize when expressions are on", () => {
  const document = page();
  const doc = emailDocument();
  const go = doc.steps[0]?.content.children?.find((node) => node.id === "go");
  assert.ok(go);
  go.props.label = "Get my {{prize}}";
  go.props.expressionsEnabled = true;
  const result = renderPopup(doc, { document, expressionValues: { prize: "20% OFF" } });
  assert.ok(result);
  const button = result.root.querySelector("[data-ep-type='submit_button']");
  assert.equal(button?.textContent, "Get my 20% OFF");
  result.destroy();
});

test("storefront fills {{prize}} after a spin even when the checkbox is off", () => {
  const document = page();
  const doc = emailDocument();
  const copy = doc.steps[0]?.content.children?.find((node) => node.id === "headline");
  const go = doc.steps[0]?.content.children?.find((node) => node.id === "go");
  assert.ok(copy);
  assert.ok(go);
  copy.props.content = "{{prize}} off your first order";
  copy.props.expressionsEnabled = false;
  go.props.label = "Get my {{prize}}";
  go.props.expressionsEnabled = false;
  const result = renderPopup(doc, { document, fillKnownExpressions: true });
  assert.ok(result);
  assert.match(result.root.textContent || "", /\{\{prize\}\} off your first order/);
  result.setExpressions({ prize: "VIP 10%" });
  assert.match(result.root.textContent || "", /VIP 10% off your first order/);
  const button = result.root.querySelector("[data-ep-type='submit_button']");
  assert.equal(button?.textContent, "Get my VIP 10%");
  result.destroy();
});

test("desktop-only photo widens the modal and stays hidden on mobile", () => {
  const plain = renderPopup(emailDocument(), { document: page(), viewport: "desktop" });
  assert.ok(plain);
  assert.match(plain.root.innerHTML, /--app-width: 360px/);
  plain.destroy();

  const doc = emailDocument();
  const step = doc.steps[0];
  assert.ok(step);
  const activity = step.content;
  step.content = {
    id: "split",
    type: "container",
    props: {},
    style: {
      layout: {
        direction: "row",
        alignMain: "start",
        alignCross: "stretch",
        wrap: false,
        overflow: "visible",
      },
    },
    children: [
      {
        id: "photo",
        type: "container",
        name: "Photo",
        props: {},
        visibility: { mobile: false, desktop: true },
        style: {},
      },
      activity,
    ],
  };

  const desktop = renderPopup(doc, { document: page(), viewport: "desktop" });
  assert.ok(desktop);
  assert.match(desktop.root.innerHTML, /--app-width: 720px/);
  const shown = desktop.root.querySelector("[data-ep-id='photo']") as HTMLElement | null;
  assert.ok(shown);
  assert.notEqual(shown.style.display, "none");
  desktop.destroy();

  const mobile = renderPopup(doc, { document: page(), viewport: "mobile" });
  assert.ok(mobile);
  assert.match(mobile.root.innerHTML, /--app-width: 360px/);
  const hidden = mobile.root.querySelector("[data-ep-id='photo']") as HTMLElement | null;
  assert.ok(hidden);
  assert.equal(hidden.style.display, "none");
  assert.match(mobile.root.textContent || "", /Join the list/);
  mobile.destroy();
});
