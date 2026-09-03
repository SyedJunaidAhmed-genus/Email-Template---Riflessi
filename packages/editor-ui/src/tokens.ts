/** Section 10.3 colour tokens. Contrast is verified in contrast.test.ts. */

export const LIGHT = {
  canvas: "#EFEEEC",
  paper: "#FBF9F4",
  panel: "#F4F1E9",
  white: "#FFFFFF",
  ink: "#17150F",
  ink2: "#3A362C",
  muted: "#6B6559",
  hairline: "#DFDACE",
  accent: "#C43A22",
  accentInk: "#FFFFFF",
  select: "#2B6FF0",
  ok: "#1F7A4D",
  warn: "#8A5F00",
  danger: "#B3261E",
} as const;

export const DARK = {
  canvas: "#141311",
  paper: "#1E1D1A",
  panel: "#26241F",
  white: "#2C2A25",
  ink: "#EDEAE2",
  ink2: "#C4BEB2",
  muted: "#9A948A",
  hairline: "#33312C",
  accent: "#F0755A",
  accentInk: "#17150F",
  select: "#5AA9F0",
  ok: "#4FB07C",
  warn: "#E0B44A",
  danger: "#F0776B",
} as const;

export type EditorThemeName = "light" | "dark";

export const THEMES = { light: LIGHT, dark: DARK } as const;
