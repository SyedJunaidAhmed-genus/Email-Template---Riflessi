import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useLoaderData, useNavigation, useRouteLoaderData, useSubmit } from "react-router";
import type { Session } from "@shopify/shopify-api";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { requireShop } from "../lib/require-shop.server";
import { updateShopSettings, updateShopTimezone } from "../lib/shop.server";
import { bustCampaignsCache } from "../lib/delivery";
import { setShopMerchantPause } from "../lib/delivery.server";
import { formatPausedOn } from "../lib/dates";
import { AppEmbedSetupBanner } from "../components/ui";
import { APP_NAME } from "../constants/branding";
import { themeAppEmbedDeepLinkUrl } from "../lib/theme-urls";
import { embeddedRedirect } from "../lib/embedded-app.server";
import {
  COMPLIANCE_CONFIRM_LABEL,
  legalSettingsPatch,
  parseLegalSettings,
} from "../lib/compliance";
import {
  DELETE_ALL_CONFIRM_HINT,
  HOUSEKEEPING_LABEL,
  parseIanaTimezone,
  parseShopExtraSettings,
  shopExtraSettingsPatch,
  SIGNUP_HOOK_SCOPE,
  subscribersCsv,
} from "../lib/shop-settings";
import {
  deleteAllSubscribers,
  ensureCodeCleanupJob,
  listAllSubscribersForExport,
  runShopHousekeeping,
} from "../lib/shop-settings.server";
import { finishCsvExport } from "../lib/report-export.server";
import { REPORT_EXPORT_INLINE_MAX } from "../lib/report-export";
import { SHOP_POLICIES_QUERY } from "../graphql/admin";
import { loadShopBrandLogo, listShopImageLibrary } from "../lib/brand-import.server";
import { dashboardTimezoneOptions } from "../lib/timezones";
import { DefaultLogoCard } from "../components/default-logo-card";

type AppLayoutData = {
  apiKey?: string;
  shop?: string;
  themeAppEmbedEnabled?: boolean;
};

