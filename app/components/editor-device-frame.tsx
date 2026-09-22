import { useEffect, useRef, useState } from "react";
import { renderPopup } from "@email-popup/renderer";
import type { PopupDocument } from "@email-popup/schema";
import { IconButton } from "@email-popup/editor-ui";
import { DeviceMobile, Monitor, Play } from "@phosphor-icons/react";
import { mountPreviewGames } from "../lib/preview-games";
import { previewExpressionValues } from "../lib/game-reward";
import {
  elementLabel,
  findInDocument,
  findParentInDocument,
  insertionIndexAlongAxis,
  isTextElement,
} from "../lib/editor-tree";

export function DeviceFrame(props: {
  label: string;
  title?: string;
  width: number;
  height: number;
  document: PopupDocument;
  stepId: string;
  current?: boolean;
  selectedId: string | null;
  hoveredId: string | null;
  zoom: number;
  panMode?: boolean;
  onCanvasWheel?: (deltaX: number, deltaY: number, shiftKey: boolean) => void;
  onCanvasPan?: (movementX: number, movementY: number) => void;
  onCanvasPanBegin?: () => void;
  onActivate?: () => void;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  onEditText: (id: string, content: string) => void;
  onMove: (id: string, index: number) => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [loaded, setLoaded] = useState(0);
  const [localPlay, setLocalPlay] = useState(0);
  const chrome = useRef({
    selectedId: props.selectedId,
    hoveredId: props.hoveredId,
    document: props.document,
    onSelect: props.onSelect,
    onHover: props.onHover,
    onEditText: props.onEditText,
    onMove: props.onMove,
    onActivate: props.onActivate,
    panMode: props.panMode,
    onCanvasWheel: props.onCanvasWheel,
    onCanvasPan: props.onCanvasPan,
    onCanvasPanBegin: props.onCanvasPanBegin,
  });
  chrome.current = {
    selectedId: props.selectedId,
    hoveredId: props.hoveredId,
    document: props.document,
    onSelect: props.onSelect,
    onHover: props.onHover,
    onEditText: props.onEditText,
    onMove: props.onMove,
    onActivate: props.onActivate,
    panMode: props.panMode,
    onCanvasWheel: props.onCanvasWheel,
    onCanvasPan: props.onCanvasPan,
    onCanvasPanBegin: props.onCanvasPanBegin,
  };

  useEffect(() => {
    const iframe = frame.current;
    const page = iframe?.contentDocument;
    if (!page?.body) return;
    const rendered = renderPopup(props.document, {
      document: page,
      stepId: props.stepId,
      viewport: props.label === "Mobile" ? "mobile" : "desktop",
      expressionValues: previewExpressionValues(props.document),
      manageFocus: false,
      onClose: () => {},
    });
    const unmountGames = rendered
      ? mountPreviewGames(rendered.root, props.document, {
          isMobile: props.label === "Mobile",
          prefersReducedMotion: false,
        })
      : () => {};
    let overlay = page.getElementById("ep-chrome");
    if (!overlay) {
      overlay = page.createElement("div");
      overlay.id = "ep-chrome";
      page.body.appendChild(overlay);
    }
    const drag = { id: "", startX: 0, startY: 0, active: false, editing: false, pan: false };

    const paint = () => {
      const live = chrome.current;
      const hoveredEl = live.hoveredId
        ? (page.querySelector(`[data-ep-id="${cssAttr(live.hoveredId)}"]`) as HTMLElement | null)
        : null;
      const selectedEl = live.selectedId
        ? (page.querySelector(`[data-ep-id="${cssAttr(live.selectedId)}"]`) as HTMLElement | null)
        : null;
      const hoveredNode = live.hoveredId ? findInDocument(live.document, live.hoveredId) : null;
      overlay!.innerHTML = "";
      overlay!.style.cssText =
        "position:fixed;inset:0;pointer-events:none;z-index:2147483646;";
      if (hoveredEl && live.hoveredId !== live.selectedId && hoveredNode) {
        overlay!.appendChild(boxEl(page, hoveredEl.getBoundingClientRect(), "hover"));
        overlay!.appendChild(tagEl(page, hoveredEl.getBoundingClientRect(), elementLabel(hoveredNode)));
      }
      if (selectedEl) {
        const rect = selectedEl.getBoundingClientRect();
        overlay!.appendChild(boxEl(page, rect, "select"));
        for (const handle of handleRects(rect)) {
          overlay!.appendChild(handleEl(page, handle));
        }
      }
    };

    const targetId = (event: Event) => {
      const hit = (event.target as HTMLElement | null)?.closest?.("[data-ep-id]") as HTMLElement | null;
      return hit?.dataset.epId || null;
    };

    const onClick = (event: MouseEvent) => {
      if (drag.pan) return;
      chrome.current.onActivate?.();
      if (drag.active) return;
      const id = targetId(event);
      if (id) chrome.current.onSelect(id);
    };
    const onMove = (event: MouseEvent) => {
      if (drag.editing) return;
      if (drag.pan) {
        chrome.current.onCanvasPan?.(event.movementX, event.movementY);
        return;
      }
      if (drag.id && !drag.active) {
        if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 5) {
          drag.active = true;
        }
      }
      if (drag.active && drag.id) {
        paintInsertion(page, overlay!, chrome.current.document, drag.id, event.clientX, event.clientY);
        return;
      }
      chrome.current.onHover(targetId(event));
      paint();
    };
    const onDown = (event: MouseEvent) => {
      if (drag.editing) return;
      const pan =
        event.button === 1 ||
        Boolean(chrome.current.panMode) ||
        (event.button === 0 && !targetId(event));
      if (pan) {
        event.preventDefault();
        drag.pan = true;
        drag.id = "";
        chrome.current.onCanvasPanBegin?.();
        return;
      }
      const id = targetId(event);
      if (!id) return;
      chrome.current.onSelect(id);
      drag.id = id;
      drag.startX = event.clientX;
      drag.startY = event.clientY;
      drag.active = false;
    };
    const onUp = (event: MouseEvent) => {
      if (drag.pan) {
        drag.pan = false;
        return;
      }
      if (drag.active && drag.id) {
        const loc = findParentInDocument(chrome.current.document, drag.id);
        if (loc?.parent.children) {
          const parentEl = page.querySelector(`[data-ep-id="${cssAttr(loc.parent.id)}"]`) as HTMLElement | null;
          const axis = mainAxis(parentEl);
          const items = loc.parent.children
            .filter((child) => child.id !== drag.id)
            .map((child) => {
              const el = page.querySelector(`[data-ep-id="${cssAttr(child.id)}"]`) as HTMLElement | null;
              const rect = el?.getBoundingClientRect();
              return {
                id: child.id,
                start: axis === "x" ? rect?.left || 0 : rect?.top || 0,
                size: axis === "x" ? rect?.width || 0 : rect?.height || 0,
              };
            });
          const pointer = axis === "x" ? event.clientX : event.clientY;
          chrome.current.onMove(drag.id, insertionIndexAlongAxis(items, pointer));
        }
      }
      drag.id = "";
      drag.active = false;
      paint();
    };
    const onDbl = (event: MouseEvent) => {
      const target = (event.target as HTMLElement | null)?.closest?.("[data-ep-id]") as HTMLElement | null;
      if (!target?.dataset.epId) return;
      const node = findInDocument(chrome.current.document, target.dataset.epId);
      if (!node || !isTextElement(node.type)) return;
      event.preventDefault();
      drag.editing = true;
      target.contentEditable = "true";
      target.focus();
      const finish = () => {
        target.contentEditable = "false";
        target.removeEventListener("blur", finish);
        drag.editing = false;
        chrome.current.onEditText(target.dataset.epId || "", target.innerText);
      };
      target.addEventListener("blur", finish);
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      chrome.current.onCanvasWheel?.(event.deltaX, event.deltaY, event.shiftKey);
    };
    page.addEventListener("click", onClick);
    page.addEventListener("mousemove", onMove);
    page.addEventListener("mousedown", onDown);
    page.addEventListener("mouseup", onUp);
    page.addEventListener("dblclick", onDbl);
    page.addEventListener("wheel", onWheel, { passive: false });
    paint();
    return () => {
      page.removeEventListener("click", onClick);
      page.removeEventListener("mousemove", onMove);
      page.removeEventListener("mousedown", onDown);
      page.removeEventListener("mouseup", onUp);
      page.removeEventListener("dblclick", onDbl);
      page.removeEventListener("wheel", onWheel);
      unmountGames();
      rendered?.destroy();
    };
  }, [props.document, props.stepId, props.label, loaded, localPlay]);

  useEffect(() => {
    const page = frame.current?.contentDocument;
    const overlay = page?.getElementById("ep-chrome");
    if (!page || !overlay) return;
    const hoveredEl = props.hoveredId
      ? (page.querySelector(`[data-ep-id="${cssAttr(props.hoveredId)}"]`) as HTMLElement | null)
      : null;
    const selectedEl = props.selectedId
      ? (page.querySelector(`[data-ep-id="${cssAttr(props.selectedId)}"]`) as HTMLElement | null)
      : null;
    const hoveredNode = props.hoveredId ? findInDocument(props.document, props.hoveredId) : null;
    overlay.innerHTML = "";
    overlay.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483646;";
    if (hoveredEl && props.hoveredId !== props.selectedId && hoveredNode) {
      overlay.appendChild(boxEl(page, hoveredEl.getBoundingClientRect(), "hover"));
      overlay.appendChild(tagEl(page, hoveredEl.getBoundingClientRect(), elementLabel(hoveredNode)));
    }
    if (selectedEl) {
      const rect = selectedEl.getBoundingClientRect();
      overlay.appendChild(boxEl(page, rect, "select"));
      for (const handle of handleRects(rect)) overlay.appendChild(handleEl(page, handle));
    }
  }, [props.selectedId, props.hoveredId, props.document, loaded]);

  return (
    <section className={["ep-editor__device", props.current ? "is-current" : ""].filter(Boolean).join(" ")}>
      <header>
        {props.label === "Mobile" ? (
          <DeviceMobile size={16} weight="regular" aria-hidden />
        ) : (
          <Monitor size={16} weight="regular" aria-hidden />
        )}
        <span>{props.label}</span>
        <IconButton
          size="sm"
          label={`Replay the ${props.label.toLowerCase()} entry animation`}
          title="Play animations"
          onClick={() => setLocalPlay((value) => value + 1)}
        >
          <Play size={16} weight="regular" />
        </IconButton>
      </header>
      <div
        className="ep-editor__frame-clip"
        style={{ width: props.width * props.zoom, height: props.height * props.zoom }}
      >
        <iframe
          ref={frame}
          title={props.title || props.label}
          className="ep-editor__frame"
          style={{
            width: props.width,
            height: props.height,
            transform: `scale(${props.zoom})`,
            transformOrigin: "top left",
          }}
          srcDoc="<!doctype html><title></title><body style='margin:0'></body>"
          onLoad={() => setLoaded((value) => value + 1)}
        />
      </div>
    </section>
  );
}

