import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useFetcher, useLoaderData } from "react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { renderPopup } from "@email-popup/renderer";
import { validatePopupDocument, type PopupDocument } from "@email-popup/schema";
import { requireEditorSession } from "../lib/editor-auth.server";
import {
  getVariant,
  latestRevisionAt,
  listVariantRevisions,
  restoreVariantRevision,
  saveVariantRevision,
} from "../lib/variants.server";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const variantId = String(params.variantId || "");
  const session = requireEditorSession(request, variantId);
  const variant = await getVariant(session.shopId, variantId);
  if (!variant) throw new Response("Not found", { status: 404 });
  const savedAt = await latestRevisionAt(variant.id);
  const revisions = await listVariantRevisions(variant.id);
  return {
    variantId: variant.id,
    name: variant.name,
    document: variant.document,
    savedAt,
    revisions,
    userId: session.userId,
  };
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const variantId = String(params.variantId || "");
  const session = requireEditorSession(request, variantId);
  const variant = await getVariant(session.shopId, variantId);
  if (!variant) throw new Response("Not found", { status: 404 });
  const body = (await request.json()) as {
    intent?: string;
    document?: unknown;
    name?: string;
    revisionId?: string;
  };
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
  if (!parsed.ok) return { error: parsed.errors.join("; ") };
  const document = {
    ...parsed.document,
    name: typeof body.name === "string" && body.name.trim() ? body.name.trim() : parsed.document.name,
  };
  const saved = await saveVariantRevision({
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
  const [name, setName] = useState(data.name);
  const [doc, setDoc] = useState<PopupDocument>(data.document);
  const [leftTab, setLeftTab] = useState<"theme" | "layers">("layers");
  const [rightTab, setRightTab] = useState<"properties" | "triggers" | "integration" | "embed">(
    "properties",
  );
  const [stepId, setStepId] = useState(data.document.steps[0]?.id ?? "");
  const [history, setHistory] = useState<PopupDocument[]>([data.document]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const skipAutosave = useRef(true);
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

  return (
    <div className="ep-editor">
      <header className="ep-editor__bar">
        <label className="ep-editor__name">
          <input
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
        <span className="ep-editor__muted">Mobile · Desktop</span>
        <nav className="ep-editor__steps" aria-label="Steps">
          {doc.steps.map((step) => (
            <button
              key={step.id}
              type="button"
              className={step.id === stepId ? "is-on" : undefined}
              onClick={() => setStepId(step.id)}
            >
              {step.name}
            </button>
          ))}
        </nav>
        <button type="button" onClick={undo} disabled={historyIndex <= 0}>
          Undo
        </button>
        <button
          type="button"
          onClick={redo}
          disabled={historyIndex >= history.length - 1}
        >
          Redo
        </button>
        <span className="ep-editor__grow" />
        <button
          type="button"
          onClick={() =>
            fetcher.submit(JSON.stringify({ document: doc, name }), {
              method: "post",
              encType: "application/json",
            })
          }
        >
          Save
        </button>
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
            <p className="ep-editor__muted">Colors, fonts, radius, text styles, button styles, input and card styles.</p>
          ) : (
            <LayerList doc={doc} stepId={stepId} />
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
        <main className="ep-editor__canvas">
          <DeviceFrame label="Mobile" width={390} height={844} document={doc} stepId={stepId} />
          <DeviceFrame label="Desktop" width={1280} height={800} document={doc} stepId={stepId} />
        </main>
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
          <p className="ep-editor__muted">
            {rightTab === "properties"
              ? "Content, styles, position, layout, size."
              : rightTab === "triggers"
                ? "When this popup shows."
                : rightTab === "integration"
                  ? "Klaviyo and Shopify for this popup."
                  : "Theme app embed."}
          </p>
        </aside>
      </div>
      <footer className="ep-editor__insert" aria-label="Insert">
        <span>image</span>
        <span>H1</span>
        <span>H2</span>
        <span>T</span>
        <span>button</span>
        <span>box</span>
        <span>game</span>
      </footer>
      <style>{EDITOR_CSS}</style>
    </div>
  );
}

function LayerList({ doc, stepId }: { doc: PopupDocument; stepId: string }) {
  const step = doc.steps.find((item) => item.id === stepId);
  return (
    <div>
      <p className="ep-editor__muted">Template used in all steps</p>
      <div>{doc.shell.name || doc.shell.type}</div>
      <p className="ep-editor__muted">Content unique to this step</p>
      <div>{step?.content.name || step?.content.type || "—"}</div>
    </div>
  );
}

function DeviceFrame(props: {
  label: string;
  width: number;
  height: number;
  document: PopupDocument;
  stepId: string;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [loaded, setLoaded] = useState(0);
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
    return () => rendered?.destroy();
  }, [props.document, props.stepId, props.label, loaded]);
  return (
    <section className="ep-editor__device">
      <header>{props.label}</header>
      <iframe
        ref={frame}
        title={props.label}
        className="ep-editor__frame"
        style={{ width: Math.min(props.width, 420), aspectRatio: `${props.width} / ${props.height}` }}
        srcDoc="<!doctype html><title></title><body style='margin:0'></body>"
        onLoad={() => setLoaded((value) => value + 1)}
      />
    </section>
  );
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
.ep-editor { --ep-canvas:#EFEEEC; --ep-paper:#FBF9F4; --ep-ink:#17150F; --ep-ink-2:#3A362C; --ep-muted:#6B6559; --ep-hairline:#DFDACE; --ep-accent:#C43A22; --ep-select:#2B6FF0;
  min-height:100vh; display:flex; flex-direction:column; background:var(--ep-paper); color:var(--ep-ink); font: 13px/1.4 system-ui, sans-serif; }
.ep-editor__bar, .ep-editor__insert { display:flex; gap:12px; align-items:center; padding:8px 12px; border-bottom:1px solid var(--ep-hairline); }
.ep-editor__insert { border-top:1px solid var(--ep-hairline); border-bottom:0; color:var(--ep-muted); }
.ep-editor__name input { font: inherit; font-weight: 600; border:0; background:transparent; color:inherit; }
.ep-editor__muted { color: var(--ep-muted); }
.ep-editor__grow { flex:1; }
.ep-editor__body { flex:1; display:grid; grid-template-columns: 220px 1fr 260px; min-height:0; }
.ep-editor__rail { background: var(--ep-paper); border-right:1px solid var(--ep-hairline); padding:12px; overflow:auto; }
.ep-editor__rail + .ep-editor__canvas + .ep-editor__rail { border-right:0; border-left:1px solid var(--ep-hairline); }
.ep-editor__tabs { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:12px; }
.ep-editor__tabs button, .ep-editor__steps button, .ep-editor button { background:transparent; border:1px solid var(--ep-hairline); color:inherit; padding:4px 8px; border-radius:6px; }
.ep-editor .is-on { border-color: var(--ep-select); }
.ep-editor__canvas { background: var(--ep-canvas); display:flex; gap:24px; justify-content:center; align-items:flex-start; padding:24px; overflow:auto; }
.ep-editor__device header { font-size:11px; color:var(--ep-muted); margin-bottom:8px; }
.ep-editor__frame { position:relative; background:#fff; overflow:hidden; box-shadow: 0 8px 24px rgba(23,21,15,0.10); border:0; }
.ep-editor__history { list-style: none; padding: 0; margin: 12px 0 0; }
.ep-editor__history li { display: flex; gap: 8px; align-items: center; margin-bottom: 8px; font-size: 12px; }
`;
