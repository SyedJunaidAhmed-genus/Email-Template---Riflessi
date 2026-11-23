/**
 * Popup document → DOM (SPEC 2.3 / 0.7).
 * No framework. The storefront bundle and editor canvas must import this.
 */
import type { Action, ElementNode, PopupDocument, Step } from "@email-popup/schema";
import { isolationCss, styleBlockToCss, textStyleCss, themeCustomProperties, tokenVar } from "./css.ts";
import { interpolateExpressions } from "./expressions.ts";

export const POPUP_DOCUMENT_VERSION = 2;
export function canRenderDocumentVersion(version: number, rendererVersion = POPUP_DOCUMENT_VERSION): boolean {
  return version <= rendererVersion;
}

export type Viewport = "mobile" | "desktop";

export type RenderPopupOptions = {
  document?: Document;
  stepId?: string;
  viewport?: Viewport;
  reducedMotion?: boolean;
  /** SPEC 6.9: default off. Autofill is worse inside shadow roots. */
  useShadow?: boolean;
  onClose?: () => void;
  onAction?: (action: Action) => void;
  smsConsentText?: string;
  emailConsentText?: string;
  expressionValues?: Record<string, string>;
  /**
   * SPEC 6.8 default. When false, skip initial focus and opener restore.
   * Editor and setup preview iframes remount on every document edit; focusing
   * inside those iframes steals the caret from the properties panel.
   */
  manageFocus?: boolean;
  /**
   * Storefront: replace {{prize}} once a game has set a value, even if the
   * merchant typed the token without flipping the editor checkbox.
   */
  fillKnownExpressions?: boolean;
};

export type RenderedPopup = {
  root: HTMLElement;
  destroy: () => void;
  setStep: (stepId: string) => void;
  setExpressions: (values: Record<string, string>) => void;
};