function staffActor(session: Session): string {
  const id = session.onlineAccessInfo?.associated_user?.id;
  return id != null ? String(id) : session.shop;
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { shop, admin } = await requireShop(request);
  const legal = parseLegalSettings(shop.settings);
  const extra = parseShopExtraSettings(shop.settings);
  const url = new URL(request.url);
  if (url.searchParams.get("export") === "subscribers") {
    const rows = await listAllSubscribersForExport(shop.id, REPORT_EXPORT_INLINE_MAX + 1);
    const exported = await finishCsvExport({
      request,
      shopId: shop.id,
      shopDomain: shop.shop_domain,
      filename: "subscribers.csv",
      kind: "settings-subscribers",
      rowCount: rows.length,
      csv: subscribersCsv(rows),
    });
    if (exported) return exported;
  }
  const [shopLogoUrl, library] = await Promise.all([
    loadShopBrandLogo(admin),
    listShopImageLibrary(shop.id, [extra.defaultLogoUrl]),
  ]);
  return {
    shopDomain: shop.shop_domain,
    shopName: shop.name,
    useShadowDom: shop.settings.use_shadow_dom === true,
    paused: shop.popups_paused_by_merchant,
    pausedAt: shop.popups_paused_at,
    timeZone: shop.iana_timezone,
    timezones: dashboardTimezoneOptions(shop.iana_timezone),
    legalName: legal.legalName,
    termsUrl: legal.termsUrl,
    privacyUrl: legal.privacyUrl,
    complianceConfirmed: legal.complianceConfirmed,
    extra,
    shopLogoUrl,
    library,
    queued: url.searchParams.get("queued") === "1",
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, session, admin } = await requireShop(request);
  const form = await request.formData();
  const intent = String(form.get("intent") || "");
  if (intent === "pause" || intent === "resume") {
    await setShopMerchantPause({
      shopId: shop.id,
      paused: intent === "pause",
      by: staffActor(session),
    });
    throw embeddedRedirect(request, "/app/settings");
  }
  if (intent === "import_storefront") {
    try {
      const response = await admin.graphql(SHOP_POLICIES_QUERY);
      const json = (await response.json()) as {
        data?: {
          shop?: {
            name?: string;
            shopPolicies?: Array<{ type?: string; url?: string }>;
          };
        };
      };
      const policies = json.data?.shop?.shopPolicies ?? [];
      const terms =
        policies.find((item) => String(item.type).toLowerCase().includes("terms"))?.url || "";
      const privacy =
        policies.find((item) => String(item.type).toLowerCase().includes("privacy"))?.url || "";
      const current = parseLegalSettings(shop.settings);
      await updateShopSettings(shop.id, {
        ...shop.settings,
        ...legalSettingsPatch({
          ...current,
          legalName: json.data?.shop?.name || current.legalName,
          termsUrl: terms || current.termsUrl,
          privacyUrl: privacy || current.privacyUrl,
          complianceConfirmed: false,
        }),
      });
    } catch {
      /* keep existing fields */
    }
    throw embeddedRedirect(request, "/app/settings");
  }
  if (intent === "store") {
    const current = parseLegalSettings(shop.settings);
    await updateShopSettings(shop.id, {
      ...shop.settings,
      ...legalSettingsPatch({
        legalName: String(form.get("legalName") || "").trim(),
        termsUrl: String(form.get("termsUrl") || "").trim(),
        privacyUrl: String(form.get("privacyUrl") || "").trim(),
        complianceConfirmed: current.complianceConfirmed,
      }),
    });
    throw embeddedRedirect(request, "/app/settings");
  }
  if (intent === "compliance") {
    const current = parseLegalSettings(shop.settings);
    await updateShopSettings(shop.id, {
      ...shop.settings,
      ...legalSettingsPatch({
        ...current,
        complianceConfirmed: form.get("complianceConfirmed") === "on",
      }),
    });
    throw embeddedRedirect(request, "/app/settings");
  }
  if (intent === "appearance") {
    const useShadowDom = form.get("useShadowDom") === "on";
    await updateShopSettings(shop.id, { ...shop.settings, use_shadow_dom: useShadowDom });
    bustCampaignsCache(shop.id);
    throw embeddedRedirect(request, "/app/settings");
  }
  if (intent === "logo") {
    const extra = parseShopExtraSettings(shop.settings);
    await updateShopSettings(shop.id, {
      ...shop.settings,
      ...shopExtraSettingsPatch({ ...extra, defaultLogoUrl: String(form.get("defaultLogoUrl") || "").trim() }),
    });
    throw embeddedRedirect(request, "/app/settings");
  }
  if (intent === "data") {
    const extra = parseShopExtraSettings(shop.settings);
    const daysRaw = String(form.get("subscriberRetentionDays") || "").trim();
    await updateShopSettings(shop.id, {
      ...shop.settings,
      ...shopExtraSettingsPatch({
        ...extra,
        subscriberRetentionDays: daysRaw ? Number(daysRaw) : null,
      }),
    });
    throw embeddedRedirect(request, "/app/settings");
  }
  if (intent === "delete_all") {
    const typed = String(form.get("confirmDomain") || "").trim();
    if (typed !== shop.shop_domain) {
      throw embeddedRedirect(request, "/app/settings");
    }
    await deleteAllSubscribers(shop.id);
    throw embeddedRedirect(request, "/app/settings");
  }
  if (intent === "housekeeping") {
    const extra = parseShopExtraSettings(shop.settings);
    const next = {
      ...extra,
      deleteExpiredCodes: form.get("deleteExpiredCodes") === "on",
    };
    await updateShopSettings(shop.id, { ...shop.settings, ...shopExtraSettingsPatch(next) });
    if (next.deleteExpiredCodes) {
      await runShopHousekeeping({
        shopId: shop.id,
        shopDomain: shop.shop_domain,
        settingsRaw: { ...shop.settings, ...shopExtraSettingsPatch(next) },
      });
      await ensureCodeCleanupJob({
        shopId: shop.id,
        shopDomain: shop.shop_domain,
        settingsRaw: { ...shop.settings, ...shopExtraSettingsPatch(next) },
      });
    }
    throw embeddedRedirect(request, "/app/settings");
  }
  if (intent === "timezone") {
    await updateShopTimezone(shop.id, parseIanaTimezone(form.get("timeZone"), shop.iana_timezone));
    throw embeddedRedirect(request, "/app/settings");
  }
  if (intent === "developer") {
    const extra = parseShopExtraSettings(shop.settings);
    await updateShopSettings(shop.id, {
      ...shop.settings,
      ...shopExtraSettingsPatch({
        ...extra,
        customEventNames: String(form.get("customEventNames") || ""),
        signupHook: String(form.get("signupHook") || ""),
      }),
    });
    throw embeddedRedirect(request, "/app/settings");
  }
  throw embeddedRedirect(request, "/app/settings");
};

