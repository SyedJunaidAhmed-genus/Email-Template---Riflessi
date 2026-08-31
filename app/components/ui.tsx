import type { ReactNode } from "react";
import { Form, useRouteLoaderData } from "react-router";
import { DATE_PRESETS, formatPausedOn } from "../lib/dates";
import { themeAppEmbedDeepLinkUrl } from "../lib/theme-urls";
import { APP_NAME } from "../constants/branding";

export function DateRangeBar({
  preset,
  start,
  end,
}: {
  preset: string;
  start: string;
  end: string;
}) {
  return (
    <Form method="get">
      <s-stack direction="inline" gap="base" alignItems="end">
        <s-select name="range" label="Date range" value={preset}>
          {DATE_PRESETS.map((item) => (
            <s-option key={item.id} value={item.id}>
              {item.label}
            </s-option>
          ))}
        </s-select>
        {preset === "custom" ? (
          <>
            <s-date-field name="start" label="Start" value={start}></s-date-field>
            <s-date-field name="end" label="End" value={end}></s-date-field>
          </>
        ) : null}
        <s-button type="submit" variant="primary">
          Apply
        </s-button>
      </s-stack>
    </Form>
  );
}

export function Metric({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <s-box padding="base" background="subdued" border="base" borderRadius="base">
      <s-stack direction="block" gap="small">
        <s-text color="subdued">{label}</s-text>
        <s-heading>{value}</s-heading>
      </s-stack>
    </s-box>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const tone =
    status === "published" ? "success" : status === "paused" ? "warning" : "neutral";
  return <s-badge tone={tone}>{status}</s-badge>;
}

type AppLayoutData = {
  apiKey?: string;
  shop?: string;
  themeAppEmbedEnabled?: boolean;
};

export function AppEmbedSetupBanner() {
  const data = useRouteLoaderData("routes/app") as AppLayoutData | undefined;
  if (!data?.shop || !data?.apiKey || data.themeAppEmbedEnabled) return null;
  const href = themeAppEmbedDeepLinkUrl(data.shop, data.apiKey);

  return (
    <s-banner tone="info" heading="Turn on the storefront embed">
      <s-text>
        {APP_NAME} needs the theme app embed enabled once so popups can show on your
        store.{" "}
        <s-link href={href} target="_blank">
          Open theme editor
        </s-link>
        , toggle the embed on, and save.
      </s-text>
    </s-banner>
  );
}

export function MerchantPausedBanner({
  paused,
  pausedAt,
  timeZone,
}: {
  paused: boolean;
  pausedAt: string | null;
  timeZone: string;
}) {
  if (!paused) return null;
  const when = formatPausedOn(pausedAt, timeZone);
  return (
    <s-banner tone="warning" heading="Popups are paused">
      <s-text>
        {when ? `Paused on ${when}. ` : ""}
        No popups are showing on your storefront. Your campaigns are unchanged.
      </s-text>
    </s-banner>
  );
}

export function PageNote({ children }: { children: ReactNode }) {
  return <s-paragraph color="subdued">{children}</s-paragraph>;
}
