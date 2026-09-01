import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useFetcher, useLoaderData } from "react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { renderPopup } from "@email-popup/renderer";
import { documentCollectsPhone, validatePopupDocument, type ElementNode, type ElementType, type PopupDocument } from "@email-popup/schema";
import {
  Button,
  EmptyState,
  ErrorText,
  Field,
  LayerRow as LayerRowView,
  Menu,
  MenuItem,
  PanelSection,
  SaveFailedBar,
  Select,
  StepTab,
  TextInput,
  Toolbar,
  themeTextContrastWarnings,
} from "@email-popup/editor-ui";
import "@email-popup/editor-ui/tokens.css";
import "@email-popup/editor-ui/components.css";
import { Moon, Sun } from "@phosphor-icons/react";
import { EditorProperties } from "../components/editor-properties";
import { requireEditorSession } from "../lib/editor-auth.server";
import { EditorTriggers } from "../components/editor-triggers";
import { getCampaign, updateCampaign } from "../lib/campaigns.server";
import { getShopById } from "../lib/shop.server";
import { parseLegalSettings, smsPublishBlocked } from "../lib/compliance";
import { campaignTriggers, parseTriggers } from "../lib/triggers";
import { KLAVIYO_LIST_HELP } from "../lib/klaviyo-sync";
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
import { generateStepFromImage, screenshotImportQuota } from "../lib/screenshot-import.server";
import {
  duplicateElement,
  elementLabel,
  findInDocument,
  findParentInDocument,
  INSERT_GROUPS,
  INSERT_SHORTCUTS,
  insertionIndexAlongAxis,
  insertElement,
  isTextElement,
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
  type LayerRow,
  type ZoomMode,
} from "../lib/editor-tree";
import { flowFitScale, flowViewports, type FlowFrames } from "../lib/editor-flow";
import {
  editorDocumentForVariant,
  getVariant,
  latestRevisionAt,
  listVariantRevisions,
  publishVariantDocument,
  restoreVariantRevision,
  saveVariantRevision,
} from "../lib/variants.server";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const variantId = String(params.variantId || "");
  const session = requireEditorSession(request, variantId);
  const variant = await getVariant(session.shopId, variantId);
  if (!variant) throw new Response("Not found", { status: 404 });
  const document = await editorDocumentForVariant(variant.document, variant.id);
  const campaign = await getCampaign(session.shopId, variant.campaign_id);
  const savedAt = await latestRevisionAt(variant.id);
  const revisions = await listVariantRevisions(variant.id);
  const quota = await screenshotImportQuota(session.shopId);
  return {
    variantId: variant.id,
    name: document.name,
    document,
    savedAt,
    revisions,
    userId: session.userId,
    campaignId: variant.campaign_id,
    triggers: campaign ? campaignTriggers(campaign) : [],
    importRemaining: quota.remaining,
  };
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const variantId = String(params.variantId || "");
  const session = requireEditorSession(request, variantId);
  const variant = await getVariant(session.shopId, variantId);
  if (!variant) throw new Response("Not found", { status: 404 });
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    if (String(form.get("intent")) !== "generateFromImage") {
      return { error: "Unknown import intent." };
    }
    const working = await editorDocumentForVariant(variant.document, variant.id);
    const file = form.get("file");
    const hash = String(form.get("hash") || "");
    let hints: { palette?: string[]; notes?: string } | undefined;
    try {
      const raw = String(form.get("hints") || "");
      hints = raw ? (JSON.parse(raw) as { palette?: string[]; notes?: string }) : undefined;
    } catch {
      hints = undefined;
    }
    const result = await generateStepFromImage({
      shopId: session.shopId,
      bytes: file instanceof File ? new Uint8Array(await file.arrayBuffer()) : undefined,
      mime: file instanceof File ? file.type : "image/png",
      filename: file instanceof File ? file.name : "import.png",
      hash: hash || undefined,
      theme: working.theme,
      hints,
      force: String(form.get("force")) === "1",
    });
    if (!result.ok) return { error: result.error, remaining: result.remaining };
    return { ok: true, import: result };
  }
  const body = (await request.json()) as {
    intent?: string;
    document?: unknown;
    name?: string;
    revisionId?: string;
    triggers?: unknown;
  };
  if (body.intent === "triggers") {
    await updateCampaign(session.shopId, variant.campaign_id, {
      triggers: parseTriggers(body.triggers),
    });
    return { ok: true, triggers: parseTriggers(body.triggers) };
  }
  if (body.intent === "restore" && typeof body.revisionId === "string") {
    const restored = await restoreVariantRevision({
      shopId: session.shopId,
      variantId: variant.id,
      revisionId: body.revisionId,
      createdBy: session.userId,
    });
    return {
      ok: true,
      savedAt: restored.createdAt,
      document: restored.document,
      revisions: await listVariantRevisions(variant.id),
    };
  }
  const parsed = validatePopupDocument(body.document);
  if (!parsed.ok) return { error: parsed.errors.join("; "), kind: "block" as const };
  const document = {
    ...parsed.document,
    name: typeof body.name === "string" && body.name.trim() ? body.name.trim() : parsed.document.name,
  };
  const persist =
    body.intent === "publish"
      ? publishVariantDocument
      : saveVariantRevision;
  if (body.intent === "publish") {
    const shop = await getShopById(session.shopId);
    if (shop && documentCollectsPhone(document)) {
      const blocked = smsPublishBlocked(parseLegalSettings(shop.settings));
      if (blocked) return { error: blocked, kind: "block" as const };
    }
  }
  const saved = await persist({
    shopId: session.shopId,
    variantId: variant.id,
    document,
    createdBy: session.userId,
  });
  return {
    ok: true,
    savedAt: saved.createdAt,
    revisions: await listVariantRevisions(variant.id),
  };
};

