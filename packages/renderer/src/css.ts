import type { Len, BoxLen, StyleBlock, ThemeTokens } from "@email-popup/schema";

const FORBIDDEN_CSS = [
  /@import/i,
  /expression\s*\(/i,
  /behavior\s*:/i,
  /-moz-binding/i,
  /position\s*:\s*fixed/i,
];

function sanitizeCustomCss(block: string): { ok: true } | { ok: false; error: string } {
  const text = block.trim();
  if (!text) return { ok: true };
  if (/[{}]/.test(text)) {
    return { ok: false, error: "Custom CSS must be a declaration block with no selectors or braces." };
  }
  for (const pattern of FORBIDDEN_CSS) {
    if (pattern.test(text)) {
      return { ok: false, error: "Custom CSS contains a forbidden construct." };
    }
  }
  if (/url\s*\(/i.test(text)) {
    return { ok: false, error: "Custom CSS url() must point at the asset domain." };
  }
  return { ok: true };
}

const ALIGN_MAIN: Record<string, string> = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
  "space-between": "space-between",
  "space-around": "space-around",
};

const ALIGN_CROSS: Record<string, string> = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
  stretch: "stretch",
};

export function lenCss(len?: Len): string | undefined {
  if (!len) return undefined;
  if (len.unit === "auto") return "auto";
  return `${len.value}${len.unit}`;
}

function boxCss(box: BoxLen | undefined, prop: string, out: string[]): void {
  if (!box) return;
  const top = lenCss(box.top);
  const right = lenCss(box.right);
  const bottom = lenCss(box.bottom);
  const left = lenCss(box.left);
  if (top) out.push(`${prop}-top:${top}`);
  if (right) out.push(`${prop}-right:${right}`);
  if (bottom) out.push(`${prop}-bottom:${bottom}`);
  if (left) out.push(`${prop}-left:${left}`);
}

export function tokenVar(token: string): string {
  return `var(--ep-color-${token})`;
}

function cssImageUrl(assetId: string): string | null {
  const href = assetId.trim();
  if (!/^(https?:\/\/|data:image\/)/i.test(href)) return null;
  if (/[)\s]/.test(href) && !href.startsWith("data:")) return null;
  return `url("${href.replace(/\\/g, "").replace(/"/g, "")}")`;
}

export function themeCustomProperties(theme: ThemeTokens): string {
  const lines: string[] = [];
  for (const [name, value] of Object.entries(theme.colors)) {
    lines.push(`--ep-color-${name}:${value}`);
  }
  lines.push(`--ep-font-display:${cssFontStack(theme.fonts.display.family)}`);
  lines.push(`--ep-font-body:${cssFontStack(theme.fonts.body.family)}`);
  lines.push(`--ep-radius-base:${theme.radius.base}px`);
  return lines.join(";");
}

function cssFontStack(family: string): string {
  return `"${family}", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
}

export function isolationCss(rootId: string, reducedMotion = false, appWidth = "360px"): string {
  // SVG graphics must keep presentation attributes (font-size in user units).
  // Reverting <text> inherits ~16px and paints wheel labels as 16 viewBox units.
  const revert =
    "*:where(:not(html,body,svg,path,text,tspan,circle,g,line,rect,ellipse,polygon,polyline)) { all: revert }";
  const focus =
    `:host :focus-visible, #${rootId} :focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }`;
  const motionQuery =
    `@media (prefers-reduced-motion: reduce) { :host *, #${rootId} * { animation: none !important; transition: none !important; } }`;
  const motionForce = reducedMotion
    ? `:host *, #${rootId} * { animation: none !important; transition: none !important; }`
    : "";
  const width = /^\d+px$/.test(appWidth) ? appWidth : "360px";
  const choice = choiceControlCss(rootId);
  return (
    `:host, #${rootId} { all: initial; -webkit-font-smoothing: antialiased; ` +
    `--app-width: ${width}; --body-font: var(--ep-font-body); --display-font: var(--ep-font-display); --border-radius-lg: var(--ep-radius-base); }` +
    `:host ${revert}` +
    `#${rootId} ${revert}` +
    choice +
    focus +
    motionQuery +
    motionForce
  );
}

function choiceControlCss(rootId: string): string {
  const root = `#${rootId}`;
  return (
    `${root} [data-ep-type="choice"] > input[type="radio"] { border-radius: 999px; }` +
    `${root} [data-ep-type="choice"] > input[type="checkbox"] { border-radius: 4px; }` +
    `${root} [data-ep-type="choice"] > input[type="radio"]:checked {` +
    `border-color: var(--ep-color-accent);` +
    `background: radial-gradient(circle, var(--ep-color-accent) 0 5px, transparent 6px);` +
    `}` +
    `${root} [data-ep-type="choice"] > input[type="checkbox"]:checked {` +
    `border-color: var(--ep-color-accent);` +
    `background-color: var(--ep-color-accent);` +
    `box-shadow: inset 0 0 0 3px var(--ep-color-background);` +
    `}` +
    `${root} [data-ep-type="choice"]:has(> input:checked) { border-color: var(--ep-color-accent); }`
  );
}