export function renderPopup(
  doc: PopupDocument,
  options: RenderPopupOptions = {},
): RenderedPopup | null {
  if (!canRenderDocumentVersion(doc.version, POPUP_DOCUMENT_VERSION)) {
    console.warn(
      `[email-popup] document version ${doc.version} is newer than renderer ${POPUP_DOCUMENT_VERSION}; skipping render`,
    );
    return null;
  }

  const page = options.document ?? globalThis.document;
  const manageFocus = options.manageFocus !== false;
  if (!page?.body) {
    console.warn("[email-popup] no document.body; skipping render");
    return null;
  }
  const opener = page.activeElement as { focus?: () => void; isConnected?: boolean } | null;

  const viewport = options.viewport ?? "desktop";
  const reducedMotion =
    options.reducedMotion ??
    Boolean(page.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);

  const rootId = `ep-root-${cssEscapeId(doc.id)}`;
  const root = page.createElement("div");
  root.id = rootId;
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", doc.settings.a11yLabel);
  root.setAttribute("data-ep-layout", doc.settings.layout);
  const tokenCss = themeCustomProperties(doc.theme);
  root.style.cssText =
    `position:fixed;outline:none;display:block;inset:0px;width:100%;height:100%;z-index:2147483647;${tokenCss}`;

  const styleTag = page.createElement("style");
  styleTag.textContent = `${isolationCss(rootId, reducedMotion, popupAppWidth(doc, viewport))} :host, #${rootId} { ${tokenCss} }`;
  root.appendChild(styleTag);

  const overlay = page.createElement("div");
  overlay.setAttribute("data-ep-overlay", "true");
  overlay.style.cssText = overlayCss(doc);
  root.appendChild(overlay);

  const stage = page.createElement("div");
  stage.setAttribute("data-ep-stage", "true");
  stage.style.cssText = stageCss(doc.settings.layout);
  overlay.appendChild(stage);

  let currentStepId = options.stepId ?? doc.steps[0]?.id;
  let expressionValues: Record<string, string> = { ...(options.expressionValues || {}) };
  let bodyOverflow: string | null = null;
  let destroyed = false;
  let shellEl: HTMLElement | null = null;
  const cleanups: Array<() => void> = [];
  const handlers: NodeHandlers = {
    onAction: options.onAction,
    onClose: () => destroy(),
  };

  const mountStep = (initial: boolean) => {
    const step = doc.steps.find((item) => item.id === currentStepId) ?? doc.steps[0];
    if (!step) return;
    const ctx: RenderCtx = {
      eagerImagesRemaining: initial ? 1 : 0,
      smsConsentText: options.smsConsentText,
      emailConsentText: options.emailConsentText,
      expressionValues,
      fillKnownExpressions: options.fillKnownExpressions === true,
    };
    if (!shellEl) {
      shellEl = renderNode(page, doc, doc.shell, step, viewport, reducedMotion, handlers, ctx);
      applyShellChrome(shellEl, doc);
      if (doc.settings.closeButton.enabled) {
        shellEl.appendChild(
          closeButton(page, doc, () => destroy(), () => destroyed, (fn) => cleanups.push(fn)),
        );
      }
      stage.appendChild(shellEl);
      return;
    }
    const slot = shellEl.querySelector("[data-ep-type='placeholder']");
    if (!slot) return;
    slot.replaceChildren(
      renderNode(page, doc, step.content, step, viewport, reducedMotion, handlers, ctx),
    );
  };

  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Escape" && doc.settings.dismissOnEscape) {
      event.preventDefault();
      destroy();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = trapTargets(root);
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = page.activeElement;
    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  if (doc.settings.dismissOnOverlayClick) {
    const onOverlayClick = (event: Event) => {
      if (event.target === overlay) destroy();
    };
    overlay.addEventListener("click", onOverlayClick);
    cleanups.push(() => overlay.removeEventListener("click", onOverlayClick));
  }

  page.addEventListener("keydown", onKey);
  cleanups.push(() => page.removeEventListener("keydown", onKey));

  if (doc.settings.layout === "fullscreen") {
    bodyOverflow = page.body.style.overflow;
    page.body.style.overflow = "hidden";
  }

  let shadowHost: HTMLElement | null = null;
  const canShadow = typeof page.createElement("div").attachShadow === "function";
  const useShadow = options.useShadow === true && canShadow;
  if (useShadow) {
    shadowHost = page.createElement("div");
    shadowHost.setAttribute("data-ep-shadow-host", "1");
    page.body.appendChild(shadowHost);
    const shadow = shadowHost.attachShadow({ mode: "open" });
    shadow.appendChild(root);
  } else {
    page.body.appendChild(root);
  }
  mountStep(true);
  if (manageFocus) {
    const firstFocus = trapTargets(root)[0];
    firstFocus?.focus?.();
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    for (const fn of cleanups) fn();
    if (bodyOverflow != null) page.body.style.overflow = bodyOverflow;
    root.remove();
    shadowHost?.remove();
    if (manageFocus && opener && opener !== page.body && typeof opener.focus === "function") {
      try {
        opener.focus();
      } catch {
        /* ignore */
      }
    }
    options.onClose?.();
  }

  return {
    root,
    destroy,
    setStep(stepId: string) {
      currentStepId = stepId;
      mountStep(false);
    },
    setExpressions(values: Record<string, string>) {
      expressionValues = { ...expressionValues, ...values };
      mountStep(false);
    },
  };
}

type NodeHandlers = {
  onAction?: (action: Action) => void;
  onClose: () => void;
};

type RenderCtx = {
  eagerImagesRemaining: number;
  smsConsentText?: string;
  emailConsentText?: string;
  expressionValues: Record<string, string>;
  fillKnownExpressions: boolean;
};

function renderNode(
  page: Document,
  doc: PopupDocument,
  node: ElementNode,
  step: Step,
  viewport: Viewport,
  reducedMotion: boolean,
  handlers: NodeHandlers,
  ctx: RenderCtx,
): HTMLElement {
  if (node.type === "placeholder") {
    const slot = page.createElement("div");
    slot.setAttribute("data-ep-id", node.id);
    slot.setAttribute("data-ep-type", "placeholder");
    if (node.style && Object.keys(node.style).length > 0) {
      slot.style.cssText = styleBlockToCss(node.style, viewport);
    }
    slot.appendChild(
      renderNode(page, doc, step.content, step, viewport, reducedMotion, handlers, ctx),
    );
    return slot;
  }

  const hidden =
    (viewport === "mobile" && node.visibility?.mobile === false) ||
    (viewport === "desktop" && node.visibility?.desktop === false);

  const el = createElementForType(page, node);
  el.setAttribute("data-ep-id", node.id);
  el.setAttribute("data-ep-type", node.type);
  if (hidden) el.style.display = "none";
  else
    el.style.cssText = [sharedStyleCss(node, doc), styleBlockToCss(node.style, viewport)]
      .filter(Boolean)
      .join(";");

  applyTypeProps(el, node, doc, reducedMotion, ctx);
  bindActions(el, node, handlers);

  for (const child of node.children ?? []) {
    el.appendChild(renderNode(page, doc, child, step, viewport, reducedMotion, handlers, ctx));
  }
  if (node.type === "choice_group") {
    stampChoiceGroup(el, node, page);
  }
  if (node.type === "choice" || node.type === "choice_group") {
    applyChoiceChrome(el, node);
  }
  return el;
}

