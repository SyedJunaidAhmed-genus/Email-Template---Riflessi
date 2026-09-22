import { useFetcher } from "react-router";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { type ElementNode, type ElementType, type PopupDocument } from "@email-popup/schema";
import {
  Button,
  Divider,
  EmptyState,
  ErrorText,
  Field,
  IconButton,
  LayerRow as LayerRowView,
  Menu,
  MenuItem,
  PanelSection,
  SaveFailedBar,
  StepTab,
  TextInput,
  ToastStack,
  Toolbar,
  ToolbarGroup,
  useToasts,
} from "@email-popup/editor-ui";
import "@email-popup/editor-ui/tokens.css";
import "@email-popup/editor-ui/components.css";
import {
  ArrowDown,
  ArrowUUpLeft,
  ArrowUUpRight,
  ArrowUp,
  CaretDown,
  CaretLeft,
  CaretRight,
  ClipboardText,
  Copy,
  Cursor,
  DeviceMobile,
  DeviceMobileSlash,
  DotsThree,
  EyeSlash,
  MagicWand,
  MagnifyingGlass,
  Minus,
  Monitor,
  Moon,
  Palette,
  PencilSimple,
  Plus,
  SelectionPlus,
  Sun,
  Trash,
} from "@phosphor-icons/react";
import { ElementIcon, StepIcon } from "./editor-icons";
import { EditorProperties } from "./editor-properties";
import { EditorThemeRail } from "./editor-theme";
import { DeviceFrame } from "./editor-device-frame";
import { EditorTriggers } from "./editor-triggers";
import { KLAVIYO_LIST_HELP } from "../lib/klaviyo-sync";
import { type Trigger } from "../lib/triggers";
import {
  addStep,
  deleteStep,
  duplicateStep,
  moveStep,
  moveStepBy,
  renameStep,
  STEP_TYPES,
} from "../lib/editor-steps";
import {
  addImportedThemeColours,
  colourOfferCopy,
  extractPalette,
  IMPORT_BANNER,
  IMPORT_STARTING_POINT,
  insertGeneratedStep,
  replaceGeneratedStep,
} from "../lib/screenshot-import";
import {
  duplicateElement,
  elementLabel,
  findInDocument,
  findParentInDocument,
  INSERT_GROUPS,
  INSERT_SHORTCUTS,
  insertElement,
  insertLabel,
  insertShortcut,
  layerRows,
  makeIdFactory,
  moveAmongSiblings,
  moveSibling,
  moveTo,
  removeElement,
  renameElement,
  setElementContent,
  setElementStyle,
  toggleHidden,
  wrapInContainer,
  zoomFactor,
  zoomLabel,
  zoomStep,
  ZOOM_MODES,
  type LayerRow,
  type ZoomMode,
} from "../lib/editor-tree";
import {
  cameraTransform,
  canvasPointerIntent,
  flowFitScale,
  flowViewports,
  hostIsInteractive,
  iframeLocalPoint,
  moveCamera,
  toggleFlowFrame,
  wheelCamera,
  type FlowFrames,
} from "../lib/editor-flow";
import { revisionCaption } from "../lib/editor-persist";

/** The quick-insert row from SPEC 9.7. Names and keys come from the shared catalog. */
const QUICK_INSERT: ElementType[] = [
  "image",
  "heading1",
  "heading2",
  "text",
  "button",
  "container",
  "game",
];

export type EditorWorkspaceData = {
  name: string;
  document: PopupDocument;
  savedAt: string | null;
  revisions: Array<{ id: string; created_at: string; label?: string | null }>;
  triggers: Trigger[];
  importRemaining: number;
  rewards?: Array<{ id: string; name: string }>;
};

