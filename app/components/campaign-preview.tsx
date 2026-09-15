import { useEffect, useRef, useState } from "react";
import { renderPopup } from "@email-popup/renderer";
import type { PopupDocument } from "@email-popup/schema";
import { editorGame, mergeGameConfig } from "@email-popup/games";

const MOBILE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 800 };
const FRAME_WIDTH = 320;

export function CampaignPreview({
  document,
  name,
  mode = "popup",
}: {
  document: PopupDocument;
  name: string;
  mode?: "popup" | "floating";
}) {
  const [device, setDevice] = useState<"mobile" | "desktop">("mobile");
  const size = device === "mobile" ? MOBILE : DESKTOP;
  const scale = FRAME_WIDTH / size.width;

  return (
    <div style={{ position: "sticky", top: 16 }}>
      <s-section heading="Preview">
        <s-stack direction="block" gap="base">
          <s-text color="subdued">
            {mode === "floating"
              ? "Where the floating button sits after the popup is closed."
              : `What visitors see for ${name}. Change copy and layout in the editor.`}
          </s-text>
          <DeviceToggle device={device} onChange={setDevice} />
          <s-box border="base" borderRadius="base" background="subdued">
            {mode === "floating" ? (
              <FloatingButtonPreview document={document} device={device} scale={scale} />
            ) : (
              <CampaignPreviewFrame document={document} device={device} scale={scale} />
            )}
          </s-box>
        </s-stack>
      </s-section>
    </div>
  );
}

export function DeviceToggle({
  device,
  onChange,
}: {
  device: "mobile" | "desktop";
  onChange: (device: "mobile" | "desktop") => void;
}) {
  return (
    <s-stack direction="inline" gap="small">
      <s-button
        type="button"
        variant={device === "mobile" ? "primary" : "secondary"}
        onClick={() => onChange("mobile")}
      >
        Mobile
      </s-button>
      <s-button
        type="button"
        variant={device === "desktop" ? "primary" : "secondary"}
        onClick={() => onChange("desktop")}
      >
        Desktop
      </s-button>
    </s-stack>
  );
}

export function FloatingButtonPreview({
  document,
  device,
  scale,
}: {
  document: PopupDocument;
  device: "mobile" | "desktop";
  scale: number;
}) {
  const size = device === "mobile" ? MOBILE : DESKTOP;
  const button = document.settings.floatingButton;
  const accent = document.theme.colors.accent || "#111111";
  const ink = document.theme.colors.accentForeground || "#FFFFFF";
  const inset = 20 * scale;
  const radius = document.theme.radius.base;
  const wall = button.position === "left-wall" || button.position === "right-wall";
  const leftEdge = button.position === "bottom-left" || button.position === "left-wall";

  return (
    <div
      style={{
        position: "relative",
        width: size.width * scale,
        height: Math.min(size.height * scale, 520),
        margin: "0 auto",
        background: "#ffffff",
        overflow: "hidden",
      }}
    >
      {button.enabled ? (
        <div
          style={{
            position: "absolute",
            ...(wall
              ? {
                  top: "50%",
                  left: leftEdge ? 0 : "auto",
                  right: leftEdge ? "auto" : 0,
                  transform: leftEdge ? "translateY(-50%) rotate(180deg)" : "translateY(-50%)",
                  writingMode: "vertical-rl" as const,
                  borderRadius: leftEdge ? `0 ${radius}px ${radius}px 0` : `${radius}px 0 0 ${radius}px`,
                }
              : {
                  bottom: inset,
                  left: leftEdge ? inset : "auto",
                  right: leftEdge ? "auto" : inset,
                  borderRadius: radius,
                }),
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            minHeight: 36,
            padding: wall ? "14px 10px" : "8px 14px",
            background: accent,
            color: ink,
            fontFamily: document.theme.fonts.body.family,
            fontSize: 13,
            fontWeight: 650,
            letterSpacing: 0.2,
          }}
        >
          {button.label}
          <span aria-hidden="true" style={{ fontWeight: 500, opacity: 0.85 }}>
            ×
          </span>
        </div>
      ) : null}
    </div>
  );
}

function CampaignPreviewFrame({
  document,
  device,
  scale,
}: {
  document: PopupDocument;
  device: "mobile" | "desktop";
  scale: number;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [loaded, setLoaded] = useState(0);
  const size = device === "mobile" ? MOBILE : DESKTOP;

  useEffect(() => {
    const page = frame.current?.contentDocument;
    if (!page?.body) return;
    const rendered = renderPopup(document, {
      document: page,
      viewport: device,
      onClose: () => {},
    });
    const unmountGames = rendered ? mountPreviewGames(rendered.root, document, device === "mobile") : () => {};
    return () => {
      unmountGames();
      rendered?.destroy();
    };
  }, [document, device, loaded]);

  return (
    <div
      style={{
        width: size.width * scale,
        height: Math.min(size.height * scale, 520),
        overflow: "hidden",
        margin: "0 auto",
      }}
    >
      <iframe
        ref={frame}
        title="Campaign preview"
        style={{
          width: size.width,
          height: size.height,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
          border: 0,
          pointerEvents: "none",
          display: "block",
        }}
        srcDoc="<!doctype html><title></title><body style='margin:0;background:#efeeec'></body>"
        onLoad={() => setLoaded((value) => value + 1)}
      />
    </div>
  );
}

function readPreviewGameConfig(host: Element): unknown {
  const raw = host.querySelector("script[data-ep-game-config]")?.textContent;
  if (!raw) return {};
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return {};
  }
}

function mountPreviewGames(root: HTMLElement, popup: PopupDocument, isMobile: boolean): () => void {
  const instances: Array<{ destroy: () => void }> = [];
  root.querySelectorAll("[data-ep-game]").forEach((host) => {
    if (!(host instanceof HTMLElement)) return;
    const gameId = host.getAttribute("data-ep-game")?.trim() || "";
    const game = editorGame(gameId);
    if (!game) return;
    const config = mergeGameConfig(game.defaultConfig, readPreviewGameConfig(host));
    const valid = game.validate(config);
    try {
      instances.push(
        game.mount({
          root: host,
          config: valid.ok ? config : game.defaultConfig,
          theme: popup.theme,
          prefersReducedMotion: true,
          isMobile,
          emit: () => {},
          t: (key) => key,
        }),
      );
    } catch {
      /* preview must not crash the wizard */
    }
  });
  return () => {
    for (const instance of instances) {
      try {
        instance.destroy();
      } catch {
        /* ignore */
      }
    }
  };
}
