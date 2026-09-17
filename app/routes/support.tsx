import { APP_NAME, SUPPORT_EMAIL } from "../constants/branding";
import { THEME_APP_EMBED_ONBOARDING as EMBED } from "../lib/theme-embed-onboarding";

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
      <h2 style={{ fontSize: 22 }}>{EMBED.heading}</h2>
      <p style={{ fontSize: 15, color: "#444" }}>{EMBED.intro}</p>
      <p style={{ fontSize: 15, color: "#444" }}>{EMBED.themeHelp}</p>
      <p style={{ fontSize: 15, color: "#444" }}>
        <strong>Choose a theme, then activate or deactivate</strong>
      </p>
      <ol style={{ fontSize: 15, color: "#444" }}>
        {EMBED.manualThemeSteps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <p style={{ fontSize: 15, color: "#444" }}>
        In the app, Setup and Settings include a theme picker and a deep link that
        opens the theme editor with {APP_NAME} already selected in App embeds.
      </p>
      <h3 style={{ fontSize: 18 }}>{EMBED.activateHeading}</h3>
      <ol style={{ fontSize: 15, color: "#444" }}>
        {EMBED.activateSteps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <p style={{ fontSize: 15, color: "#444" }}>{EMBED.editorPreviewNote}</p>
      <h3 style={{ fontSize: 18 }}>{EMBED.deactivateHeading}</h3>
      <ol style={{ fontSize: 15, color: "#444" }}>
        {EMBED.deactivateSteps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <h3 style={{ fontSize: 18 }}>{EMBED.templatesHeading}</h3>
      <p style={{ fontSize: 15, color: "#444" }}>{EMBED.templatesBody}</p>
      <h3 style={{ fontSize: 18 }}>{EMBED.configureHeading}</h3>
      <p style={{ fontSize: 15, color: "#444" }}>{EMBED.configureBody}</p>
      <p style={{ fontSize: 15 }}>
        <a href="/privacy-policy" style={{ color: "#008060" }}>
          Privacy Policy
        </a>
      </p>
    </main>
  );
}
