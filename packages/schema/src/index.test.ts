/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_THEME_TOKENS,
  canRenderDocumentVersion,
  sanitizeCustomCss,
  validateElementNode,
  validatePopupDocument,
  type PopupDocument,
} from "./index.ts";

function placeholderShell(): PopupDocument["shell"] {
  return {
    id: "shell",
    type: "container",
    props: {},
    style: {},
    children: [{ id: "ph", type: "placeholder", props: {}, style: {} }],
  };
}

function validDocument(
  overrides: Partial<PopupDocument> = {},
): PopupDocument {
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
          id: "email_copy",
          type: "text",
          props: { content: "Join the list", expressionsEnabled: false },
          style: {},
        },
      },
    ],
    settings: {
      layout: "modal",
      overlay: { color: "rgba(0,0,0,0.45)", blur: 0 },
      closeButton: {
        enabled: true,
        delayMs: 0,
        position: "top-right",
      },
      dismissOnOverlayClick: true,
      dismissOnEscape: true,
      floatingButton: {
        enabled: false,
        label: "Open",
        position: "bottom-right",
      },
      a11yLabel: "Email signup",
    },
    ...overrides,
  };
}

test("seed theme + minimal document is valid", () => {
  const result = validatePopupDocument(validDocument());
  assert.equal(result.ok, true);
});

test("rejects a shell with zero placeholders", () => {
  const result = validatePopupDocument(
    validDocument({
      shell: { id: "shell", type: "container", props: {}, style: {} },
    }),
  );
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.match(result.errors.join(" "), /exactly one placeholder/);
  }
});

test("rejects a shell with two placeholders", () => {
  const result = validatePopupDocument(
    validDocument({
      shell: {
        id: "shell",
        type: "container",
        props: {},
        style: {},
        children: [
          { id: "ph1", type: "placeholder", props: {}, style: {} },
          { id: "ph2", type: "placeholder", props: {}, style: {} },
        ],
      },
    }),
  );
  assert.equal(result.ok, false);
});

test("rejects image with empty alt", () => {
  const doc = validDocument();
  doc.steps[0].content = {
    id: "img",
    type: "image",
    props: { assetId: "a1", alt: "" },
    style: {},
  };
  const result = validatePopupDocument(doc);
  assert.equal(result.ok, false);
});

test("rejects closeButton.delayMs above 3000", () => {
  const doc = validDocument();
  doc.settings.closeButton.delayMs = 4000;
  const result = validatePopupDocument(doc);
  assert.equal(result.ok, false);
});

test("rejects inline layout without inlineSelector", () => {
  const doc = validDocument();
  doc.settings.layout = "inline";
  const result = validatePopupDocument(doc);
  assert.equal(result.ok, false);
});

test("rejects custom CSS @import", () => {
  const result = sanitizeCustomCss("@import url(https://evil.example); color: red");
  assert.equal(result.ok, false);
});

test("rejects custom CSS url() off the asset domain", () => {
  const result = sanitizeCustomCss("background: url(https://evil.example/x.png)");
  assert.equal(result.ok, false);
});

test("rejects unknown schema version", () => {
  const result = validatePopupDocument({ ...validDocument(), version: 99 });
  assert.equal(result.ok, false);
});

test("renderer version guard refuses newer documents", () => {
  assert.equal(canRenderDocumentVersion(3, 2), false);
  assert.equal(canRenderDocumentVersion(2, 2), true);
  assert.equal(canRenderDocumentVersion(1, 2), true);
});

test("defaults dismissOnEscape to true when omitted", () => {
  const raw = validDocument();
  const settings = { ...raw.settings } as Record<string, unknown>;
  delete settings.dismissOnEscape;
  const result = validatePopupDocument({ ...raw, settings });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.document.settings.dismissOnEscape, true);
  }
});

test("a phone step without an SMS consent_block is rejected", () => {
  const result = validatePopupDocument(
    validDocument({
      steps: [
        {
          id: "s_phone",
          type: "capture_phone",
          name: "Phone",
          content: {
            id: "stack",
            type: "container",
            props: {},
            style: {},
            children: [
              {
                id: "phone",
                type: "input_phone",
                props: {
                  placeholder: "Phone",
                  required: true,
                  defaultCountry: "US",
                  errorEmpty: "Required",
                  errorInvalid: "Invalid",
                },
                style: {},
              },
            ],
          },
        },
      ],
    }),
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.errors.join(" "), /consent_block/);
});

test("a phone step with an SMS consent_block is valid", () => {
  const result = validatePopupDocument(
    validDocument({
      steps: [
        {
          id: "s_phone",
          type: "capture_phone",
          name: "Phone",
          content: {
            id: "stack",
            type: "container",
            props: {},
            style: {},
            children: [
              {
                id: "phone",
                type: "input_phone",
                props: {
                  placeholder: "Phone",
                  required: true,
                  defaultCountry: "US",
                  errorEmpty: "Required",
                  errorInvalid: "Invalid",
                },
                style: {},
              },
              {
                id: "sms",
                type: "consent_block",
                props: { channel: "sms", requireExplicitCheckbox: true },
                style: {},
              },
            ],
          },
        },
      ],
    }),
  );
  assert.equal(result.ok, true);
});

test("validateElementNode accepts a flex container and rejects empty image alt", () => {
  const ok = validateElementNode({
    id: "root",
    type: "container",
    props: {},
    style: {
      layout: {
        direction: "column",
        alignMain: "start",
        alignCross: "stretch",
        wrap: false,
        overflow: "visible",
      },
    },
    children: [
      {
        id: "h",
        type: "heading1",
        props: { content: "Hello", expressionsEnabled: false },
        style: {},
      },
    ],
  });
  assert.equal(ok.ok, true);
  const bad = validateElementNode({
    id: "img",
    type: "image",
    props: { assetId: "a", alt: "" },
    style: {},
  });
  assert.equal(bad.ok, false);
});

test("floating button accepts left and right wall positions", () => {
  const base = validDocument();
  for (const position of ["left-wall", "right-wall"] as const) {
    const result = validatePopupDocument(
      validDocument({
        settings: {
          ...base.settings,
          floatingButton: { enabled: true, label: "Open", position },
        },
      }),
    );
    assert.equal(result.ok, true, position);
  }
});

test("generatedFromImage on a step still validates the document", () => {
  const result = validatePopupDocument(
    validDocument({
      steps: [
        {
          id: "s_custom",
          type: "custom",
          name: "From image",
          generatedFromImage: { hash: "abc", path: "shop/imports/abc.png" },
          content: {
            id: "root",
            type: "container",
            props: {},
            style: {},
          },
        },
      ],
    }),
  );
  assert.equal(result.ok, true);
});