function createElementForType(page: Document, node: ElementNode): HTMLElement {
  switch (node.type) {
    case "heading1":
      return page.createElement("h1");
    case "heading2":
      return page.createElement("h2");
    case "text":
      return page.createElement("p");
    case "inline_text":
      return page.createElement("span");
    case "image":
      return page.createElement("img");
    case "form":
      return page.createElement("form");
    case "input_name":
    case "input_email":
    case "input_phone":
    case "input_birthday":
      return page.createElement("input");
    case "button":
    case "submit_button":
    case "plain_button":
      return page.createElement("button");
    case "choice_group":
      return page.createElement("fieldset");
    case "checkbox":
    case "consent_block":
    case "choice":
      return page.createElement("label");
    default:
      return page.createElement("div");
  }
}

function applyTypeProps(
  el: HTMLElement,
  node: ElementNode,
  doc: PopupDocument,
  reducedMotion: boolean,
  ctx: RenderCtx,
): void {
  const props = node.props;
  if (
    node.type === "heading1" ||
    node.type === "heading2" ||
    node.type === "text" ||
    node.type === "inline_text"
  ) {
    el.textContent = interpolateExpressions(
      String(props.content ?? ""),
      Boolean(props.expressionsEnabled),
      ctx.expressionValues,
      ctx.fillKnownExpressions,
    );
    return;
  }
  if (node.type === "image") {
    const img = el as HTMLImageElement;
    img.alt = String(props.alt ?? "");
    img.src = String(props.assetId ?? "");
    if (ctx.eagerImagesRemaining > 0) {
      img.loading = "eager";
      img.setAttribute("loading", "eager");
      ctx.eagerImagesRemaining -= 1;
    } else {
      img.loading = "lazy";
      img.setAttribute("loading", "lazy");
    }
    return;
  }
  if (node.type === "button" || node.type === "plain_button" || node.type === "submit_button") {
    const button = el as HTMLButtonElement;
    button.type = node.type === "submit_button" ? "submit" : "button";
    button.textContent = interpolateExpressions(
      String(props.label ?? ""),
      Boolean(props.expressionsEnabled),
      ctx.expressionValues,
      ctx.fillKnownExpressions,
    );
    return;
  }
  if (node.type === "input_email" || node.type === "input_phone" || node.type === "input_name") {
    const input = el as HTMLInputElement;
    input.placeholder = String(props.placeholder ?? "");
    input.required = Boolean(props.required);
    input.name =
      node.type === "input_email" ? "email" : node.type === "input_phone" ? "phone" : "name";
    input.type =
      node.type === "input_email" ? "email" : node.type === "input_phone" ? "tel" : "text";
    if (typeof props.errorEmpty === "string") input.setAttribute("data-ep-error-empty", props.errorEmpty);
    if (typeof props.errorInvalid === "string") input.setAttribute("data-ep-error-invalid", props.errorInvalid);
    return;
  }
  if (node.type === "input_birthday") {
    const input = el as HTMLInputElement;
    input.type = "text";
    input.placeholder = String(props.format ?? "MM/DD");
    input.required = Boolean(props.required);
    return;
  }
  if (node.type === "checkbox") {
    const box = el.ownerDocument.createElement("input");
    box.type = "checkbox";
    box.checked = Boolean(props.defaultChecked);
    box.required = Boolean(props.required);
    const propertyKey = String(props.propertyKey ?? "").trim();
    if (propertyKey) box.setAttribute("data-question-key", propertyKey);
    box.value = "true";
    const span = el.ownerDocument.createElement("span");
    span.textContent = String(props.label ?? "");
    el.append(box, span);
    return;
  }
  if (node.type === "consent_block") {
    const box = el.ownerDocument.createElement("input");
    box.type = "checkbox";
    box.checked = false;
    box.required = Boolean(props.requireExplicitCheckbox);
    box.setAttribute("data-ep-consent", String(props.channel ?? "sms"));
    const span = el.ownerDocument.createElement("span");
    span.textContent =
      props.channel === "email"
        ? ctx.emailConsentText || "I agree to receive email updates."
        : ctx.smsConsentText ||
          "I agree to receive marketing text messages. Consent is not a condition of purchase.";
    el.append(box, span);
    return;
  }
  if (node.type === "choice") {
    const input = el.ownerDocument.createElement("input");
    input.type = "radio";
    input.value = String(props.value ?? "");
    const span = el.ownerDocument.createElement("span");
    span.textContent = String(props.label ?? "");
    el.append(span, input);
    return;
  }
  if (node.type === "game") {
    el.setAttribute("data-ep-game", String(props.gameId ?? ""));
    el.replaceChildren();
    const payload = el.ownerDocument.createElement("script");
    payload.type = "application/json";
    payload.setAttribute("data-ep-game-config", "true");
    try {
      payload.textContent = JSON.stringify(props.config ?? {});
    } catch {
      payload.textContent = "{}";
    }
    el.append(payload);
    return;
  }
  if (node.type === "countdown") {
    el.textContent = String(props.expiredText ?? "");
    return;
  }
  if (node.type === "icon") {
    el.setAttribute("data-ep-icon", String(props.name ?? ""));
    return;
  }
  void reducedMotion;
}