export function EditorWorkspace({
  data,
  persist = true,
  ...rest
}: {
  data: EditorWorkspaceData;
  persist?: boolean;
  contrastWarnings?: typeof import("@email-popup/editor-ui").themeTextContrastWarnings;
  importLabels?: Record<string, string>;
  [key: string]: unknown;
}) {
  void rest;
  const fetcher = useFetcher();
  const importFetcher = useFetcher();
  const [name, setName] = useState(data.name);
  const [doc, setDoc] = useState<PopupDocument>(data.document);
  const [leftTab, setLeftTab] = useState<"theme" | "layers">("theme");
  const [rightTab, setRightTab] = useState<"properties" | "triggers" | "integration" | "embed">(
    "properties",
  );
  const [stepId, setStepId] = useState(data.document.steps[0]?.id ?? "");
  const [history, setHistory] = useState<PopupDocument[]>([data.document]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [zoom, setZoom] = useState<ZoomMode>("50");
  const [zoomOpen, setZoomOpen] = useState(false);
  const [frames, setFrames] = useState<FlowFrames>("mobile");
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    if (typeof window === "undefined") return "light";
    return window.localStorage.getItem("ep-editor-theme") === "dark" ? "dark" : "light";
  });
  const [fitScale, setFitScale] = useState(1);
  const [copiedStyle, setCopiedStyle] = useState<ElementNode["style"] | null>(null);
  const [insertTool, setInsertTool] = useState<"select" | ElementType>("select");
  const [insertOpen, setInsertOpen] = useState(false);
  const [insertQuery, setInsertQuery] = useState("");
  const [stepPickerOpen, setStepPickerOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importRemaining, setImportRemaining] = useState(data.importRemaining);
  const [colourOffer, setColourOffer] = useState<string[] | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const shieldRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef({ x: 48, y: 48 });
  const savePayloadRef = useRef("");
  const [cleanKey, setCleanKey] = useState(() => JSON.stringify({ d: data.document, n: data.document.name }));
  const [panMode, setPanMode] = useState(false);
  const [grabbing, setGrabbing] = useState(false);
  const gesture = useRef<{
    pointerId: number;
    passing: boolean;
  }>({ pointerId: -1, passing: false });
  const docRef = useRef(doc);
  docRef.current = doc;
  const importMode = useRef<"insert" | "replace">("insert");
  const replaceStepId = useRef<string | null>(null);
  const paletteRef = useRef<string[]>([]);
  const appliedImport = useRef<string | null>(null);
  const keyHandlerRef = useRef<(event: KeyboardEvent) => void>(() => {});
  const toasts = useToasts();
  const pendingIntent = useRef<"save" | "publish" | "restore" | null>(null);
  const toastedData = useRef<unknown>(null);
  const revisions: EditorWorkspaceData["revisions"] =
    fetcher.data && "revisions" in fetcher.data && Array.isArray(fetcher.data.revisions)
      ? (fetcher.data.revisions as EditorWorkspaceData["revisions"])
      : data.revisions;

  useEffect(() => {
    if (fetcher.data && "document" in fetcher.data && fetcher.data.document) {
      setDoc(fetcher.data.document);
      setName(fetcher.data.document.name);
      setHistory([fetcher.data.document]);
      setHistoryIndex(0);
      setCleanKey(JSON.stringify({ d: fetcher.data.document, n: fetcher.data.document.name }));
    } else if (fetcher.data && "ok" in fetcher.data && fetcher.data.ok) {
      setCleanKey(savePayloadRef.current);
    }
  }, [fetcher.data]);

  const dirty = persist && JSON.stringify({ d: doc, n: name }) !== cleanKey;

  const saveState: "idle" | "saving" | "dirty" | "saved" = !persist
    ? "idle"
    : fetcher.state !== "idle"
      ? "saving"
      : dirty
        ? "dirty"
        : "saved";

  const savedLabel = useMemo(() => {
    if (!persist) return "Canvas is the editor — click any screen";
    if (fetcher.state !== "idle") return "Saving…";
    if (dirty) return "Unsaved changes";
    const at = (fetcher.data && "savedAt" in fetcher.data && fetcher.data.savedAt) || data.savedAt;
    if (!at) return "Not saved yet";
    return `Saved ${formatSaved(String(at))}`;
  }, [persist, fetcher.state, fetcher.data, data.savedAt, dirty]);

  const submitSave = () => {
    if (!persist || !dirty || fetcher.state !== "idle") return;
    savePayloadRef.current = JSON.stringify({ d: doc, n: name });
    pendingIntent.current = "save";
    fetcher.submit(JSON.stringify({ document: doc, name }), {
      method: "post",
      encType: "application/json",
    });
  };

  /* Success is confirmed with a toast; failures keep the persistent retry bar (SPEC 10.7). */
  useEffect(() => {
    const result = fetcher.data;
    if (!result || fetcher.state !== "idle" || toastedData.current === result) return;
    toastedData.current = result;
    const intent = pendingIntent.current;
    pendingIntent.current = null;
    if (!intent || "error" in result || !("ok" in result) || !result.ok) return;
    toasts.push(
      "ok",
      intent === "publish"
        ? "Published. Visitors see this popup now."
        : intent === "restore"
          ? "Version restored."
          : "Changes saved.",
    );
  }, [fetcher.state, fetcher.data, toasts]);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const measure = () => {
      setFitScale(
        flowFitScale({
          canvasWidth: Math.max(120, el.clientWidth),
          canvasHeight: Math.max(120, el.clientHeight),
          stepCount: doc.steps.length,
          viewports: flowViewports(frames),
          gap: 32,
          pad: 24,
        }),
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [frames, doc.steps.length]);

  const paintCamera = () => {
    const board = boardRef.current;
    if (board) board.style.transform = cameraTransform(cameraRef.current);
  };

  const nudgeCamera = (next: { x: number; y: number }) => {
    cameraRef.current = next;
    paintCamera();
  };

  const endPassThrough = () => {
    gesture.current.passing = false;
    const shield = shieldRef.current;
    if (shield) shield.classList.remove("is-passing");
  };

  const peekUnderShield = (clientX: number, clientY: number) => {
    const shield = shieldRef.current;
    if (!shield) return { host: null as Element | null, iframeElementId: null as string | null };
    shield.style.pointerEvents = "none";
    const host = document.elementFromPoint(clientX, clientY);
    let iframeElementId: string | null = null;
    if (host instanceof HTMLIFrameElement && host.contentDocument) {
      const rect = host.getBoundingClientRect();
      const local = iframeLocalPoint(clientX, clientY, rect, host.offsetWidth, host.offsetHeight);
      const inner = host.contentDocument.elementFromPoint(local.x, local.y);
      iframeElementId = inner?.closest("[data-ep-id]")?.getAttribute("data-ep-id") ?? null;
    }
    shield.style.pointerEvents = "";
    return { host, iframeElementId };
  };

  const passThroughToIframe = (iframe: HTMLIFrameElement, event: ReactPointerEvent) => {
    const page = iframe.contentDocument;
    if (!page) return;
    const rect = iframe.getBoundingClientRect();
    const local = iframeLocalPoint(
      event.clientX,
      event.clientY,
      rect,
      iframe.offsetWidth,
      iframe.offsetHeight,
    );
    const inner = page.elementFromPoint(local.x, local.y) || page.body;
    const init: MouseEventInit = {
      bubbles: true,
      cancelable: true,
      view: iframe.contentWindow,
      clientX: local.x,
      clientY: local.y,
      button: event.button,
      buttons: event.buttons,
    };
    inner.dispatchEvent(new MouseEvent("mousedown", init));
  };

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const next = wheelCamera(cameraRef.current, event.deltaX, event.deltaY, event.shiftKey);
      cameraRef.current = next;
      const board = boardRef.current;
      if (board) board.style.transform = cameraTransform(next);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "Space" || event.repeat) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable=true]")) return;
      event.preventDefault();
      setPanMode(true);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code !== "Space") return;
      setPanMode(false);
      setGrabbing(false);
    };
    const onUp = () => {
      setGrabbing(false);
      endPassThrough();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, []);

  const beginCanvasPan = () => {
    setGrabbing(true);
  };

  const panFromFrame = (movementX: number, movementY: number) => {
    nudgeCamera(moveCamera(cameraRef.current, movementX, movementY));
  };

  const wheelFromFrame = (deltaX: number, deltaY: number, shiftKey: boolean) => {
    nudgeCamera(wheelCamera(cameraRef.current, deltaX, deltaY, shiftKey));
  };

  const pushDoc = (next: PopupDocument) => {
    const stack = history.slice(0, historyIndex + 1);
    stack.push(next);
    const trimmed = stack.slice(-50);
    setHistory(trimmed);
    setHistoryIndex(trimmed.length - 1);
    setDoc(next);
  };

  useEffect(() => {
    if (importFetcher.state !== "idle") return;
    const payload = importFetcher.data && "import" in importFetcher.data ? importFetcher.data.import : null;
    if (!payload) return;
    const key = `${payload.hash}:${payload.path}:${importMode.current}:${replaceStepId.current || ""}`;
    if (appliedImport.current === key) return;
    appliedImport.current = key;
    setImportRemaining(payload.remaining);
    const current = docRef.current;
    const source = { hash: payload.hash, path: payload.path };
    const next =
      importMode.current === "replace" && replaceStepId.current
        ? replaceGeneratedStep(current, replaceStepId.current, payload.content, source)
        : insertGeneratedStep(current, payload.content, source);
    pushDoc(next);
    const added = next.steps.at(-1);
    if (importMode.current !== "replace" && added) setStepId(added.id);
    if (paletteRef.current.length) setColourOffer(paletteRef.current);
    setImportOpen(false);
  }, [importFetcher.state, importFetcher.data]);

  useEffect(() => {
    const remaining =
      importFetcher.data && "remaining" in importFetcher.data ? importFetcher.data.remaining : undefined;
    if (typeof remaining === "number") setImportRemaining(remaining);
  }, [importFetcher.data]);

  const undo = () => {
    if (historyIndex <= 0) return;
    const next = historyIndex - 1;
    setHistoryIndex(next);
    setDoc(history[next]);
  };

  const redo = () => {
    if (historyIndex >= history.length - 1) return;
    const next = historyIndex + 1;
    setHistoryIndex(next);
    setDoc(history[next]);
  };

  useEffect(() => {
    if (!doc.steps.some((step) => step.id === stepId)) {
      setStepId(doc.steps[0]?.id ?? "");
    }
  }, [doc, stepId]);

  const editorError =
    fetcher.data && "error" in fetcher.data && fetcher.data.error ? String(fetcher.data.error) : null;
  const editorErrorKind =
    fetcher.data && "kind" in fetcher.data && fetcher.data.kind === "block" ? "block" : "save";

  const selectedNode = selectedId ? findInDocument(doc, selectedId) : null;
  const insertParentId = selectedId || doc.steps.find((step) => step.id === stepId)?.content.id || doc.shell.id;

  const insertTypeAt = (parentId: string, type: ElementType) => {
    const next = insertElement(doc, parentId, type, makeIdFactory(doc));
    if (next === doc) return;
    pushDoc(next);
    const kids = findInDocument(next, parentId)?.children;
    const added = kids?.[kids.length - 1];
    if (added) setSelectedId(added.id);
    setInsertTool("select");
    setInsertOpen(false);
  };

  const insertType = (type: ElementType) => insertTypeAt(insertParentId, type);

  keyHandlerRef.current = (event: KeyboardEvent) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      submitSave();
      return;
    }
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) {
      return;
    }
    const key = event.key.toLowerCase();
    if ((event.metaKey || event.ctrlKey) && key === "z") {
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
      return;
    }
    if ((event.metaKey || event.ctrlKey) && key === "d" && selectedId) {
      event.preventDefault();
      pushDoc(duplicateElement(doc, selectedId, makeIdFactory(doc)));
      return;
    }
    if (event.key === "Escape") {
      setSelectedId(null);
      setInsertTool("select");
      setInsertOpen(false);
      setStepPickerOpen(false);
      setImportOpen(false);
      setColourOffer(null);
      return;
    }
    if ((event.key === "Delete" || event.key === "Backspace") && selectedId) {
      event.preventDefault();
      pushDoc(removeElement(doc, selectedId));
      setSelectedId(null);
      return;
    }
    if (!event.metaKey && !event.ctrlKey && INSERT_SHORTCUTS[key]) {
      event.preventDefault();
      insertType(INSERT_SHORTCUTS[key]);
    }
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => keyHandlerRef.current(event);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const modalOpen = insertOpen || stepPickerOpen || importOpen || Boolean(colourOffer);
  useEffect(() => {
    if (!modalOpen) return;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = previous;
    };
  }, [modalOpen]);

  return (
    <div className="ep-editor" data-theme={theme}>
      {editorError && editorErrorKind === "block" ? <ErrorText>{editorError}</ErrorText> : null}
      {editorError && editorErrorKind === "save" ? (
        <SaveFailedBar
          message={editorError}
          onRetry={submitSave}
        />
      ) : null}
      <header className="ep-editor__bar">
        <div className="ep-editor__bar-doc">
          {/* eslint-disable-next-line jsx-a11y/label-has-associated-control -- wraps TextInput */}
          <label className="ep-editor__name">
            <TextInput
              value={name}
              onChange={(event) => {
                const next = event.target.value;
                setName(next);
                pushDoc({ ...doc, name: next });
              }}
              aria-label="Name"
            />
          </label>
          <p className="ep-editor__save-state" data-state={saveState}>
            <span className="ep-editor__save-dot" aria-hidden />
            {savedLabel}
          </p>
        </div>

        <div className="ep-editor__bar-view">
          <ToolbarGroup label="Devices on the board">
            <IconButton
              label="Mobile"
              title="Show mobile frames"
              active={frames !== "desktop"}
              onClick={() => setFrames(toggleFlowFrame(frames, "mobile"))}
            >
              <DeviceMobile size={20} weight="regular" />
            </IconButton>
            <IconButton
              label="Desktop"
              title="Show desktop frames"
              active={frames !== "mobile"}
              onClick={() => setFrames(toggleFlowFrame(frames, "desktop"))}
            >
              <Monitor size={20} weight="regular" />
            </IconButton>
          </ToolbarGroup>
          <Divider />
          <ToolbarGroup label="Zoom">
            <IconButton
              size="sm"
              label="Zoom out"
              disabled={zoom === ZOOM_MODES[0]}
              disabledReason="Already at the smallest zoom"
              onClick={() => setZoom(zoomStep(zoom, -1))}
            >
              <Minus size={16} weight="regular" />
            </IconButton>
            <div className="ep-editor__zoom">
              <button
                type="button"
                className="ep-editor__zoom-value"
                aria-haspopup="menu"
                aria-expanded={zoomOpen}
                onClick={() => setZoomOpen((open) => !open)}
              >
                {zoomLabel(zoom)}
                <CaretDown size={12} weight="regular" aria-hidden />
              </button>
              {zoomOpen ? (
                <Menu label="Zoom" align="left" onClose={() => setZoomOpen(false)}>
                  {ZOOM_MODES.map((mode) => (
                    <MenuItem
                      key={mode}
                      onClick={() => {
                        setZoom(mode);
                        setZoomOpen(false);
                      }}
                    >
                      {zoomLabel(mode)}
                    </MenuItem>
                  ))}
                </Menu>
              ) : null}
            </div>
            <IconButton
              size="sm"
              label="Zoom in"
              disabled={zoom === ZOOM_MODES[ZOOM_MODES.length - 1]}
              disabledReason="Already at the largest zoom"
              onClick={() => setZoom(zoomStep(zoom, 1))}
            >
              <Plus size={16} weight="regular" />
            </IconButton>
          </ToolbarGroup>
          <Divider />
          <ToolbarGroup label="History">
            <IconButton
              label="Undo"
              title="Undo · ⌘Z"
              onClick={undo}
              disabled={historyIndex <= 0}
              disabledReason="Nothing to undo"
            >
              <ArrowUUpLeft size={20} weight="regular" />
            </IconButton>
            <IconButton
              label="Redo"
              title="Redo · ⌘⇧Z"
              onClick={redo}
              disabled={historyIndex >= history.length - 1}
              disabledReason="Nothing to redo"
            >
              <ArrowUUpRight size={20} weight="regular" />
            </IconButton>
          </ToolbarGroup>
        </div>

        <div className="ep-editor__bar-actions">
          <IconButton
            label={theme === "light" ? "Switch to dark theme" : "Switch to light theme"}
            onClick={() =>
              setTheme((value) => {
                const next = value === "light" ? "dark" : "light";
                window.localStorage.setItem("ep-editor-theme", next);
                return next;
              })
            }
          >
            {theme === "light" ? <Moon size={20} weight="regular" /> : <Sun size={20} weight="regular" />}
          </IconButton>
          {persist ? (
            <>
              <Divider />
              <Button
                variant="secondary"
                onClick={submitSave}
                disabled={!dirty || fetcher.state !== "idle"}
                disabledReason={!dirty ? "No unsaved changes" : "Saving"}
              >
                Save
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  pendingIntent.current = "publish";
                  fetcher.submit(JSON.stringify({ intent: "publish", document: doc, name }), {
                    method: "post",
                    encType: "application/json",
                  });
                }}
              >
                Publish
              </Button>
            </>
          ) : null}
        </div>
      </header>
      <div className="ep-editor__body">
        <aside className="ep-editor__rail">
          <div className="ep-editor__tabs">
            <button type="button" className={leftTab === "theme" ? "is-on" : undefined} onClick={() => setLeftTab("theme")}>
              Theme
            </button>
            <button type="button" className={leftTab === "layers" ? "is-on" : undefined} onClick={() => setLeftTab("layers")}>
              Layers
            </button>
          </div>
          <div className="ep-editor__rail-scroll">
          {leftTab === "theme" ? (
            <EditorThemeRail
              doc={doc}
              onChange={pushDoc}
              brandSchemes={
                fetcher.data && "brandSchemes" in fetcher.data && Array.isArray(fetcher.data.brandSchemes)
                  ? fetcher.data.brandSchemes
                  : []
              }
              onImportColors={() =>
                fetcher.submit(JSON.stringify({ intent: "importStorefrontColors" }), {
                  method: "post",
                  encType: "application/json",
                })
              }
              onImportFonts={() =>
                fetcher.submit(JSON.stringify({ intent: "importStorefrontFonts" }), {
                  method: "post",
                  encType: "application/json",
                })
              }
              onPickScheme={(schemeId) =>
                fetcher.submit(JSON.stringify({ intent: "importStorefrontColors", schemeId }), {
                  method: "post",
                  encType: "application/json",
                })
              }
            />
          ) : (
            <LayerList
              doc={doc}
              stepId={stepId}
              selectedId={selectedId}
              hoveredId={hoveredId}
              copiedStyle={copiedStyle}
              onSelect={setSelectedId}
              onHover={setHoveredId}
              onChange={pushDoc}
              onCopyStyle={setCopiedStyle}
              onInsert={(id) => insertTypeAt(id, insertTool === "select" ? "container" : insertTool)}
            />
          )}
          <PanelSection title="Version history" count={revisions.length}>
            {revisions.length === 0 ? (
              <p className="ep-editor__muted">No saved versions yet.</p>
            ) : (
              <ul className="ep-editor__history">
                {revisions.map((row) => (
                  <li key={row.id}>
                    <span className="ep-editor__history-meta">
                      <span>{formatSaved(row.created_at)}</span>
                      <span className="ep-editor__history-note">{revisionCaption(row.label)}</span>
                    </span>
                    <Button
                      variant="ghost"
                      onClick={() => {
                        pendingIntent.current = "restore";
                        fetcher.submit(
                          JSON.stringify({ intent: "restore", revisionId: row.id }),
                          { method: "post", encType: "application/json" },
                        );
                      }}
                    >
                      Restore
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </PanelSection>
          </div>
        </aside>
        <div className="ep-editor__stage">
          <StepTabs
            doc={doc}
            stepId={stepId}
            onSelect={setStepId}
            onChange={(next, select) => {
              pushDoc(next);
              if (select) setStepId(select);
            }}
            onAdd={() => setStepPickerOpen(true)}
            onGenerateFromImage={() => setImportOpen(true)}
          />
          {doc.steps.find((step) => step.id === stepId)?.generatedFromImage ? (
            <div className="ep-editor__import-banner">
              <MagicWand size={16} weight="regular" aria-hidden />
              <p>{IMPORT_BANNER}</p>
              <Button
                variant="secondary"
                onClick={() => {
                  const step = doc.steps.find((item) => item.id === stepId);
                  if (!step?.generatedFromImage) return;
                  importMode.current = "replace";
                  replaceStepId.current = step.id;
                  appliedImport.current = null;
                  const form = new FormData();
                  form.set("intent", "generateFromImage");
                  form.set("hash", step.generatedFromImage.hash);
                  form.set("force", "1");
                  importFetcher.submit(form, { method: "post", encType: "multipart/form-data" });
                }}
              >
                Regenerate
              </Button>
            </div>
          ) : null}
          <main
            className={["ep-editor__canvas", panMode || grabbing ? "is-panning" : ""]
              .filter(Boolean)
              .join(" ")}
            ref={canvasRef}
          >
            <div
              className="ep-editor__board"
              ref={boardRef}
              style={{ transform: "translate(48px, 48px)" }}
            >
              {doc.steps.map((step) => (
                /* eslint-disable jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/no-noninteractive-tabindex -- flow step is intentionally clickable */
                <section
                  key={step.id}
                  data-flow-step={step.id}
                  className={["ep-editor__flow-step", step.id === stepId ? "is-current" : ""]
                    .filter(Boolean)
                    .join(" ")}
                  onClick={() => setStepId(step.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setStepId(step.id);
                    }
                  }}
                  tabIndex={0}
                  aria-label={step.name}
                >
                  <h2 className="ep-editor__flow-label">{step.name}</h2>
                  <div
                    className="ep-editor__flow-screens"
                    role="presentation"
                    onClick={(event) => event.stopPropagation()}
                  >
                    {flowViewports(frames).map((viewport) => (
                      <DeviceFrame
                        key={`${step.id}-${viewport}`}
                        label={viewport === "mobile" ? "Mobile" : "Desktop"}
                        title={`${step.name} · ${viewport === "mobile" ? "Mobile" : "Desktop"}`}
                        width={viewport === "mobile" ? 390 : 1280}
                        height={viewport === "mobile" ? 844 : 800}
                        document={doc}
                        stepId={step.id}
                        current={step.id === stepId}
                        selectedId={selectedId}
                        hoveredId={hoveredId}
                        zoom={zoomFactor(zoom, fitScale)}
                        panMode={panMode}
                        onCanvasWheel={wheelFromFrame}
                        onCanvasPan={panFromFrame}
                        onCanvasPanBegin={beginCanvasPan}
                        onActivate={() => setStepId(step.id)}
                        onSelect={(id) => {
                          setStepId(step.id);
                          setSelectedId(id);
                          setRightTab("properties");
                        }}
                        onHover={setHoveredId}
                        onEditText={(id, content) => pushDoc(setElementContent(doc, id, content))}
                        onMove={(id, index) => pushDoc(moveAmongSiblings(doc, id, index))}
                      />
                    ))}
                  </div>
                </section>
                /* eslint-enable jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/no-noninteractive-tabindex */
              ))}
            </div>
            <div
              ref={shieldRef}
              className="ep-editor__pan-shield"
              onPointerDown={(event) => {
                if (event.button !== 0 && event.button !== 1) return;
                const peek = peekUnderShield(event.clientX, event.clientY);
                const intent = canvasPointerIntent({
                  button: event.button,
                  spaceDown: panMode,
                  iframeElementId: peek.iframeElementId,
                  hostInteractive: hostIsInteractive(peek.host),
                });
                if (intent === "interact" && peek.host) {
                  event.preventDefault();
                  gesture.current = { pointerId: event.pointerId, passing: true };
                  shieldRef.current?.classList.add("is-passing");
                  if (peek.host instanceof HTMLIFrameElement) {
                    passThroughToIframe(peek.host, event);
                  } else if (peek.host instanceof HTMLElement) {
                    const target =
                      peek.host.closest(
                        "button, a, input, select, textarea, label, .ep-ui-btn, .ep-editor__flow-label, .ep-editor__flow-step",
                      ) || peek.host;
                    target.dispatchEvent(
                      new MouseEvent("click", {
                        bubbles: true,
                        cancelable: true,
                        clientX: event.clientX,
                        clientY: event.clientY,
                        view: window,
                      }),
                    );
                  }
                  return;
                }
                event.preventDefault();
                event.currentTarget.setPointerCapture(event.pointerId);
                gesture.current = { pointerId: event.pointerId, passing: false };
                beginCanvasPan();
              }}
              onPointerMove={(event) => {
                if (gesture.current.passing) return;
                if (gesture.current.pointerId !== event.pointerId) return;
                if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                nudgeCamera(moveCamera(cameraRef.current, event.movementX, event.movementY));
              }}
              onPointerUp={(event) => {
                if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                  event.currentTarget.releasePointerCapture(event.pointerId);
                }
                gesture.current.pointerId = -1;
                setGrabbing(false);
                endPassThrough();
              }}
            />
          </main>
        </div>
        <aside className="ep-editor__rail">
          <div className="ep-editor__tabs">
            {(["properties", "triggers", "integration", "embed"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                className={rightTab === tab ? "is-on" : undefined}
                onClick={() => setRightTab(tab)}
              >
                {tab === "properties" ? "Properties" : tab === "triggers" ? "Triggers" : tab === "integration" ? "Integration" : "Embed"}
              </button>
            ))}
          </div>
          <div className="ep-editor__rail-scroll">
          {rightTab === "properties" ? (
            selectedNode ? (
              <EditorProperties
                doc={doc}
                node={selectedNode}
                onChange={pushDoc}
                rewardOptions={(data.rewards || []).map((reward) => ({
                  value: reward.id,
                  label: reward.name,
                }))}
              />
            ) : (
              <EmptyState
                sentence="Select an element to edit its properties."
                action="Add element"
                onAction={() => setInsertOpen(true)}
              />
            )
          ) : rightTab === "triggers" ? (
            <EditorTriggers
              initial={
                (fetcher.data &&
                "triggers" in fetcher.data &&
                Array.isArray(fetcher.data.triggers)
                  ? (fetcher.data.triggers as Trigger[])
                  : data.triggers)
              }
              onSave={(triggers) => {
                if (!persist) return;
                fetcher.submit(JSON.stringify({ intent: "triggers", triggers }), {
                  method: "post",
                  encType: "application/json",
                });
              }}
            />
          ) : rightTab === "integration" ? (
            <div className="ep-editor__panel">
              <p className="ep-editor__help">{KLAVIYO_LIST_HELP}</p>
              <Field
                label="Email list id"
                hint="Leave blank to use the shop Klaviyo lists."
              >
                <TextInput
                  value={doc.settings.klaviyo?.emailListId || ""}
                  onChange={(event) => {
                    const emailListId = event.target.value.trim();
                    const smsListId = doc.settings.klaviyo?.smsListId;
                    const klaviyo =
                      emailListId || smsListId
                        ? {
                            ...(emailListId ? { emailListId } : {}),
                            ...(smsListId ? { smsListId } : {}),
                          }
                        : undefined;
                    pushDoc({ ...doc, settings: { ...doc.settings, klaviyo } });
                  }}
                />
              </Field>
              <Field label="SMS list id" hint="Leave blank to use the shop Klaviyo lists.">
                <TextInput
                  value={doc.settings.klaviyo?.smsListId || ""}
                  onChange={(event) => {
                    const smsListId = event.target.value.trim();
                    const emailListId = doc.settings.klaviyo?.emailListId;
                    const klaviyo =
                      emailListId || smsListId
                        ? {
                            ...(emailListId ? { emailListId } : {}),
                            ...(smsListId ? { smsListId } : {}),
                          }
                        : undefined;
                    pushDoc({ ...doc, settings: { ...doc.settings, klaviyo } });
                  }}
                />
              </Field>
            </div>
          ) : (
            <EmptyState sentence="This popup shows on your storefront through the theme app embed. Turn the embed on from the app's Settings page, then publish to go live." />
          )}
          </div>
        </aside>
      </div>
      <Toolbar>
        <ToolbarGroup label="Tool">
          <IconButton
            label="Select"
            title="Select · Esc"
            active={insertTool === "select"}
            onClick={() => setInsertTool("select")}
          >
            <Cursor size={20} weight="regular" />
          </IconButton>
        </ToolbarGroup>
        <Divider />
        <ToolbarGroup label="Insert an element">
          {QUICK_INSERT.map((type) => (
            <IconButton
              key={type}
              label={insertLabel(type)}
              title={`${insertLabel(type)} · ${insertShortcut(type)}`}
              active={insertTool === type}
              onClick={() => {
                setInsertTool(type);
                insertType(type);
              }}
            >
              <ElementIcon type={type} size={20} />
            </IconButton>
          ))}
          <IconButton label="All elements" title="All elements" onClick={() => setInsertOpen(true)}>
            <DotsThree size={20} weight="regular" />
          </IconButton>
        </ToolbarGroup>
        <span className="ep-editor__grow" />
        <p className="ep-editor__status">
          {selectedNode
            ? `${elementLabel(selectedNode)} · ${insertLabel(selectedNode.type)}`
            : "Drag the canvas to move around. Click any heading or button to edit it."}
        </p>
      </Toolbar>
      <ToastStack items={toasts.items} onDismiss={toasts.dismiss} />
      {insertOpen ? (
        <EditorDialog
          label="Add element"
          search={{
            value: insertQuery,
            onChange: setInsertQuery,
            placeholder: "Search",
          }}
          onClose={() => setInsertOpen(false)}
        >
          {(() => {
            const query = insertQuery.trim().toLowerCase();
            const groups = INSERT_GROUPS.map((group) => ({
              group: group.group,
              items: group.items.filter(
                (item) =>
                  item.label.toLowerCase().includes(query) || item.type.toLowerCase().includes(query),
              ),
            })).filter((group) => group.items.length > 0);
            if (!groups.length) {
              return (
                <EmptyState
                  sentence={`No elements match “${insertQuery.trim()}”. Try a shorter word.`}
                  action="Clear search"
                  onAction={() => setInsertQuery("")}
                />
              );
            }
            return groups.map((group) => (
              <div key={group.group} className="ep-editor__modal-group">
                <h2>{group.group}</h2>
                {group.items.map((item) => (
                  <button
                    key={item.type}
                    type="button"
                    className="ep-editor__modal-row"
                    onClick={() => insertType(item.type)}
                  >
                    <ElementIcon type={item.type} size={16} />
                    <span className="ep-editor__modal-row-label">{item.label}</span>
                    {insertShortcut(item.type) ? (
                      <span className="ep-editor__modal-row-key">{insertShortcut(item.type)}</span>
                    ) : null}
                  </button>
                ))}
              </div>
            ));
          })()}
        </EditorDialog>
      ) : null}
      {stepPickerOpen ? (
        <EditorDialog label="Add step" onClose={() => setStepPickerOpen(false)}>
          {STEP_TYPES.map((item) => (
            <button
              key={item.type}
              type="button"
              className="ep-editor__modal-row"
              onClick={() => {
                const next = addStep(doc, item.type);
                const added = next.steps[next.steps.length - 1];
                pushDoc(next);
                if (added) setStepId(added.id);
                setStepPickerOpen(false);
              }}
            >
              <StepIcon type={item.type} size={16} />
              <span>{item.label}</span>
            </button>
          ))}
        </EditorDialog>
      ) : null}
      {importOpen ? (
        <EditorDialog label="Generate from image" onClose={() => setImportOpen(false)}>
          <h2>Generate from image</h2>
          <p>{IMPORT_STARTING_POINT}</p>
          <p className="ep-editor__muted">{importRemaining} generations left today</p>
          {importFetcher.data && "error" in importFetcher.data && importFetcher.data.error ? (
            <ErrorText>{String(importFetcher.data.error)}</ErrorText>
          ) : null}
          <input
            type="file"
            accept="image/png,image/jpeg"
            disabled={importFetcher.state !== "idle"}
            onChange={async (event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              importMode.current = "insert";
              replaceStepId.current = null;
              appliedImport.current = null;
              const palette = await paletteFromFile(file);
              paletteRef.current = palette;
              const form = new FormData();
              form.set("intent", "generateFromImage");
              form.set("file", file);
              form.set("hints", JSON.stringify({ palette }));
              importFetcher.submit(form, { method: "post", encType: "multipart/form-data" });
            }}
          />
        </EditorDialog>
      ) : null}
      {colourOffer ? (
        <EditorDialog label="Add colours" onClose={() => setColourOffer(null)}>
          <p>{colourOfferCopy(colourOffer.length)}</p>
          <Button
            variant="primary"
            onClick={() => {
              pushDoc(addImportedThemeColours(doc, colourOffer));
              setColourOffer(null);
            }}
          >
            Add them to your theme
          </Button>
        </EditorDialog>
      ) : null}
      <style>{EDITOR_CSS}</style>
    </div>
  );
}

function EditorDialog({
  label,
  search,
  onClose,
  children,
}: {
  label: string;
  search?: { value: string; onChange: (value: string) => void; placeholder: string };
  onClose: () => void;
  children: ReactNode;
}) {
  const layerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = layerRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      event.stopPropagation();
    };
    el.addEventListener("wheel", onWheel, { passive: true });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);
  return (
    <div className="ep-editor__modal-layer" ref={layerRef}>
      <button type="button" className="ep-editor__modal-scrim" aria-label="Close" onClick={onClose} />
      <div className="ep-editor__modal" role="dialog" aria-modal="true" aria-label={label}>
        {search ? (
          <div className="ep-editor__modal-search">
            <MagnifyingGlass size={16} weight="regular" aria-hidden />
            <TextInput
              autoFocus // eslint-disable-line jsx-a11y/no-autofocus -- modal search
              value={search.value}
              placeholder={search.placeholder}
              aria-label={search.placeholder}
              onChange={(event) => search.onChange(event.currentTarget.value)}
            />
          </div>
        ) : null}
        <div className="ep-editor__modal-body">{children}</div>
      </div>
    </div>
  );
}

