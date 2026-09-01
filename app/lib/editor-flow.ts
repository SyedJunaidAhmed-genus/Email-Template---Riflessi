/** Layout for the editor flow board (SPEC 9.3). Not a Figma pasteboard. */

export const FLOW_MOBILE = { width: 390, height: 844 } as const;
export const FLOW_DESKTOP = { width: 1280, height: 800 } as const;

export type FlowFrames = "both" | "mobile" | "desktop";
export type FlowViewport = "mobile" | "desktop";

export function flowViewports(frames: FlowFrames): FlowViewport[] {
  if (frames === "mobile") return ["mobile"];
  if (frames === "desktop") return ["desktop"];
  return ["mobile", "desktop"];
}

export function flowFrameSize(viewport: FlowViewport): { width: number; height: number } {
  return viewport === "mobile" ? FLOW_MOBILE : FLOW_DESKTOP;
}

/** One step is a column. Both devices stack mobile above desktop. */
export function flowColumnSize(
  viewports: FlowViewport[],
  gap: number,
): { width: number; height: number } {
  const sizes = viewports.map(flowFrameSize);
  if (!sizes.length) return { ...FLOW_MOBILE };
  return {
    width: Math.max(...sizes.map((size) => size.width)),
    height: sizes.reduce((sum, size) => sum + size.height, 0) + gap * Math.max(0, sizes.length - 1),
  };
}

export function flowBoardSize(input: {
  stepCount: number;
  viewports: FlowViewport[];
  gap: number;
  pad: number;
  labelHeight?: number;
}): { width: number; height: number } {
  const n = Math.max(1, input.stepCount);
  const col = flowColumnSize(input.viewports, input.gap);
  const label = input.labelHeight ?? 28;
  return {
    width: input.pad * 2 + n * col.width + (n - 1) * input.gap,
    height: input.pad * 2 + col.height + label,
  };
}

export function flowFitScale(input: {
  canvasWidth: number;
  canvasHeight: number;
  stepCount: number;
  viewports: FlowViewport[];
  gap: number;
  pad: number;
}): number {
  const board = flowBoardSize(input);
  const sx = input.canvasWidth / Math.max(1, board.width);
  const sy = input.canvasHeight / Math.max(1, board.height);
  return Math.max(0.2, Math.min(sx, sy, 1));
}

/** Grab-pan: pointer moves right, the board follows (scroll decreases). */
export function panScrollByGrab(
  scroll: { left: number; top: number },
  movementX: number,
  movementY: number,
): { left: number; top: number } {
  return {
    left: Math.max(0, scroll.left - movementX),
    top: Math.max(0, scroll.top - movementY),
  };
}

/** Wheel/trackpad: native mapping, including Shift+wheel as horizontal. */
export function panScrollByWheel(
  scroll: { left: number; top: number },
  deltaX: number,
  deltaY: number,
  shiftKey: boolean,
): { left: number; top: number } {
  const x = shiftKey && !deltaX ? deltaY : deltaX;
  const y = shiftKey && !deltaX ? 0 : deltaY;
  return {
    left: Math.max(0, scroll.left + x),
    top: Math.max(0, scroll.top + y),
  };
}

export function applyPanToElement(
  el: { scrollLeft: number; scrollTop: number },
  next: { left: number; top: number },
): void {
  el.scrollLeft = next.left;
  el.scrollTop = next.top;
}