function applyChoiceChrome(el: HTMLElement, node: ElementNode): void {
  if (node.type === "choice_group") {
    el.style.border = "0";
    el.style.margin = "0";
    el.style.padding = "0";
    el.style.minInlineSize = "0";
    el.style.width = "100%";
    el.style.maxWidth = "320px";
    el.style.minWidth = "min(100%, 240px)";
    el.style.alignSelf = "center";
    el.style.boxSizing = "border-box";
    el.style.display = "flex";
    el.style.flexDirection = "column";
    el.style.gap = "8px";
    el.style.font = "inherit";
    el.style.color = "inherit";
    const legend = el.querySelector("legend");
    if (legend && "style" in legend) {
      const heading = legend as HTMLElement;
      heading.style.float = "none";
      heading.style.width = "100%";
      heading.style.padding = "0";
      heading.style.margin = "0 0 4px";
      heading.style.font = "inherit";
      heading.style.fontWeight = "600";
      heading.style.color = "inherit";
      heading.style.textAlign = "center";
    }
    return;
  }
  el.style.display = "flex";
  el.style.flexDirection = "row";
  el.style.alignItems = "center";
  el.style.justifyContent = "space-between";
  el.style.gap = "12px";
  el.style.width = "100%";
  el.style.boxSizing = "border-box";
  el.style.minHeight = "44px";
  el.style.margin = "0";
  el.style.padding = "10px 12px";
  el.style.border = "1px solid color-mix(in srgb, currentColor 32%, transparent)";
  el.style.borderRadius = "var(--ep-radius-base, 8px)";
  el.style.cursor = "pointer";
  el.style.font = "inherit";
  el.style.color = "inherit";
  const input = el.querySelector("input");
  if (!input || !("style" in input)) return;
  const control = input as HTMLInputElement;
  control.style.setProperty("appearance", "none");
  control.style.setProperty("-webkit-appearance", "none");
  control.style.width = "18px";
  control.style.height = "18px";
  control.style.margin = "0";
  control.style.flex = "none";
  control.style.padding = "0";
  control.style.border = "1.5px solid currentColor";
  control.style.background = "transparent";
  control.style.display = "grid";
  control.style.placeItems = "center";
  control.style.borderRadius = control.type === "checkbox" ? "4px" : "999px";
  control.style.cursor = "pointer";
}