export default function EditorShell() {
  const data = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const importFetcher = useFetcher<typeof action>();
  const [name, setName] = useState(data.name);
  const [doc, setDoc] = useState<PopupDocument>(data.document);
  const [leftTab, setLeftTab] = useState<"theme" | "layers">("layers");
  const [rightTab, setRightTab] = useState<"properties" | "triggers" | "integration" | "embed">(
    "properties",
  );
  const [stepId, setStepId] = useState(data.document.steps[0]?.id ?? "");
  const [history, setHistory] = useState<PopupDocument[]>([data.document]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [zoom, setZoom] = useState<ZoomMode>("fit");
  const [frames, setFrames] = useState<FlowFrames>("mobile");
  const [playNonce, setPlayNonce] = useState(0);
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
  const skipAutosave = useRef(true);
  const docRef = useRef(doc);
  docRef.current = doc;
  const importMode = useRef<"insert" | "replace">("insert");
  const replaceStepId = useRef<string | null>(null);
  const paletteRef = useRef<string[]>([]);
  const appliedImport = useRef<string | null>(null);
  const revisions =
    (fetcher.data && "revisions" in fetcher.data && fetcher.data.revisions) || data.revisions;

  useEffect(() => {
    if (fetcher.data && "document" in fetcher.data && fetcher.data.document) {
      skipAutosave.current = true;
      setDoc(fetcher.data.document);
      setName(fetcher.data.document.name);
      setHistory([fetcher.data.document]);
      setHistoryIndex(0);
    }
  }, [fetcher.data]);

  const savedLabel = useMemo(() => {
    if (fetcher.state !== "idle") return "Saving…";
    const at = (fetcher.data && "savedAt" in fetcher.data && fetcher.data.savedAt) || data.savedAt;
    if (!at) return "Not saved yet";
    return `Last saved ${formatSaved(at)}`;
  }, [fetcher.state, fetcher.data, data.savedAt]);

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

  useEffect(() => {
    const node = canvasRef.current?.querySelector(`[data-flow-step="${CSS.escape(stepId)}"]`);
    node?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [stepId]);

  useEffect(() => {
    if (skipAutosave.current) {
      skipAutosave.current = false;
      return;
    }
    const handle = window.setTimeout(() => {
      fetcher.submit(JSON.stringify({ document: doc, name }), {
        method: "post",
        encType: "application/json",
      });
    }, 800);
    return () => window.clearTimeout(handle);
  }, [doc, name]);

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

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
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
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="ep-editor" data-theme={theme}>
      {editorError && editorErrorKind === "block" ? <ErrorText>{editorError}</ErrorText> : null}
      {editorError && editorErrorKind === "save" ? (
        <SaveFailedBar
          message={editorError}
          onRetry={() =>
            fetcher.submit(JSON.stringify({ document: doc, name }), {
              method: "post",
              encType: "application/json",
            })
          }
        />
      ) : null}
      <header className="ep-editor__bar">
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
        <span className="ep-editor__muted">{savedLabel}</span>
        <label className="ep-editor__muted">
          Device
          <Select
            value={frames}
            onChange={(event) => setFrames(event.target.value as FlowFrames)}
          >
            <option value="both">Mobile · Desktop</option>
            <option value="mobile">Mobile</option>
            <option value="desktop">Desktop</option>
          </Select>
        </label>
        <label className="ep-editor__muted">
          Zoom
          <Select value={zoom} onChange={(event) => setZoom(event.target.value as ZoomMode)}>
            <option value="fit">fit</option>
            <option value="50">50%</option>
            <option value="100">100%</option>
            <option value="150">150%</option>
          </Select>
        </label>
        <Button variant="ghost" onClick={() => setPlayNonce((value) => value + 1)}>
          Play animations
        </Button>
        <Button variant="ghost" onClick={undo} disabled={historyIndex <= 0} disabledReason="Nothing to undo">
          Undo
        </Button>
        <Button
          variant="ghost"
          onClick={redo}
          disabled={historyIndex >= history.length - 1}
          disabledReason="Nothing to redo"
        >
          Redo
        </Button>
        <span className="ep-editor__grow" />
        <Button
          variant="ghost"
          onClick={() =>
            setTheme((value) => {
              const next = value === "light" ? "dark" : "light";
              window.localStorage.setItem("ep-editor-theme", next);
              return next;
            })
          }
          title={theme === "light" ? "Dark" : "Light"}
        >
          {theme === "light" ? <Moon size={20} weight="regular" /> : <Sun size={20} weight="regular" />}
        </Button>
        <Button
          variant="secondary"
          onClick={() =>
            fetcher.submit(JSON.stringify({ document: doc, name }), {
              method: "post",
              encType: "application/json",
            })
          }
        >
          Save
        </Button>
        <Button
          variant="primary"
          onClick={() =>
            fetcher.submit(JSON.stringify({ intent: "publish", document: doc, name }), {
              method: "post",
              encType: "application/json",
            })
          }
        >
          Publish
        </Button>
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
          {leftTab === "theme" ? (
            <>
              <p className="ep-editor__muted">Colors, fonts, radius, text styles, button styles, input and card styles.</p>
              <PanelSection title="Colors" defaultOpen>
                {Object.entries(doc.theme.colors).map(([key, value]) => (
                  <Field key={key} label={key}>
                    <TextInput
                      value={value}
                      onChange={(event) =>
                        pushDoc({
                          ...doc,
                          theme: {
                            ...doc.theme,
                            colors: { ...doc.theme.colors, [key]: event.currentTarget.value },
                          },
                        })
                      }
                    />
                  </Field>
                ))}
                {themeTextContrastWarnings(doc.theme.colors).map((warning) => (
                  <ErrorText key={warning.pair}>{warning.message}</ErrorText>
                ))}
              </PanelSection>
            </>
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
          <h2 className="ep-editor__muted">Version history</h2>
          <ul className="ep-editor__history">
            {revisions.map((row) => (
              <li key={row.id}>
                <span>{formatSaved(row.created_at)}</span>
                {row.label ? <span> · {row.label}</span> : null}
                <button
                  type="button"
                  onClick={() =>
                    fetcher.submit(
                      JSON.stringify({ intent: "restore", revisionId: row.id }),
                      { method: "post", encType: "application/json" },
                    )
                  }
                >
                  Restore
                </button>
              </li>
            ))}
          </ul>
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
          <p className="ep-editor__flow-hint">
            Screens in visitor order. Click a screen to edit it. When the popup opens is Triggers, not a
            screen.
          </p>
          <main className="ep-editor__canvas" ref={canvasRef}>
            <div className="ep-editor__board">
              {doc.steps.map((step) => (
                <article
                  key={step.id}
                  data-flow-step={step.id}
                  className={["ep-editor__flow-step", step.id === stepId ? "is-current" : ""]
                    .filter(Boolean)
                    .join(" ")}
                  onClick={() => {
                    setStepId(step.id);
                    if (step.id !== stepId) setSelectedId(null);
                  }}
                >
                  <h2 className="ep-editor__flow-label">{step.name}</h2>
                  <div className="ep-editor__flow-screens">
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
                        selectedId={step.id === stepId ? selectedId : null}
                        hoveredId={step.id === stepId ? hoveredId : null}
                        zoom={zoomFactor(zoom, fitScale)}
                        playNonce={playNonce}
                        onActivate={() => {
                          setStepId(step.id);
                        }}
                        onSelect={(id) => {
                          setStepId(step.id);
                          setSelectedId(id);
                        }}
                        onHover={(id) => {
                          if (step.id === stepId) setHoveredId(id);
                        }}
                        onEditText={(id, content) => pushDoc(setElementContent(doc, id, content))}
                        onMove={(id, index) => pushDoc(moveAmongSiblings(doc, id, index))}
                      />
                    ))}
                  </div>
                </article>
              ))}
            </div>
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
          {rightTab === "properties" ? (
            selectedId && findInDocument(doc, selectedId) ? (
              <EditorProperties
                doc={doc}
                node={findInDocument(doc, selectedId)!}
                onChange={pushDoc}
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
                (fetcher.data && "triggers" in fetcher.data && fetcher.data.triggers) || data.triggers
              }
              onSave={(triggers) =>
                fetcher.submit(JSON.stringify({ intent: "triggers", triggers }), {
                  method: "post",
                  encType: "application/json",
                })
              }
            />
          ) : rightTab === "integration" ? (
            <div className="ep-editor__muted">
              <p>{KLAVIYO_LIST_HELP}</p>
              <p>Leave a field blank to use the shop Klaviyo lists.</p>
              <label>
                Email list id
                <input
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
              </label>
              <label>
                SMS list id
                <input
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
              </label>
            </div>
          ) : (
            <p className="ep-editor__muted">
              Theme app embed.
            </p>
          )}
        </aside>
      </div>
      <Toolbar>
        <Button variant={insertTool === "select" ? "secondary" : "ghost"} onClick={() => setInsertTool("select")}>
          select
        </Button>
        {(
          [
            ["image", "image"],
            ["heading1", "H1"],
            ["heading2", "H2"],
            ["text", "T"],
            ["button", "button"],
            ["container", "box"],
            ["game", "game"],
          ] as const
        ).map(([type, label]) => (
          <Button
            key={type}
            variant={insertTool === type ? "secondary" : "ghost"}
            onClick={() => {
              setInsertTool(type);
              insertType(type);
            }}
          >
            {label}
          </Button>
        ))}
        <Button variant="ghost" onClick={() => setInsertOpen(true)} aria-label="More elements">
          ⋯
        </Button>
      </Toolbar>
      {insertOpen ? (
        <div className="ep-editor__modal" role="dialog" aria-label="Add element">
          <input
            autoFocus
            placeholder="Search"
            value={insertQuery}
            onChange={(event) => setInsertQuery(event.target.value)}
          />
          {INSERT_GROUPS.map((group) => {
            const items = group.items.filter((item) =>
              item.label.toLowerCase().includes(insertQuery.toLowerCase()) ||
              item.type.toLowerCase().includes(insertQuery.toLowerCase()),
            );
            if (!items.length) return null;
            return (
              <div key={group.group}>
                <h2 className="ep-editor__muted">{group.group}</h2>
                {items.map((item) => (
                  <button key={item.type} type="button" onClick={() => insertType(item.type)}>
                    {item.label}
                  </button>
                ))}
              </div>
            );
          })}
          <button type="button" onClick={() => setInsertOpen(false)}>
            Close
          </button>
        </div>
      ) : null}
      {stepPickerOpen ? (
        <div className="ep-editor__modal" role="dialog" aria-label="Add step">
          {STEP_TYPES.map((item) => (
            <button
              key={item.type}
              type="button"
              onClick={() => {
                const next = addStep(doc, item.type);
                const added = next.steps[next.steps.length - 1];
                pushDoc(next);
                if (added) setStepId(added.id);
                setStepPickerOpen(false);
              }}
            >
              {item.label}
            </button>
          ))}
          <button type="button" onClick={() => setStepPickerOpen(false)}>
            Close
          </button>
        </div>
      ) : null}
      {importOpen ? (
        <div className="ep-editor__modal" role="dialog" aria-label="Generate from image">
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
          <button type="button" onClick={() => setImportOpen(false)}>
            Close
          </button>
        </div>
      ) : null}
      {colourOffer ? (
        <div className="ep-editor__modal" role="dialog" aria-label="Add colours">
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
          <button type="button" onClick={() => setColourOffer(null)}>
            Not now
          </button>
        </div>
      ) : null}
      <style>{EDITOR_CSS}</style>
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
      {doc.steps.map((step) => (
        <div
          key={step.id}
          className={["ep-editor__step-wrap", drop?.id === step.id ? `is-drop-${drop.where}` : ""]
            .filter(Boolean)
            .join(" ")}
        >
          <StepTab
            active={step.id === stepId}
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
                autoFocus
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
          <Button
            variant="ghost"
            aria-label="Step menu"
            onClick={() => setMenuId(menuId === step.id ? null : step.id)}
          >
            ⋯
          </Button>
          {menuId === step.id ? (
            <Menu>
              {(
                [
                  ["rename", "Rename"],
                  ["duplicate", "Duplicate"],
                  ["generate", "Generate from image"],
                  ["delete", "Delete"],
                  ["left", "Move left"],
                  ["right", "Move right"],
                ] as const
              ).map(([intent, label]) => (
                <MenuItem key={intent} onClick={() => run(step.id, intent)}>
                  {label}
                </MenuItem>
              ))}
            </Menu>
          ) : null}
        </div>
      ))}
      <Button variant="secondary" aria-label="Add step" onClick={onAdd}>
        +
      </Button>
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
        dropWhere={drop?.id === row.id ? drop.where : null}
        label={`${row.name}${hidden?.mobile === false ? " · off mobile" : ""}${hidden?.desktop === false ? " · off desktop" : ""}`}
        typeLabel={row.type.replaceAll("_", " ")}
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
                autoFocus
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
            <Button
              variant="ghost"
              aria-label="Insert child"
              onClick={(event) => {
                event.stopPropagation();
                onInsert(row.id);
              }}
            >
              +
            </Button>
            <Button
              variant="ghost"
              aria-label="Layer menu"
              onClick={(event) => {
                event.stopPropagation();
                setMenuId(menuId === row.id ? null : row.id);
              }}
            >
              ⋯
            </Button>
            {menuId === row.id ? (
              <Menu>
                {(
                  [
                    ["rename", "Rename"],
                    ["duplicate", "Duplicate"],
                    ["delete", "Delete"],
                    ["wrap", "Wrap in container"],
                    ["copy", "Copy style"],
                    ["paste", "Paste style"],
                    ["up", "Move up"],
                    ["down", "Move down"],
                    ["hide-mobile", "Hide on mobile"],
                    ["hide-desktop", "Hide on desktop"],
                  ] as const
                ).map(([intent, label]) => (
                  <MenuItem
                    key={intent}
                    onClick={() => {
                      if (intent === "paste" && !copiedStyle) return;
                      run(row.id, intent);
                    }}
                  >
                    {label}
                  </MenuItem>
                ))}
              </Menu>
            ) : null}
          </>
        }
      />
    );
  };

  return (
    <div role="tree" aria-label="Layers">
      <p className="ep-editor__muted">Template used in all steps</p>
      {rows.filter((row) => row.region === "shell").map(renderRow)}
      <p className="ep-editor__muted">Content unique to this step</p>
      {rows.filter((row) => row.region === "step").map(renderRow)}
    </div>
  );
}