export default function SettingsPage() {
  const {
    shopDomain,
    shopName,
    useShadowDom,
    paused,
    pausedAt,
    timeZone,
    timezones,
    legalName,
    termsUrl,
    privacyUrl,
    complianceConfirmed,
    extra,
    shopLogoUrl,
    library,
    queued,
  } =
    useLoaderData<typeof loader>();
  const layout = useRouteLoaderData("routes/app") as AppLayoutData | undefined;
  const navigation = useNavigation();
  const submit = useSubmit();
  const busy = navigation.state !== "idle";
  const embedUrl =
    layout?.shop && layout?.apiKey
      ? themeAppEmbedDeepLinkUrl(layout.shop, layout.apiKey)
      : null;
  const when = formatPausedOn(pausedAt, timeZone);

  return (
    <s-page heading="Settings">
      <s-stack direction="block" gap="large">
        <s-box
          padding="base"
          border="base"
          borderRadius="base"
          background={paused ? "subdued" : undefined}
        >
          <s-stack direction="block" gap="small">
            <s-stack direction="inline" gap="base" alignItems="center">
              <s-heading>Popups</s-heading>
              <s-badge tone={paused ? "warning" : "success"}>{paused ? "Paused" : "Live"}</s-badge>
            </s-stack>
            {paused ? (
              <>
                <s-paragraph>
                  {when ? `Paused on ${when}. ` : ""}
                  No popups are showing on your storefront.
                </s-paragraph>
                <s-paragraph>
                  Your data is still collected for any signups already in progress.
                </s-paragraph>
                <Form method="post">
                  <input type="hidden" name="intent" value="resume" />
                  <s-button type="submit" variant="primary" {...(busy ? { loading: true } : {})}>
                    Resume popups
                  </s-button>
                </Form>
              </>
            ) : (
              <>
                <s-paragraph>
                  Pausing stops all popups on your storefront immediately.
                  Your campaigns, designs and settings are kept exactly as they are.
                </s-paragraph>
                <Form method="post">
                  <input type="hidden" name="intent" value="pause" />
                  <s-button type="submit" {...(busy ? { loading: true } : {})}>
                    Pause popups
                  </s-button>
                </Form>
              </>
            )}
          </s-stack>
        </s-box>

        <AppEmbedSetupBanner />
        <s-section heading="Store">
          <s-paragraph>{shopName || shopDomain}</s-paragraph>
          <Form method="post">
            <input type="hidden" name="intent" value="store" />
            <s-stack direction="block" gap="base">
              <s-text-field name="legalName" label="Legal name" value={legalName} />
              <s-text-field name="termsUrl" label="Terms URL" value={termsUrl} />
              <s-text-field name="privacyUrl" label="Privacy URL" value={privacyUrl} />
              <s-stack direction="inline" gap="base">
                <s-button type="submit" variant="primary" {...(busy ? { loading: true } : {})}>
                  Save
                </s-button>
                <s-button
                  type="button"
                  variant="secondary"
                  {...(busy ? { loading: true } : {})}
                  onClick={() => submit({ intent: "import_storefront" }, { method: "post" })}
                >
                  Import from storefront
                </s-button>
              </s-stack>
            </s-stack>
          </Form>
        </s-section>
        <s-section heading="Compliance">
          <Form method="post">
            <input type="hidden" name="intent" value="compliance" />
            <s-stack direction="block" gap="base">
              <s-checkbox
                name="complianceConfirmed"
                label={COMPLIANCE_CONFIRM_LABEL}
                checked={complianceConfirmed}
              />
              <s-button type="submit" variant="primary" {...(busy ? { loading: true } : {})}>
                Save
              </s-button>
            </s-stack>
          </Form>
        </s-section>
        <s-section heading="Theme app embed">
          <s-paragraph>
            Popups render from the {APP_NAME} app embed. Enable it once in the
            theme editor, then publish a campaign.
          </s-paragraph>
          {embedUrl ? (
            <s-link href={embedUrl} target="_blank">
              Open theme editor
            </s-link>
          ) : null}
          <s-paragraph color="subdued">
            Status: {layout?.themeAppEmbedEnabled ? "Enabled" : "Not enabled yet"}
          </s-paragraph>
        </s-section>
        <s-section heading="Appearance">
          <Form method="post">
            <input type="hidden" name="intent" value="appearance" />
            <s-stack direction="block" gap="base">
              <s-checkbox
                name="useShadowDom"
                label="Use shadow DOM"
                checked={useShadowDom}
              />
              <s-paragraph color="subdued">
                If your theme is applying unintended styles to your popups, enabling this may help. Note that autofill may not work with shadow DOM, which could result in a decreased opt-in rate and/or list quality.
              </s-paragraph>
              <s-button type="submit" variant="primary" {...(busy ? { loading: true } : {})}>
                Save
              </s-button>
            </s-stack>
          </Form>
        </s-section>
        <DefaultLogoCard
          currentUrl={extra.defaultLogoUrl}
          shopLogoUrl={shopLogoUrl}
          library={library}
          busy={busy}
        />
        <s-section heading="Data">
          <s-box padding="base">
            <s-stack direction="block" gap="large">
              <Form method="post">
                <input type="hidden" name="intent" value="data" />
                <s-stack direction="block" gap="base">
                  <s-text-field
                    name="subscriberRetentionDays"
                    label="Subscriber retention (days)"
                    value={extra.subscriberRetentionDays == null ? "" : String(extra.subscriberRetentionDays)}
                  />
                  <s-paragraph color="subdued">
                    Leave blank to keep subscribers until you delete them.
                  </s-paragraph>
                  <s-button type="submit" variant="primary" {...(busy ? { loading: true } : {})}>
                    Save
                  </s-button>
                </s-stack>
              </Form>
              <s-stack direction="block" gap="base">
                <s-link href="?export=subscribers">Export all subscribers</s-link>
                {queued ? (
                  <s-banner tone="info" heading="Export started">
                    This export is over 5,000 rows. A download link will be emailed to the shop email on file.
                  </s-banner>
                ) : null}
              </s-stack>
              <Form method="post">
                <input type="hidden" name="intent" value="delete_all" />
                <s-stack direction="block" gap="base">
                  <s-heading>Delete all subscriber data</s-heading>
                  <s-paragraph color="subdued">{DELETE_ALL_CONFIRM_HINT}</s-paragraph>
                  <s-text-field name="confirmDomain" label="Shop domain" value="" />
                  <s-button type="submit" tone="critical" {...(busy ? { loading: true } : {})}>
                    Delete all subscriber data
                  </s-button>
                </s-stack>
              </Form>
            </s-stack>
          </s-box>
        </s-section>
        <s-section heading="Housekeeping">
          <Form method="post">
            <input type="hidden" name="intent" value="housekeeping" />
            <s-stack direction="block" gap="base">
              <s-checkbox
                name="deleteExpiredCodes"
                label={HOUSEKEEPING_LABEL}
                checked={extra.deleteExpiredCodes}
              />
              <s-button type="submit" variant="primary" {...(busy ? { loading: true } : {})}>
                Save
              </s-button>
            </s-stack>
          </Form>
        </s-section>
        <s-section heading="Timezone">
          <Form method="post">
            <input type="hidden" name="intent" value="timezone" />
            <s-stack direction="block" gap="base">
              <s-select name="timeZone" label="Dashboard timezone" value={timeZone}>
                {timezones.map((zone) => (
                  <s-option key={`${zone.group}-${zone.id}`} value={zone.id}>
                    {zone.label}
                  </s-option>
                ))}
              </s-select>
              <s-paragraph color="subdued">Used for dashboard dates and unique visitor days.</s-paragraph>
              <s-button type="submit" variant="primary" {...(busy ? { loading: true } : {})}>
                Save
              </s-button>
            </s-stack>
          </Form>
        </s-section>
        <s-section heading="Developer">
          <Form method="post">
            <input type="hidden" name="intent" value="developer" />
            <s-stack direction="block" gap="base">
              <s-text-field
                name="customEventNames"
                label="Custom event names"
                value={extra.customEventNames}
              />
              <s-paragraph color="subdued">
                {`Comma-separated names. Custom event triggers listen for ep:<name>.`}
              </s-paragraph>
              <label>
                Execute code on signup
                <textarea name="signupHook" rows={6} defaultValue={extra.signupHook} style={{ width: "100%" }} />
              </label>
              <s-paragraph color="subdued">
                Scope: {SIGNUP_HOOK_SCOPE}.
              </s-paragraph>
              <s-button type="submit" variant="primary" {...(busy ? { loading: true } : {})}>
                Save
              </s-button>
            </s-stack>
          </Form>
        </s-section>
      </s-stack>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