function stampChoiceGroup(el: HTMLElement, node: ElementNode, page: Document): void {
  const questionKey = String(node.props.questionKey ?? "").trim();
  const questionText = String(node.props.questionText ?? "");
  const multiSelect = Boolean(node.props.multiSelect);
  if (questionKey) el.setAttribute("data-question-key", questionKey);
  if (questionText && !el.querySelector("legend")) {
    const legend = page.createElement("legend");
    legend.textContent = questionText;
    el.prepend(legend);
  }
  const name = `ep-q-${node.id}`;
  el.querySelectorAll("input").forEach((input) => {
    input.name = name;
    input.type = multiSelect ? "checkbox" : "radio";
    if (questionKey) input.setAttribute("data-question-key", questionKey);
  });
}

function sharedStyleCss(node: ElementNode, doc: PopupDocument): string {
  if (
    node.type === "heading1" ||
    node.type === "heading2" ||
    node.type === "text" ||
    node.type === "inline_text"
  ) {
    const styleName =
      node.styleRef || (node.type === "heading1" ? "heading1" : node.type === "heading2" ? "heading2" : "body");
    return textStyleCss(doc.theme, styleName);
  }
  if (node.type === "button" || node.type === "plain_button" || node.type === "submit_button") {
    const styleName = node.styleRef || (node.type === "plain_button" ? "plain" : "primary");
    const btn = doc.theme.buttonStyles[styleName];
    if (!btn) return "cursor:pointer";
    return [
      textStyleCss(doc.theme, btn.textStyle),
      `background:${tokenVar(btn.backgroundToken)}`,
      `color:${tokenVar(btn.foregroundToken)}`,
      `border:${btn.borderWidth}px solid ${btn.borderToken ? tokenVar(btn.borderToken) : "transparent"}`,
      `border-radius:${btn.radius}px`,
      `padding:${btn.paddingY}px ${btn.paddingX}px`,
      "cursor:pointer",
    ].join(";");
  }
  if (
    node.type === "input_email" ||
    node.type === "input_phone" ||
    node.type === "input_name" ||
    node.type === "input_birthday"
  ) {
    const spec = doc.theme.inputStyles[node.styleRef || "input"];
    if (!spec) return "";
    return [
      textStyleCss(doc.theme, spec.textStyle),
      `background:${tokenVar(spec.backgroundToken)}`,
      `border:${spec.borderWidth}px solid ${tokenVar(spec.borderToken)}`,
      `border-radius:${spec.radius}px`,
      `padding:${spec.paddingY}px ${spec.paddingX}px`,
    ].join(";");
  }
  if ((node.type === "container" || node.type === "form") && node.styleRef) {
    const card = doc.theme.cardStyles[node.styleRef];
    if (!card) return "";
    return [
      `background:${tokenVar(card.backgroundToken)}`,
      `border:${card.borderWidth}px solid ${card.borderToken ? tokenVar(card.borderToken) : "transparent"}`,
      `border-radius:${card.radius}px`,
      card.shadow ? `box-shadow:${card.shadow}` : "",
    ]
      .filter(Boolean)
      .join(";");
  }
  return "";
}

function bindActions(el: HTMLElement, node: ElementNode, handlers: NodeHandlers): void {
  const actions = node.actions ?? [];
  const implicitClose = node.type === "plain_button" && actions.length === 0;
  if (!actions.length && !implicitClose) return;
  el.addEventListener("click", (event) => {
    event.preventDefault();
    if (implicitClose) {
      handlers.onClose();
      return;
    }
    for (const action of actions) {
      if (action.kind === "close") {
        handlers.onClose();
        return;
      }
      handlers.onAction?.(action);
      if (action.kind === "goto_step") return;
    }
  });
}