function DeviceFrame(props: {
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
  playNonce: number;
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
  };

  useEffect(() => {
    const iframe = frame.current;
    const page = iframe?.contentDocument;
    if (!page?.body) return;
    const rendered = renderPopup(props.document, {
      document: page,
      stepId: props.stepId,
      viewport: props.label === "Mobile" ? "mobile" : "desktop",
      onClose: () => {},
    });
    let overlay = page.getElementById("ep-chrome");
    if (!overlay) {
      overlay = page.createElement("div");
      overlay.id = "ep-chrome";
      page.body.appendChild(overlay);
    }
    const drag = { id: "", startX: 0, startY: 0, active: false, editing: false };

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
      chrome.current.onActivate?.();
      if (drag.active) return;
      const id = targetId(event);
      if (id) chrome.current.onSelect(id);
    };
    const onMove = (event: MouseEvent) => {
      if (drag.editing) return;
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
      const id = targetId(event);
      if (!id) return;
      chrome.current.onSelect(id);
      drag.id = id;
      drag.startX = event.clientX;
      drag.startY = event.clientY;
      drag.active = false;
    };
    const onUp = (event: MouseEvent) => {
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
    page.addEventListener("click", onClick);
    page.addEventListener("mousemove", onMove);
    page.addEventListener("mousedown", onDown);
    page.addEventListener("mouseup", onUp);
    page.addEventListener("dblclick", onDbl);
    paint();
    return () => {
      page.removeEventListener("click", onClick);
      page.removeEventListener("mousemove", onMove);
      page.removeEventListener("mousedown", onDown);
      page.removeEventListener("mouseup", onUp);
      page.removeEventListener("dblclick", onDbl);
      rendered?.destroy();
    };
  }, [props.document, props.stepId, props.label, loaded, props.playNonce, localPlay]);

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
        {props.label}
        <Button variant="ghost" onClick={() => setLocalPlay((value) => value + 1)}>
          Play animations
        </Button>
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
  min-height:100vh; display:flex; flex-direction:column; background:var(--ep-paper); color:var(--ep-ink);
  font-family: var(--ep-font); font-size: 13px; font-weight: 450; line-height: 1.5;
}
.ep-editor__bar { display:flex; gap:12px; align-items:center; padding:8px 12px; border-bottom:1px solid var(--ep-hairline); }
.ep-editor__name .ep-ui-input { font: inherit; font-weight: 600; border:0; background:transparent; color:inherit; height:auto; }
.ep-editor__muted { color: var(--ep-muted); }
.ep-editor__grow { flex:1; }
.ep-editor__body { flex:1; display:grid; grid-template-columns: 220px 1fr 260px; min-height:0; }
.ep-editor__stage { display:flex; flex-direction:column; min-width:0; min-height:0; }
.ep-editor__steps { display:flex; align-items:center; gap:6px; padding:6px 12px; border-bottom:1px solid var(--ep-hairline); overflow:auto; }
.ep-editor__step-wrap { position:relative; display:flex; align-items:center; }
.ep-editor__step-wrap .ep-ui-step input { font:inherit; width:110px; border:0; background:transparent; color:inherit; }
.ep-editor__rail { background: var(--ep-paper); border-right:1px solid var(--ep-hairline); padding:12px; overflow:auto; }
.ep-editor__rail + .ep-editor__stage + .ep-editor__rail { border-right:0; border-left:1px solid var(--ep-hairline); }
.ep-editor__tabs { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:12px; }
.ep-editor__tabs button { background:transparent; border:1px solid var(--ep-hairline); color:inherit; padding:4px 8px; border-radius: var(--ep-radius-sm); }
.ep-editor__tabs button:focus-visible { outline: 2px solid var(--ep-select); outline-offset: 2px; }
.ep-editor .is-on { border-color: var(--ep-select); }
.ep-editor__canvas { flex:1; min-height:0; background: var(--ep-canvas); display:flex; align-items:flex-start; justify-content:flex-start; padding:24px; overflow:auto; }
.ep-editor__flow-hint { margin:0; padding:6px 12px 0; font-size:12px; color:var(--ep-muted); }
.ep-editor__board { display:flex; gap:32px; align-items:flex-start; }
.ep-editor__flow-step { display:flex; flex-direction:column; gap:8px; padding:8px; border:1px solid transparent; border-radius: var(--ep-radius-md, 8px); cursor:pointer; }
.ep-editor__flow-step.is-current { border-color: var(--ep-select); }
.ep-editor__flow-label { margin:0; font-size:12px; font-weight:600; color:var(--ep-ink); }
.ep-editor__flow-screens { display:flex; flex-direction:column; gap:16px; }
.ep-editor__device header { display:flex; gap:8px; align-items:center; font-size:11px; color:var(--ep-muted); margin-bottom:8px; }
.ep-editor__frame-clip { overflow:hidden; background:var(--ep-white); box-shadow: var(--ep-shadow-md); border: 1px solid var(--ep-hairline); }
.ep-editor__frame { position:relative; background:var(--ep-white); overflow:hidden; border:0; display:block; }
.ep-editor__history { list-style: none; padding: 0; margin: 12px 0 0; }
.ep-editor__history li { display: flex; gap: 8px; align-items: center; margin-bottom: 8px; font-size: 12px; }
.ep-editor__props { display:flex; flex-direction:column; gap:8px; }
.ep-editor__section-b { display:flex; flex-direction:column; gap:6px; padding:8px 0; }
.ep-editor__section-b label { display:flex; gap:6px; align-items:center; flex-wrap:wrap; }
.ep-editor__nine { display:grid; grid-template-columns:repeat(3,16px); gap:4px; }
.ep-editor__nine button { width:16px; height:16px; padding:0; }
.ep-editor__layer input { font:inherit; width:100px; }
.ep-editor__modal { position:fixed; left:50%; top:20%; transform:translateX(-50%); z-index:5; width:min(420px, 90vw); max-height:70vh; overflow:auto; background:var(--ep-paper); border:1px solid var(--ep-hairline); border-radius:var(--ep-radius-lg); padding:16px; display:flex; flex-direction:column; gap:8px; box-shadow: var(--ep-shadow-lg); }
.ep-editor__modal input { font:inherit; padding:6px 8px; }
.ep-editor__import-banner { display:flex; gap:12px; align-items:center; justify-content:space-between; padding:8px 12px; border-bottom:1px solid var(--ep-hairline); background: var(--ep-paper); }
`;