function StepTabs({
  doc,
  stepId,
  onSelect,
  onChange,
  onAdd,
  onGenerateFromImage,
}: {
  doc: PopupDocument;
  stepId: string;
  onSelect: (id: string) => void;
  onChange: (doc: PopupDocument, select?: string) => void;
  onAdd: () => void;
  onGenerateFromImage: () => void;
}) {
  const [menuId, setMenuId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ id: string; where: "before" | "after" } | null>(null);

  const run = (id: string, intent: string) => {
    if (intent === "rename") {
      setRenamingId(id);
      setMenuId(null);
      return;
    }
    if (intent === "duplicate") {
      const from = doc.steps.findIndex((step) => step.id === id);
      const next = duplicateStep(doc, id);
      onChange(next, next.steps[from + 1]?.id);
    }
    if (intent === "delete") onChange(deleteStep(doc, id));
    if (intent === "left") onChange(moveStepBy(doc, id, "left"));
    if (intent === "right") onChange(moveStepBy(doc, id, "right"));
    if (intent === "generate") {
      onGenerateFromImage();
      setMenuId(null);
      return;
    }
    setMenuId(null);
  };

  return (
    <nav className="ep-editor__steps" aria-label="Steps">
      {doc.steps.map((step, index) => (
        <div
          key={step.id}
          className={["ep-editor__step-wrap", drop?.id === step.id ? `is-drop-${drop.where}` : ""]
            .filter(Boolean)
            .join(" ")}
        >
          <StepTab
            active={step.id === stepId}
            icon={<StepIcon type={step.type} />}
            index={index + 1}
            className={drop?.id === step.id ? `is-drop-${drop.where}` : undefined}
            draggable={renamingId !== step.id}
            onClick={() => onSelect(step.id)}
            onDragStart={() => setDragId(step.id)}
            onDragEnd={() => {
              setDragId(null);
              setDrop(null);
            }}
            onDragOver={(event) => {
              event.preventDefault();
              if (!dragId || dragId === step.id) return;
              const rect = event.currentTarget.getBoundingClientRect();
              const where = event.clientX - rect.left < rect.width / 2 ? "before" : "after";
              setDrop({ id: step.id, where });
            }}
            onDrop={(event) => {
              event.preventDefault();
              if (!dragId || dragId === step.id) return;
              const rect = event.currentTarget.getBoundingClientRect();
              const where = event.clientX - rect.left < rect.width / 2 ? "before" : "after";
              const target = doc.steps.findIndex((item) => item.id === step.id);
              const from = doc.steps.findIndex((item) => item.id === dragId);
              let toIndex = where === "before" ? target : target + 1;
              if (from < toIndex) toIndex -= 1;
              onChange(moveStep(doc, dragId, toIndex));
              setDragId(null);
              setDrop(null);
            }}
          >
            {renamingId === step.id ? (
              <input
                autoFocus // eslint-disable-line jsx-a11y/no-autofocus -- inline rename
                defaultValue={step.name}
                aria-label="Name"
                onClick={(event) => event.stopPropagation()}
                onBlur={(event) => {
                  onChange(renameStep(doc, step.id, event.target.value));
                  setRenamingId(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") (event.target as HTMLInputElement).blur();
                }}
              />
            ) : (
              step.name
            )}
          </StepTab>
          <IconButton
            size="sm"
            label={`Step menu for ${step.name}`}
            className="ep-editor__step-menu"
            active={menuId === step.id}
            onClick={() => setMenuId(menuId === step.id ? null : step.id)}
          >
            <DotsThree size={16} weight="regular" />
          </IconButton>
          {menuId === step.id ? (
            <Menu label={`${step.name} actions`} align="left" onClose={() => setMenuId(null)}>
              <MenuItem icon={<PencilSimple size={16} weight="regular" />} onClick={() => run(step.id, "rename")}>
                Rename
              </MenuItem>
              <MenuItem icon={<Copy size={16} weight="regular" />} onClick={() => run(step.id, "duplicate")}>
                Duplicate
              </MenuItem>
              <MenuItem icon={<MagicWand size={16} weight="regular" />} onClick={() => run(step.id, "generate")}>
                Generate from image
              </MenuItem>
              <MenuItem
                icon={<CaretLeft size={16} weight="regular" />}
                disabled={index === 0}
                disabledReason="Already the first step"
                onClick={() => run(step.id, "left")}
              >
                Move left
              </MenuItem>
              <MenuItem
                icon={<CaretRight size={16} weight="regular" />}
                disabled={index === doc.steps.length - 1}
                disabledReason="Already the last step"
                onClick={() => run(step.id, "right")}
              >
                Move right
              </MenuItem>
              <MenuItem
                icon={<Trash size={16} weight="regular" />}
                tone="danger"
                disabled={doc.steps.length <= 1}
                disabledReason="A popup needs at least one step"
                onClick={() => run(step.id, "delete")}
              >
                Delete
              </MenuItem>
            </Menu>
          ) : null}
        </div>
      ))}
      <IconButton label="Add step" title="Add step" onClick={onAdd}>
        <Plus size={20} weight="regular" />
      </IconButton>
    </nav>
  );
}

function LayerList({
  doc,
  stepId,
  selectedId,
  hoveredId,
  copiedStyle,
  onSelect,
  onHover,
  onChange,
  onCopyStyle,
  onInsert,
}: {
  doc: PopupDocument;
  stepId: string;
  selectedId: string | null;
  hoveredId: string | null;
  copiedStyle: ElementNode["style"] | null;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  onChange: (doc: PopupDocument) => void;
  onCopyStyle: (style: ElementNode["style"]) => void;
  onInsert: (id: string) => void;
}) {
  const rows = layerRows(doc, stepId);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ id: string; where: "before" | "after" | "child" } | null>(null);

  const applyDrop = (target: LayerRow, where: "before" | "after" | "child") => {
    if (!dragId || dragId === target.id) return;
    if (where === "child") {
      const parent = findInDocument(doc, target.id);
      onChange(moveTo(doc, dragId, target.id, parent?.children?.length ?? 0));
      return;
    }
    const loc = findParentInDocument(doc, target.id);
    if (!loc) return;
    const index = where === "before" ? loc.index : loc.index + 1;
    onChange(moveTo(doc, dragId, loc.parent.id, index));
  };

  const run = (id: string, intent: string) => {
    const ids = makeIdFactory(doc);
    const node = findInDocument(doc, id);
    if (!node) return;
    if (intent === "rename") {
      setRenamingId(id);
      setMenuId(null);
      return;
    }
    if (intent === "duplicate") onChange(duplicateElement(doc, id, ids));
    if (intent === "delete") onChange(removeElement(doc, id));
    if (intent === "wrap") onChange(wrapInContainer(doc, id, ids));
    if (intent === "copy") onCopyStyle(node.style);
    if (intent === "paste" && copiedStyle) onChange(setElementStyle(doc, id, copiedStyle));
    if (intent === "up") onChange(moveSibling(doc, id, "up"));
    if (intent === "down") onChange(moveSibling(doc, id, "down"));
    if (intent === "hide-mobile") onChange(toggleHidden(doc, id, "mobile"));
    if (intent === "hide-desktop") onChange(toggleHidden(doc, id, "desktop"));
    setMenuId(null);
  };

  const renderRow = (row: LayerRow) => {
    const hidden = findInDocument(doc, row.id)?.visibility;
    const ids = rows.map((item) => item.id);
    return (
      <LayerRowView
        key={row.id}
        depth={row.depth}
        selected={row.id === selectedId}
        hovered={row.id === hoveredId}
        dropWhere={drop?.id === row.id ? drop.where : null}
        icon={<ElementIcon type={row.type} />}
        label={`${row.name}${hidden?.mobile === false ? " · off mobile" : ""}${hidden?.desktop === false ? " · off desktop" : ""}`}
        typeLabel={
          row.name.replaceAll("_", " ").toLowerCase() === row.type.replaceAll("_", " ")
            ? ""
            : row.type.replaceAll("_", " ")
        }
        draggable
        onSelect={() => onSelect(row.id)}
        onHover={() => onHover(row.id)}
        onLeave={() => onHover(null)}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          event.preventDefault();
          const index = ids.indexOf(row.id);
          const next = event.key === "ArrowDown" ? ids[index + 1] : ids[index - 1];
          if (next) onSelect(next);
        }}
        onDragStart={() => setDragId(row.id)}
        onDragEnd={() => {
          setDragId(null);
          setDrop(null);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          const rect = event.currentTarget.getBoundingClientRect();
          const y = event.clientY - rect.top;
          const where = y < rect.height * 0.25 ? "before" : y > rect.height * 0.75 ? "after" : "child";
          setDrop({ id: row.id, where });
        }}
        onDrop={(event) => {
          event.preventDefault();
          const rect = event.currentTarget.getBoundingClientRect();
          const y = event.clientY - rect.top;
          const where = y < rect.height * 0.25 ? "before" : y > rect.height * 0.75 ? "after" : "child";
          applyDrop(row, where);
          setDragId(null);
          setDrop(null);
        }}
        trailing={
          <>
            {renamingId === row.id ? (
              <input
                autoFocus // eslint-disable-line jsx-a11y/no-autofocus -- inline rename
                defaultValue={row.name}
                aria-label="Name"
                onClick={(event) => event.stopPropagation()}
                onBlur={(event) => {
                  onChange(renameElement(doc, row.id, event.target.value));
                  setRenamingId(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") (event.target as HTMLInputElement).blur();
                }}
              />
            ) : null}
            <IconButton
              size="sm"
              label={`Insert inside ${row.name}`}
              onClick={(event) => {
                event.stopPropagation();
                onInsert(row.id);
              }}
            >
              <Plus size={16} weight="regular" />
            </IconButton>
            <IconButton
              size="sm"
              label={`Layer menu for ${row.name}`}
              active={menuId === row.id}
              onClick={(event) => {
                event.stopPropagation();
                setMenuId(menuId === row.id ? null : row.id);
              }}
            >
              <DotsThree size={16} weight="regular" />
            </IconButton>
            {menuId === row.id ? (
              <Menu label={`${row.name} actions`} onClose={() => setMenuId(null)}>
                <MenuItem icon={<PencilSimple size={16} weight="regular" />} onClick={() => run(row.id, "rename")}>
                  Rename
                </MenuItem>
                <MenuItem icon={<Copy size={16} weight="regular" />} onClick={() => run(row.id, "duplicate")}>
                  Duplicate
                </MenuItem>
                <MenuItem icon={<SelectionPlus size={16} weight="regular" />} onClick={() => run(row.id, "wrap")}>
                  Wrap in container
                </MenuItem>
                <MenuItem icon={<Palette size={16} weight="regular" />} onClick={() => run(row.id, "copy")}>
                  Copy style
                </MenuItem>
                <MenuItem
                  icon={<ClipboardText size={16} weight="regular" />}
                  disabled={!copiedStyle}
                  disabledReason="Copy a style first"
                  onClick={() => run(row.id, "paste")}
                >
                  Paste style
                </MenuItem>
                <MenuItem icon={<ArrowUp size={16} weight="regular" />} onClick={() => run(row.id, "up")}>
                  Move up
                </MenuItem>
                <MenuItem icon={<ArrowDown size={16} weight="regular" />} onClick={() => run(row.id, "down")}>
                  Move down
                </MenuItem>
                <MenuItem
                  icon={<DeviceMobileSlash size={16} weight="regular" />}
                  onClick={() => run(row.id, "hide-mobile")}
                >
                  {hidden?.mobile === false ? "Show on mobile" : "Hide on mobile"}
                </MenuItem>
                <MenuItem icon={<EyeSlash size={16} weight="regular" />} onClick={() => run(row.id, "hide-desktop")}>
                  {hidden?.desktop === false ? "Show on desktop" : "Hide on desktop"}
                </MenuItem>
                <MenuItem icon={<Trash size={16} weight="regular" />} tone="danger" onClick={() => run(row.id, "delete")}>
                  Delete
                </MenuItem>
              </Menu>
            ) : null}
          </>
        }
      />
    );
  };

  return (
    <div role="tree" aria-label="Layers" className="ep-editor__layers">
      <p className="ep-editor__layers-group">Template used in all steps</p>
      {rows.filter((row) => row.region === "shell").map(renderRow)}
      <p className="ep-editor__layers-group">Content unique to this step</p>
      {rows.filter((row) => row.region === "step").map(renderRow)}
    </div>
  );
}