function closeButton(
  page: Document,
  doc: PopupDocument,
  onClose: () => void,
  isDestroyed: () => boolean,
  registerCleanup: (fn: () => void) => void,
): HTMLElement {
  const button = page.createElement("button");
  button.type = "button";
  button.setAttribute("aria-label", "Close");
  button.textContent = "×";
  button.setAttribute("data-ep-close", "true");
  const pos = doc.settings.closeButton.position;
  const delay = Math.min(Math.max(doc.settings.closeButton.delayMs, 0), 3000);
  button.style.cssText =
    "position:absolute;top:8px;z-index:2;border:0;background:transparent;font-size:22px;line-height:1;cursor:pointer;color:inherit;" +
    (pos === "outside-top-right" ? "right:-12px;top:-12px;" : pos === "top-left" ? "left:8px;" : "right:8px;");
  const view = page.defaultView;
  if (delay > 0 && view) {
    button.disabled = true;
    const timeoutId = view.setTimeout(() => {
      if (!isDestroyed()) button.disabled = false;
    }, delay);
    registerCleanup(() => view.clearTimeout(timeoutId));
  }
  button.addEventListener("click", (event) => {
    event.preventDefault();
    if (!button.disabled) onClose();
  });
  return button;
}

function overlayCss(doc: PopupDocument): string {
  const overlay = doc.settings.overlay;
  const blur = overlay.blur > 0 ? `backdrop-filter:blur(${overlay.blur}px);` : "";
  return [
    "position:absolute",
    "inset:0",
    "display:flex",
    "flex-direction:column",
    "align-items:center",
    "overflow-x:hidden",
    "overflow-y:auto",
    "-webkit-overflow-scrolling:touch",
    "overscroll-behavior:contain",
    "touch-action:pan-y",
    "padding:16px 0",
    "box-sizing:border-box",
    `background:${overlay.color}`,
    blur,
  ]
    .filter(Boolean)
    .join(";");
}

function applyShellChrome(el: HTMLElement, doc: PopupDocument): void {
  const card = doc.theme.cardStyles.cardFace;
  const radius = card?.radius ?? doc.theme.radius.base;
  const background = card?.backgroundToken ? tokenVar(card.backgroundToken) : tokenVar("background");
  const border =
    card && card.borderWidth > 0
      ? `border:${card.borderWidth}px solid ${card.borderToken ? tokenVar(card.borderToken) : "transparent"};`
      : "";
  const shadow = card?.shadow ? `box-shadow:${card.shadow};` : "";
  el.style.cssText = [
    el.style.cssText,
    `position:relative`,
    `background:${background}`,
    `border-radius:${radius}px`,
    border,
    shadow,
    "padding:28px 24px",
    "width:100%",
    "box-sizing:border-box",
    `color:${tokenVar("text")}`,
    "font-family:var(--ep-font-body, system-ui, sans-serif)",
  ]
    .filter(Boolean)
    .join(";");
}

function popupAppWidth(doc: PopupDocument, viewport: Viewport): string {
  if (viewport === "desktop" && doc.settings.layout === "modal" && hasDesktopOnlyPhoto(doc)) {
    return "720px";
  }
  return "360px";
}

function hasDesktopOnlyPhoto(doc: PopupDocument): boolean {
  const visit = (node: ElementNode): boolean => {
    if (node.type === "image" && node.visibility?.mobile === false && node.visibility.desktop !== false) {
      return true;
    }
    if (node.name === "Photo" && node.visibility?.mobile === false && node.visibility.desktop !== false) {
      return true;
    }
    return (node.children ?? []).some(visit);
  };
  return visit(doc.shell) || doc.steps.some((step) => visit(step.content));
}

function stageCss(layout: PopupDocument["settings"]["layout"]): string {
  if (layout === "banner_top") return "position:absolute;top:0;left:0;right:0;width:100%;";
  if (layout === "banner_bottom") return "position:absolute;bottom:0;left:0;right:0;width:100%;";
  if (layout === "slide_in") return "position:absolute;right:0;top:0;bottom:0;width:min(360px,100%);overflow-y:auto;-webkit-overflow-scrolling:touch;";
  if (layout === "fullscreen") {
    return "position:absolute;inset:0;width:100%;height:100%;overflow-y:auto;-webkit-overflow-scrolling:touch;";
  }
  return "position:relative;width:min(var(--app-width), calc(100% - 32px));max-width:100%;margin-top:auto;margin-bottom:auto;flex:none;";
}

function trapTargets(root: HTMLElement): HTMLElement[] {
  const nodes = root.querySelectorAll(
    "button:not([disabled]),[href],input:not([disabled]),select,textarea,[tabindex]:not([tabindex='-1'])",
  );
  return Array.from(nodes) as HTMLElement[];
}

function cssEscapeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, "-");
}