export function styleBlockToCss(
  style: StyleBlock,
  viewport: "mobile" | "desktop",
): string {
  const patch = viewport === "mobile" ? style.responsive?.mobile : undefined;
  const layout = patch?.layout ?? style.layout;
  const size = { ...style.size, ...patch?.size };
  const position = patch?.position ?? style.position;
  const inset = patch?.inset ?? style.inset;
  const padding = patch?.padding ?? style.padding;
  const margin = patch?.margin ?? style.margin;
  const border = patch?.border ?? style.border;
  const radius = patch?.radius ?? style.radius;
  const background = patch?.background ?? style.background;
  const opacity = patch?.opacity ?? style.opacity;
  const rotation = patch?.rotation ?? style.rotation;
  const shadow = patch?.shadow ?? style.shadow;
  const customCss = patch?.customCss ?? style.customCss;

  const out: string[] = [];
  out.push("display:flex");
  out.push(`flex-direction:${layout?.direction ?? "column"}`);
  out.push(`justify-content:${ALIGN_MAIN[layout?.alignMain ?? "start"]}`);
  out.push(`align-items:${ALIGN_CROSS[layout?.alignCross ?? "stretch"]}`);
  out.push(`flex-wrap:${layout?.wrap ? "wrap" : "nowrap"}`);
  out.push(`overflow:${layout?.overflow ?? "visible"}`);
  const gap = lenCss(layout?.gap);
  if (gap) out.push(`gap:${gap}`);

  if (position === "absolute") out.push("position:absolute");
  else if (position === "relative") out.push("position:relative");

  if (inset) {
    const t = lenCss(inset.top);
    const r = lenCss(inset.right);
    const b = lenCss(inset.bottom);
    const l = lenCss(inset.left);
    if (t) out.push(`top:${t}`);
    if (r) out.push(`right:${r}`);
    if (b) out.push(`bottom:${b}`);
    if (l) out.push(`left:${l}`);
  }

  if (size) {
    const w = lenCss(size.width);
    const h = lenCss(size.height);
    const minW = lenCss(size.minWidth);
    const maxW = lenCss(size.maxWidth);
    const minH = lenCss(size.minHeight);
    const maxH = lenCss(size.maxHeight);
    if (w) out.push(`width:${w}`);
    if (h) out.push(`height:${h}`);
    if (minW) out.push(`min-width:${minW}`);
    if (maxW) out.push(`max-width:${maxW}`);
    if (minH) out.push(`min-height:${minH}`);
    if (maxH) out.push(`max-height:${maxH}`);
    if (size.grow) out.push("flex-grow:1");
    if (size.shrink === false) out.push("flex-shrink:0");
  }

  boxCss(padding, "padding", out);
  boxCss(margin, "margin", out);

  if (border) {
    out.push(`border:${border.width}px ${border.style} ${tokenVar(border.token)}`);
  }
  if (radius) {
    out.push(
      `border-radius:${radius.tl}px ${radius.tr}px ${radius.br}px ${radius.bl}px`,
    );
  }
  if (background) {
    if (background.kind === "color") {
      out.push(`background-color:${tokenVar(background.token)}`);
      if (background.opacity != null) out.push(`opacity:${background.opacity}`);
    } else if (background.kind === "gradient") {
      const stops = background.stops
        .map((stop) => `${tokenVar(stop.token)} ${stop.at}%`)
        .join(",");
      out.push(`background-image:linear-gradient(${background.angle}deg, ${stops})`);
    } else if (background.kind === "image") {
      const url = cssImageUrl(background.assetId);
      if (url) {
        out.push(`background-image:${url}`);
        out.push(`background-size:${background.fit}`);
        out.push(`background-position:${background.posX}% ${background.posY}%`);
        out.push("background-repeat:no-repeat");
      }
    } else if (background.kind === "none") {
      out.push("background:none");
    }
  }
  if (opacity != null && background?.kind !== "color") {
    out.push(`opacity:${opacity}`);
  }
  if (rotation) out.push(`transform:rotate(${rotation}deg)`);
  if (shadow) out.push(`box-shadow:${shadow}`);

  if (customCss) {
    const clean = sanitizeCustomCss(customCss);
    if (clean.ok) out.push(customCss.replace(/;+\s*$/, ""));
  }

  return out.filter(Boolean).join(";");
}

export function textStyleCss(theme: ThemeTokens, styleName: string): string {
  const spec = theme.textStyles[styleName];
  if (!spec) return "";
  const font = spec.fontRef === "display" ? "var(--ep-font-display)" : "var(--ep-font-body)";
  const parts = [
    `font-family:${font}`,
    `font-size:${spec.size}px`,
    `font-weight:${spec.weight}`,
    `line-height:${spec.lineHeight}`,
    `color:${tokenVar(spec.colorToken)}`,
  ];
  if (spec.letterSpacing != null) parts.push(`letter-spacing:${spec.letterSpacing}px`);
  if (spec.transform && spec.transform !== "none") parts.push(`text-transform:${spec.transform}`);
  return parts.join(";");
}
