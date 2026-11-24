import type { ReactNode } from "react";
import { Form, useRouteLoaderData } from "react-router";
import { DATE_PRESETS, formatPausedOn } from "../lib/dates";
import { themeAppEmbedDeepLinkUrl } from "../lib/theme-urls";
import { APP_NAME } from "../constants/branding";

export function DateRangeBar({
  preset,
  start,
  end,
  compareStart,
  compareEnd,
  hiddenFields,
}: {
  preset: string;
  start: string;
  end: string;
  compareStart?: string;
  compareEnd?: string;
  hiddenFields?: Record<string, string>;
}) {
  return (
    <Form method="get">
      {hiddenFields
        ? Object.entries(hiddenFields).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))
        : null}
      <s-stack direction="block" gap="small">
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
        {compareStart && compareEnd ? (
          <s-text color="subdued">
            Compare to previous period {compareStart} – {compareEnd}
          </s-text>
        ) : null}
      </s-stack>
    </Form>
  );
}

export function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const width = 88;
  const height = 28;
  const points = values
    .map((value, index) => {
      const x = (index / (values.length - 1)) * width;
      const y = height - 2 - ((value - min) / span) * (height - 4);
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <polyline fill="none" stroke="currentColor" strokeWidth="1.5" points={points} />
    </svg>
  );
}

export function Metric({
  label,
  value,
  delta,
  sparkline,
}: {
  label: string;
  value: string;
  delta?: string;
  sparkline?: number[];
}) {
  return (
    <s-box padding="base" background="subdued" border="base" borderRadius="base">
      <s-stack direction="block" gap="small">
        <s-text color="subdued">{label}</s-text>
        <s-heading>{value}</s-heading>
        {delta ? <s-text color="subdued">{delta}</s-text> : null}
        {sparkline && sparkline.length > 1 ? <Sparkline values={sparkline} /> : null}
      </s-stack>
    </s-box>
  );
}

function statusLabel(status: string): string {
  if (!status) return status;
  return status.charAt(0).toUpperCase() + status.slice(1).toLowerCase();
}

export function StatusBadge({ status }: { status: string }) {
  const tone =
    status === "published" ? "success" : status === "paused" ? "warning" : "neutral";
  return <s-badge tone={tone}>{statusLabel(status)}</s-badge>;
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
        , toggle {APP_NAME} on in App embeds, and save. Settings has
        step-by-step instructions, including how to turn it off and which pages it
        appears on.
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
