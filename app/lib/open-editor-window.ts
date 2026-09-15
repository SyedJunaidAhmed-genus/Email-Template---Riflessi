/**
 * App Bridge patches window.open and rewrites same-origin URLs into
 * admin.shopify.com/apps/... — which drops the editor JWT.
 * Open from a sandboxed iframe so the tab is a real top-level window.
 */
export function openUnpatchedWindow(url: string): Window | null {
  if (typeof document === "undefined") return null;
  const iframe = document.createElement("iframe");
  iframe.setAttribute(
    "sandbox",
    "allow-popups allow-popups-to-escape-sandbox allow-scripts allow-same-origin",
  );
  iframe.title = "";
  iframe.style.position = "fixed";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.style.left = "-9999px";
  iframe.srcdoc = "<!doctype html><title></title>";
  document.body.appendChild(iframe);
  try {
    const opened = iframe.contentWindow?.open(url, "_blank") ?? null;
    if (opened) return opened;
    return typeof window !== "undefined" ? window.open(url, "_blank") : null;
  } finally {
    iframe.remove();
  }
}