function cssAttr(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function editorSelectColor(): string {
  if (typeof document === "undefined") return "";
  const root = document.querySelector(".ep-editor");
  return root ? getComputedStyle(root).getPropertyValue("--ep-select").trim() : "";
}

function boxEl(page: Document, rect: DOMRect, kind: "hover" | "select"): HTMLElement {
  const el = page.createElement("div");
  const color = editorSelectColor();
  el.style.cssText = `position:fixed;left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px;border:${kind === "select" ? 2 : 1}px solid ${color};box-sizing:border-box;`;
  return el;
}

function tagEl(page: Document, rect: DOMRect, name: string): HTMLElement {
  const el = page.createElement("div");
  const color = editorSelectColor();
  el.textContent = name;
  el.style.cssText = `position:fixed;left:${rect.left}px;top:${Math.max(0, rect.top - 18)}px;background:${color};color:var(--ep-accent-ink,#fff);font:11px/18px var(--ep-font),system-ui,sans-serif;padding:0 6px;white-space:nowrap;`;
  return el;
}

function handleRects(rect: DOMRect): Array<{ left: number; top: number }> {
  const x = [rect.left, rect.left + rect.width / 2, rect.left + rect.width];
  const y = [rect.top, rect.top + rect.height / 2, rect.top + rect.height];
  const out: Array<{ left: number; top: number }> = [];
  for (const left of x) for (const top of y) {
    if (left === x[1] && top === y[1]) continue;
    out.push({ left, top });
  }
  return out;
}

function handleEl(page: Document, pos: { left: number; top: number }): HTMLElement {
  const el = page.createElement("div");
  el.style.cssText = `position:fixed;left:${pos.left - 3}px;top:${pos.top - 3}px;width:6px;height:6px;background:${editorSelectColor()};`;
  return el;
}

function mainAxis(parent: HTMLElement | null): "x" | "y" {
  const dir = parent ? parent.ownerDocument.defaultView?.getComputedStyle(parent).flexDirection : "";
  return dir === "row" || dir === "row-reverse" ? "x" : "y";
}

function paintInsertion(
  page: Document,
  overlay: HTMLElement,
  doc: PopupDocument,
  draggingId: string,
  x: number,
  y: number,
) {
  const loc = findParentInDocument(doc, draggingId);
  overlay.innerHTML = "";
  overlay.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483646;";
  if (!loc?.parent.children) return;
  const parentEl = page.querySelector(`[data-ep-id="${cssAttr(loc.parent.id)}"]`) as HTMLElement | null;
  const axis = mainAxis(parentEl);
  const items = loc.parent.children
    .filter((child) => child.id !== draggingId)
    .map((child) => {
      const el = page.querySelector(`[data-ep-id="${cssAttr(child.id)}"]`) as HTMLElement | null;
      const rect = el?.getBoundingClientRect();
      return {
        id: child.id,
        start: axis === "x" ? rect?.left || 0 : rect?.top || 0,
        size: axis === "x" ? rect?.width || 0 : rect?.height || 0,
        rect,
      };
    });
  const index = insertionIndexAlongAxis(
    items.map(({ id, start, size }) => ({ id, start, size })),
    axis === "x" ? x : y,
  );
  const color = editorSelectColor();
  const line = page.createElement("div");
  if (items.length === 0 && parentEl) {
    const rect = parentEl.getBoundingClientRect();
    line.style.cssText = `position:fixed;left:${rect.left}px;top:${rect.top}px;width:${axis === "x" ? 2 : rect.width}px;height:${axis === "x" ? rect.height : 2}px;background:${color};`;
  } else if (index >= items.length) {
    const last = items[items.length - 1]?.rect;
    if (!last) return;
    line.style.cssText =
      axis === "x"
        ? `position:fixed;left:${last.right}px;top:${last.top}px;width:2px;height:${last.height}px;background:${color};`
        : `position:fixed;left:${last.left}px;top:${last.bottom}px;width:${last.width}px;height:2px;background:${color};`;
  } else {
    const next = items[index]?.rect;
    if (!next) return;
    line.style.cssText =
      axis === "x"
        ? `position:fixed;left:${next.left}px;top:${next.top}px;width:2px;height:${next.height}px;background:${color};`
        : `position:fixed;left:${next.left}px;top:${next.top}px;width:${next.width}px;height:2px;background:${color};`;
  }
  overlay.appendChild(line);
}

