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

/** The device picker is two switches. Turning the last one off is a no-op. */
export function toggleFlowFrame(frames: FlowFrames, viewport: FlowViewport): FlowFrames {
  const on = new Set(flowViewports(frames));
  if (on.has(viewport)) {
    if (on.size === 1) return frames;
    on.delete(viewport);
  } else {
    on.add(viewport);
  }
  if (on.size === 2) return "both";
  return on.has("mobile") ? "mobile" : "desktop";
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

/** Board follows the pointer (Figma-style camera, not a clamped scrollbar). */
export function moveCamera(
  pan: { x: number; y: number },
  movementX: number,
  movementY: number,
): { x: number; y: number } {
  return { x: pan.x + movementX, y: pan.y + movementY };
}

/** Wheel/trackpad pans the camera in any direction. Shift+wheel is horizontal. */
export function wheelCamera(
  pan: { x: number; y: number },
  deltaX: number,
  deltaY: number,
  shiftKey: boolean,
): { x: number; y: number } {
  const x = shiftKey && !deltaX ? deltaY : deltaX;
  const y = shiftKey && !deltaX ? 0 : deltaY;
  return { x: pan.x - x, y: pan.y - y };
}

export function cameraTransform(pan: { x: number; y: number }): string {
  return `translate(${pan.x}px, ${pan.y}px)`;
}

/** Map a parent-pointer into an iframe whose CSS size may be scaled. */
export function iframeLocalPoint(
  clientX: number,
  clientY: number,
  iframeRect: { left: number; top: number; width: number; height: number },
  layoutWidth: number,
  layoutHeight: number,
): { x: number; y: number } {
  const sx = iframeRect.width / Math.max(1, layoutWidth);
  const sy = iframeRect.height / Math.max(1, layoutHeight);
  return {
    x: (clientX - iframeRect.left) / sx,
    y: (clientY - iframeRect.top) / sy,
  };
}

export function canvasPointerIntent(input: {
  button: number;
  spaceDown: boolean;
  iframeElementId: string | null;
  hostInteractive: boolean;
}): "pan" | "interact" {
  if (input.button === 1 || input.spaceDown) return "pan";
  if (input.button !== 0) return "interact";
  if (input.hostInteractive || input.iframeElementId) return "interact";
  return "pan";
}

export function hostIsInteractive(el: Element | null): boolean {
  if (!el || el === el.ownerDocument?.documentElement) return false;
  return Boolean(
    el.closest(
      "button, a, input, select, textarea, label, [contenteditable=true], .ep-ui-btn, .ep-editor__flow-label, .ep-editor__device header, .ep-editor__tabs",
    ),
  );
}
