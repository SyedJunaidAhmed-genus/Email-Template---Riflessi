import { APP_NAME, SUPPORT_EMAIL } from "../constants/branding";

export default function SupportPage() {
  return (
    <main
      style={{
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        maxWidth: 720,
        margin: "40px auto",
        padding: "0 20px",
        color: "#202223",
        lineHeight: 1.6,
      }}
    >
      <h1 style={{ fontSize: 28 }}>Support — {APP_NAME}</h1>
      <p style={{ fontSize: 15, color: "#444" }}>
        Need help with popups, Klaviyo, or billing? Contact us below.
      </p>
      <p style={{ fontSize: 15, color: "#444" }}>
        <strong>Email:</strong>{" "}
        <a href={`mailto:${SUPPORT_EMAIL}`} style={{ color: "#008060" }}>
          {SUPPORT_EMAIL}
        </a>
      </p>
      <p style={{ fontSize: 15, color: "#444" }}>
        <strong>Quick setup</strong>
      </p>
      <ol style={{ fontSize: 15, color: "#444" }}>
        <li>Install the app from the Shopify App Store</li>
        <li>
          Enable the <strong>{APP_NAME}</strong> app embed in Theme Editor
        </li>
        <li>Publish a campaign from a template</li>
        <li>Connect Klaviyo so captured emails sync automatically</li>
      </ol>
      <p style={{ fontSize: 15 }}>
        <a href="/privacy-policy" style={{ color: "#008060" }}>
          Privacy Policy
        </a>
      </p>
    </main>
  );
}
