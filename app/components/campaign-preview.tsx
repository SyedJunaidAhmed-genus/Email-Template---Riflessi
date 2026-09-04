import { useEffect, useRef, useState } from "react";
import { renderPopup } from "@email-popup/renderer";
import type { PopupDocument } from "@email-popup/schema";

const MOBILE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 800 };
const FRAME_WIDTH = 320;

export function CampaignPreview({
  document,
  name,
}: {
  document: PopupDocument;
  name: string;
}) {
  const [device, setDevice] = useState<"mobile" | "desktop">("mobile");
  const size = device === "mobile" ? MOBILE : DESKTOP;
  const scale = FRAME_WIDTH / size.width;

  return (
    <div style={{ position: "sticky", top: 16 }}>
      <s-section heading="Preview">
        <s-stack direction="block" gap="base">
          <s-text color="subdued">
            What visitors see for {name}. Change copy and layout in the editor.
          </s-text>
          <s-stack direction="inline" gap="small">
            <s-button
              type="button"
              variant={device === "mobile" ? "primary" : "secondary"}
              onClick={() => setDevice("mobile")}
            >
              Mobile
            </s-button>
            <s-button
              type="button"
              variant={device === "desktop" ? "primary" : "secondary"}
              onClick={() => setDevice("desktop")}
            >
              Desktop
            </s-button>
          </s-stack>
          <s-box border="base" borderRadius="base" background="subdued">
            <CampaignPreviewFrame document={document} device={device} scale={scale} />
          </s-box>
        </s-stack>
      </s-section>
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
    return () => {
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