async function paletteFromFile(file: File): Promise<string[]> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const width = Math.min(64, bitmap.width);
  const height = Math.min(64, bitmap.height);
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return [];
  ctx.drawImage(bitmap, 0, 0, width, height);
  const pixels = ctx.getImageData(0, 0, width, height).data;
  return extractPalette(pixels);
}

function formatSaved(iso: string): string {
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return "";
  const mins = Math.max(0, Math.round((Date.now() - then) / 60000));
  if (mins < 1) return "just now";
  if (mins === 1) return "1m ago";
  return `${mins}m ago`;
}

const EDITOR_CSS = `
.ep-editor {
  height:100vh; height:100dvh; overflow:hidden; display:flex; flex-direction:column; background:var(--ep-paper); color:var(--ep-ink);
  font-family: var(--ep-font); font-size: 13px; font-weight: 450; line-height: 1.5;
  letter-spacing: 0;
}
/* Three groups: the document on the left, view controls centred, actions right. */
.ep-editor__bar {
  display:grid; grid-template-columns: minmax(0,1fr) auto minmax(0,1fr); gap:12px; align-items:center;
  height:48px; padding:0 12px; flex:none;
  border-bottom:1px solid var(--ep-hairline); background:var(--ep-paper);
}
.ep-editor__bar-doc { display:flex; flex-direction:column; justify-content:center; min-width:0; }
.ep-editor__bar-view { display:flex; align-items:center; gap:8px; justify-self:center; }
.ep-editor__bar-actions { display:flex; align-items:center; gap:8px; justify-self:end; }
.ep-editor__name { display:block; min-width:0; }
.ep-editor__name .ep-ui-input {
  width:100%; font-family: var(--ep-font); font-size: 18px; font-weight: 600; line-height: 1.25;
  letter-spacing: -0.2px; border:1px solid transparent; background:transparent; color:var(--ep-ink);
  height:24px; padding:0 4px; margin-left:-4px;
}
.ep-editor__name .ep-ui-input:hover { border-color: var(--ep-hairline); }
.ep-editor__name .ep-ui-input:focus { box-shadow: none; border-color: var(--ep-select); }
.ep-editor__save-state {
  display:flex; align-items:center; gap:6px; margin:0; padding-left:4px;
  font-size:11px; font-weight:450; letter-spacing:0.1px; line-height:1.4; color:var(--ep-muted);
}
.ep-editor__save-dot {
  width:6px; height:6px; flex:none; border-radius: var(--ep-radius-full); background: var(--ep-muted);
}
.ep-editor__save-state[data-state="saved"] .ep-editor__save-dot { background: var(--ep-ok); }
.ep-editor__save-state[data-state="dirty"] .ep-editor__save-dot { background: var(--ep-warn); }
.ep-editor__zoom { position:relative; display:flex; }
.ep-editor__zoom-value {
  display:flex; align-items:center; gap:4px; height:24px; min-width:56px; justify-content:center;
  padding:0 6px; border:0; border-radius: var(--ep-radius-sm); background:transparent;
  color: var(--ep-ink); font-family: var(--ep-font-mono); font-size:11px; cursor:pointer;
}
.ep-editor__zoom-value:hover { background: var(--ep-panel); }
.ep-editor__zoom-value:focus-visible { outline: 2px solid var(--ep-select); outline-offset: 2px; }
.ep-editor__muted { color: var(--ep-muted); font-size: 12px; font-weight: 550; letter-spacing: 0.1px; }
.ep-editor__panel { display:flex; flex-direction:column; gap:12px; padding:12px; }
.ep-editor__help { margin:0; font-size:12px; line-height:1.5; color: var(--ep-muted); }
.ep-editor__status {
  margin:0; padding-right:4px; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;
  font-size:11px; font-weight:450; letter-spacing:0.1px; color:var(--ep-muted);
}
.ep-editor__color-head {
  display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:8px;
}
.ep-editor__color-head .ep-ui-btn { height:28px; padding:0 8px; }
.ep-editor__caption { color: var(--ep-muted); font-size: 11px; font-weight: 450; letter-spacing: 0.1px; line-height: 1.4; }
.ep-editor__grow { flex:1; }
.ep-editor__body { flex:1; display:grid; grid-template-columns: 280px 1fr 300px; min-height:0; }
.ep-editor__stage { display:flex; flex-direction:column; min-width:0; min-height:0; background:var(--ep-canvas); }
.ep-editor__steps {
  display:flex; align-items:center; gap:6px; height:40px; padding:0 12px;
  border-bottom:1px solid var(--ep-hairline); overflow:auto; background:var(--ep-paper);
}
.ep-editor__step-wrap { position:relative; display:flex; align-items:center; gap:2px; }
.ep-editor__step-wrap .ep-ui-step input { font:inherit; width:110px; border:0; background:transparent; color:inherit; }
.ep-editor__step-menu { opacity:0; transition: opacity var(--ep-dur-fast) var(--ep-ease); }
.ep-editor__step-wrap:hover .ep-editor__step-menu,
.ep-editor__step-wrap:focus-within .ep-editor__step-menu,
.ep-editor__step-menu.is-on { opacity:1; }
.ep-editor__rail { display:flex; flex-direction:column; min-height:0; background: var(--ep-paper); border-right:1px solid var(--ep-hairline); overflow:hidden; }
.ep-editor__rail + .ep-editor__stage + .ep-editor__rail { border-right:0; border-left:1px solid var(--ep-hairline); }
.ep-editor__rail-scroll { flex:1; min-height:0; overflow:auto; overscroll-behavior:contain; }
/* Underline tabs: four labels fit a 300px rail and the chrome stays quiet (SPEC 10.1). */
.ep-editor__tabs {
  display:flex; gap:2px; flex:none; flex-wrap:nowrap; overflow:auto; margin:0; padding:0 8px;
  border-bottom:1px solid var(--ep-hairline);
}
.ep-editor__tabs button, .ep-editor__tab {
  position:relative; flex:none; height:36px; padding:0 8px; border:0; background:transparent;
  color: var(--ep-muted); font-family: var(--ep-font);
  font-size: 12px; font-weight: 550; letter-spacing: 0.1px; cursor: pointer;
  transition: color var(--ep-dur-fast) var(--ep-ease);
}
.ep-editor__tabs button:hover:not(.is-on), .ep-editor__tab:hover:not(.is-on) { color: var(--ep-ink-2); }
.ep-editor__tabs button:focus-visible, .ep-editor__tab:focus-visible {
  outline: 2px solid var(--ep-select); outline-offset: -2px; border-radius: var(--ep-radius-sm);
}
.ep-editor__tabs button.is-on, .ep-editor__tab.is-on { color: var(--ep-ink); }
.ep-editor__tabs button.is-on::after, .ep-editor__tab.is-on::after {
  content:""; position:absolute; left:8px; right:8px; bottom:-1px; height:2px; background: var(--ep-ink);
}
.ep-editor__layers { padding-bottom:8px; }
.ep-editor__layers-group {
  margin:0; padding:12px 12px 4px; font-size:11px; font-weight:450; letter-spacing:0.1px; color:var(--ep-muted);
}
.ep-editor__canvas {
  position:relative; flex:1; min-height:0; background: var(--ep-canvas); display:block;
  overflow:hidden; cursor:grab; overscroll-behavior:contain; touch-action:none;
}
.ep-editor__canvas.is-panning, .ep-editor__canvas:active { cursor:grabbing; }
.ep-editor__pan-shield { position:absolute; inset:0; z-index:20; touch-action:none; cursor:inherit; }
.ep-editor__pan-shield.is-passing { pointer-events:none; }
.ep-editor__board { display:flex; gap:32px; align-items:flex-start; min-width:max-content; min-height:max-content; padding:48px; transform-origin:0 0; will-change:transform; }
.ep-editor__flow-step {
  display:flex; flex-direction:column; gap:8px; padding:12px; border:1px solid transparent;
  border-radius: var(--ep-radius-lg); cursor:pointer;
}
.ep-editor__flow-step:hover { background: color-mix(in srgb, var(--ep-white) 40%, transparent); }
.ep-editor__flow-step.is-current {
  border-color: var(--ep-select); box-shadow: 0 0 0 2px color-mix(in srgb, var(--ep-select) 20%, transparent);
}
.ep-editor__flow-label { margin:0; font-size:12px; font-weight:550; letter-spacing:0.1px; color:var(--ep-ink); }
.ep-editor__flow-screens { display:flex; flex-direction:column; gap:16px; }
.ep-editor__device header {
  display:flex; gap:6px; align-items:center; height:24px; margin-bottom:8px;
  font-size:11px; font-weight:450; letter-spacing:0.1px; color:var(--ep-muted);
}
.ep-editor__device header .ep-ui-iconbtn { margin-left:auto; }
.ep-editor__frame-clip {
  overflow:hidden; background:var(--ep-white); box-shadow: var(--ep-shadow-md);
  border: 1px solid var(--ep-hairline); border-radius: var(--ep-radius-md);
}
.ep-editor__frame { position:relative; background:var(--ep-white); overflow:hidden; border:0; display:block; }
.ep-editor__history {
  list-style: none; padding: 0; margin: 0;
  max-height: calc(5 * 44px); overflow: auto; overscroll-behavior: contain;
}
.ep-editor__history li {
  display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; align-items: center;
  min-height: 44px; padding: 4px; border-radius: var(--ep-radius-sm);
  font-size: 12px; color: var(--ep-ink-2);
}
.ep-editor__history li:hover { background: var(--ep-panel); }
.ep-editor__history-meta { display:flex; flex-direction:column; gap:2px; min-width:0; }
.ep-editor__history-note {
  font-size: 11px; color: var(--ep-muted); overflow:hidden; text-overflow:ellipsis; white-space:nowrap;
}
.ep-editor__props { display:flex; flex-direction:column; gap:16px; }
.ep-editor__card {
  display:flex; flex-direction:column; gap:12px; padding:12px;
  border:1px solid var(--ep-hairline); border-radius: var(--ep-radius-md); background: var(--ep-white);
}
.ep-editor__len { display:flex; align-items:center; gap:8px; }
.ep-editor__len .ep-ui-input { flex:1; min-width:0; }
.ep-editor__len .ep-ui-select { width:88px; flex:0 0 88px; }
.ep-editor__props label, .ep-editor__rail label {
  display:flex; flex-direction:column; gap:4px; font-size:12px; font-weight:550; letter-spacing:0.1px; color:var(--ep-ink);
}
.ep-editor__check,
.ep-editor__props label:has(> input[type="checkbox"]),
.ep-editor__rail label:has(> input[type="checkbox"]) {
  flex-direction:row; align-items:center; gap:8px; font-weight:450;
}
.ep-editor__props input:not([type="checkbox"]), .ep-editor__props select, .ep-editor__rail label input:not([type="checkbox"]), .ep-editor__rail label select {
  height:28px; border-radius: var(--ep-radius-sm); background: var(--ep-panel);
  border: 1px solid var(--ep-hairline); color: var(--ep-ink); font-family: var(--ep-font);
  font-size: 13px; font-weight: 450; padding: 0 12px;
}
.ep-editor__props input[type="checkbox"], .ep-editor__rail label input[type="checkbox"] {
  width:16px; height:16px; min-width:16px; min-height:16px; margin:0; padding:0; flex:none;
  accent-color: var(--ep-accent); background: var(--ep-paper);
  border: 1px solid var(--ep-hairline); border-radius: var(--ep-radius-sm); box-shadow: none;
}
.ep-editor__props input:not([type="checkbox"]):focus, .ep-editor__props select:focus, .ep-editor__rail label input:not([type="checkbox"]):focus, .ep-editor__rail label select:focus {
  outline: none; border-color: var(--ep-select);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--ep-select) 20%, transparent);
}
.ep-editor__section-b { display:flex; flex-direction:column; gap:6px; padding:8px 0; }
.ep-editor__section-b label { display:flex; gap:6px; align-items:center; flex-wrap:wrap; }
.ep-editor__nine { display:grid; grid-template-columns:repeat(3,16px); gap:4px; }
.ep-editor__nine button { width:16px; height:16px; padding:0; }
.ep-editor__layer input { font:inherit; width:100px; }
.ep-editor__modal-layer {
  position:fixed; inset:0; z-index:40; display:flex; align-items:flex-start; justify-content:center;
  padding:48px 16px 24px; overflow:hidden;
}
.ep-editor__modal-scrim {
  position:absolute; inset:0; border:0; padding:0; margin:0;
  background: rgba(23,21,15,.10); cursor:default;
}
.ep-editor__modal {
  position:relative; z-index:1; width:min(420px, 100%); max-height:100%; display:flex; flex-direction:column; overflow:hidden;
  background:var(--ep-white); border:1px solid var(--ep-hairline); border-radius:var(--ep-radius-lg);
  box-shadow: var(--ep-shadow-lg);
}
.ep-editor__modal-search {
  display:flex; align-items:center; gap:8px; flex:none; margin:12px 12px 0; padding:0 10px;
  height:32px; border-radius: var(--ep-radius-sm); background: var(--ep-panel);
  border: 1px solid var(--ep-hairline); color: var(--ep-muted);
}
.ep-editor__modal-search .ep-ui-input {
  flex:1; min-width:0; height:30px; padding:0; border:0; background:transparent; box-shadow:none;
}
.ep-editor__modal-search .ep-ui-input:focus { box-shadow:none; border-color:transparent; }
.ep-editor__modal-search:focus-within {
  border-color: var(--ep-select);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--ep-select) 20%, transparent);
}
.ep-editor__modal-body {
  flex:1; min-height:0; overflow:auto; overscroll-behavior:contain; padding:8px 8px 12px;
}
.ep-editor__modal-body h2 { margin: 8px 8px 4px; font-size: 12px; font-weight: 550; letter-spacing: 0.1px; color: var(--ep-muted); }
.ep-editor__modal-body p { margin: 8px; font-size: 13px; line-height: 1.5; }
.ep-editor__modal-group + .ep-editor__modal-group { margin-top: 4px; border-top: 1px solid var(--ep-hairline); }
.ep-editor__modal-body button {
  display:flex; align-items:center; gap:8px; width:100%; height:28px; border:0; border-radius: var(--ep-radius-sm);
  background: transparent; color: var(--ep-ink); font-family: var(--ep-font);
  font-size: 13px; text-align:left; padding: 0 8px; cursor: pointer;
}
.ep-editor__modal-body button:hover { background: var(--ep-panel); }
.ep-editor__modal-body button:focus-visible { outline: 2px solid var(--ep-select); outline-offset: -2px; }
.ep-editor__modal-row svg { flex:none; color: var(--ep-muted); }
.ep-editor__modal-row-label { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.ep-editor__modal-row-key { flex:none; font-family: var(--ep-font-mono); font-size:11px; color: var(--ep-muted); }
.ep-editor__modal-body .ep-ui-btn { width:auto; display:inline-flex; margin: 8px; }
.ep-editor__modal-body .ep-ui-empty .ep-ui-btn { margin: 0; }
.ep-editor__modal-body input[type="file"] {
  display:block; width:auto; height:auto; margin:8px; font-size:12px; color: var(--ep-ink-2);
}
.ep-editor__import-banner {
  display:flex; gap:8px; align-items:center;
  padding:8px 12px; border-bottom:1px solid var(--ep-hairline); background: var(--ep-paper);
  font-size: 12px; color: var(--ep-ink-2);
}
.ep-editor__import-banner svg { flex:none; color: var(--ep-muted); }
.ep-editor__import-banner p { margin:0; flex:1; min-width:0; line-height:1.4; }
`;
