import { APP_NAME, SUPPORT_EMAIL } from "../constants/branding";

export default function PrivacyPolicy() {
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
      <h1 style={{ fontSize: 28 }}>Privacy Policy</h1>
      <p>Last updated: September 5, 2026</p>
      <p>
        {APP_NAME} (&quot;the App&quot;) is operated by Genus Tech. This policy
        explains how we collect, use, store, and delete data when merchants
        install and use the App on Shopify.
      </p>

      <h2 style={{ fontSize: 18, marginTop: 28 }}>Who this applies to</h2>
      <p style={{ fontSize: 15, color: "#444" }}>
        This policy covers merchants who install the App and visitors to
        merchant storefronts where popups are published. We process the minimum
        data needed to show campaigns, collect opt-ins, and sync consented
        contacts to the merchant&apos;s Klaviyo account.
      </p>

      <h2 style={{ fontSize: 18, marginTop: 28 }}>Data we collect</h2>
      <ul style={{ fontSize: 15, color: "#444" }}>
        <li>Shop domain, subscription plan, and billing status</li>
        <li>Campaign configuration (copy, design, triggers, and status)</li>
        <li>
          Subscriber contact details entered in popups (email and/or phone),
          name if provided, consent flags, page URL, and referrer
        </li>
        <li>
          Shopify customer email and phone when needed to tag customers, match
          orders for attribution, and fulfill GDPR data-request or redact
          webhooks
        </li>
        <li>
          Aggregated storefront event counts (views, opens, submits) used for
          merchant analytics
        </li>
        <li>
          Staff account information provided by Shopify during app installation,
          used only for support and account management
        </li>
        <li>
          Klaviyo private API credentials supplied by the merchant, used only to
          sync consented profiles to the selected list
        </li>
      </ul>

      <h2 style={{ fontSize: 18, marginTop: 28 }}>How we use data</h2>
      <ul style={{ fontSize: 15, color: "#444" }}>
        <li>Show popups on the merchant storefront</li>
        <li>Store and display captured subscribers in the merchant admin</li>
        <li>Sync consented contacts to Klaviyo at the merchant&apos;s request</li>
        <li>Process app subscriptions and billing</li>
        <li>Provide customer support to merchants</li>
      </ul>
      <p style={{ fontSize: 15, color: "#444" }}>
        We do not sell merchant or customer data. We do not use storefront data
        for advertising on our own behalf.
      </p>

      <h2 style={{ fontSize: 18, marginTop: 28 }}>Customer consent</h2>
      <p style={{ fontSize: 15, color: "#444" }}>
        Email and SMS marketing consent is collected in the popup form. Contacts
        are sent to Klaviyo only when the merchant has connected an account.
        Storefront analytics follow the merchant&apos;s Shopify privacy and
        cookie consent configuration.
      </p>

      <h2 style={{ fontSize: 18, marginTop: 28 }}>Data storage & security</h2>
      <p style={{ fontSize: 15, color: "#444" }}>
        Data is stored on secure cloud infrastructure (PostgreSQL on Supabase).
        The App is hosted on Fly.io. Data is transmitted over encrypted
        connections (HTTPS/TLS). Access is limited to what is required to
        operate the App.
      </p>

      <h2 style={{ fontSize: 18, marginTop: 28 }}>Data retention & deletion</h2>
      <p style={{ fontSize: 15, color: "#444" }}>
        We retain data only while the App is installed and needed to provide the
        service. When a merchant uninstalls the App, shop data is deleted in
        accordance with Shopify&apos;s mandatory compliance webhooks (including
        shop redact). We respond to customer data requests and redaction
        requests through Shopify&apos;s required GDPR webhooks.
      </p>

      <h2 style={{ fontSize: 18, marginTop: 28 }}>Third-party services</h2>
      <p style={{ fontSize: 15, color: "#444" }}>
        The App uses Supabase for database storage. Shopify provides
        authentication, billing, and storefront APIs. Klaviyo receives consented
        subscriber profiles when the merchant connects their account.
      </p>

      <h2 style={{ fontSize: 18, marginTop: 28 }}>Contact</h2>
      <p style={{ fontSize: 15, color: "#444" }}>
        Questions about this policy or data handling:{" "}
        <a href={`mailto:${SUPPORT_EMAIL}`} style={{ color: "#008060" }}>
          {SUPPORT_EMAIL}
        </a>
      </p>
    </main>
  );
}
