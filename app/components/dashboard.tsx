import type { ShopFactDay, CampaignTableRow, CampaignSortKey, IncrementalResult } from "../lib/dashboard";
import { formatMoney, formatNumber, formatPercent, formatSignedPercent } from "../lib/format";
import { StatusBadge } from "./ui";

export function IncrementalTile({
  result,
  sparkline,
  currency,
  delta,
}: {
  result: IncrementalResult;
  sparkline: number[];
  currency: string;
  delta?: string;
}) {
  const lift = result.ready && result.lift !== null ? formatSignedPercent(result.lift) : null;

  return (
    <s-box padding="base" background="subdued" border="base" borderRadius="base">
      <s-stack direction="block" gap="small">
        <s-text color="subdued">Incremental revenue</s-text>
        <s-heading>
          {result.ready
            ? `Incremental revenue added: ${formatMoney(result.incrementalRevenue, currency)}`
            : `Collecting data — about ${formatNumber(result.sessionsNeeded)} more sessions needed`}
        </s-heading>
        {result.ready && lift ? <s-text>{lift} lift</s-text> : null}
        {result.ready ? (
          <s-text color="subdued">
            {formatMoney(result.ciLow, currency)} – {formatMoney(result.ciHigh, currency)} (95% interval)
          </s-text>
        ) : null}
        {delta ? <s-text color="subdued">{delta}</s-text> : null}
        <s-paragraph>
          Visitors who saw a popup: {formatMoney(result.exposedRevenue, currency)} from{" "}
          {formatNumber(result.exposedSessions)} sessions
        </s-paragraph>
        <s-paragraph>
          Visitors who did not: {formatMoney(result.holdoutRevenue, currency)} from{" "}
          {formatNumber(result.holdoutSessions)} sessions
        </s-paragraph>
        {sparkline.length > 1 ? (
          <svg width="240" height="36" viewBox="0 0 240 36" aria-hidden="true">
            <polyline
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              points={sparkline
                .map((value, index) => {
                  const max = Math.max(...sparkline);
                  const min = Math.min(...sparkline);
                  const span = max - min || 1;
                  const x = (index / (sparkline.length - 1)) * 240;
                  const y = 34 - ((value - min) / span) * 32;
                  return `${x},${y}`;
                })
                .join(" ")}
            />
          </svg>
        ) : null}
      </s-stack>
    </s-box>
  );
}

export function CapturesChart({ days }: { days: ShopFactDay[] }) {
  const width = 720;
  const height = 220;
  const pad = { top: 16, right: 44, bottom: 28, left: 36 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const n = Math.max(days.length, 1);
  const maxCaptures = Math.max(...days.map((d) => d.emails_captured + d.sms_captured), 1);
  const maxImpressions = Math.max(...days.map((d) => d.impressions), 1);
  const barW = Math.max(2, (innerW / n) * 0.7);

  const impressionPoints = days
    .map((day, index) => {
      const x = pad.left + ((index + 0.5) / n) * innerW;
      const y = pad.top + innerH - (day.impressions / maxImpressions) * innerH;
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <s-box padding="base" border="base" borderRadius="base">
      <s-stack direction="block" gap="small">
        <s-heading>Daily captures</s-heading>
        <s-text color="subdued">Stacked email and SMS, with impressions on the right axis</s-text>
        <svg
          width="100%"
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="Daily email and SMS captures stacked, with impressions as a line"
        >
          {days.map((day, index) => {
            const x = pad.left + ((index + 0.5) / n) * innerW - barW / 2;
            const emailH = (day.emails_captured / maxCaptures) * innerH;
            const smsH = (day.sms_captured / maxCaptures) * innerH;
            const emailY = pad.top + innerH - emailH;
            const smsY = emailY - smsH;
            return (
              <g key={day.date}>
                <rect x={x} y={emailY} width={barW} height={emailH} fill="currentColor" opacity="0.85" />
                <rect x={x} y={smsY} width={barW} height={smsH} fill="currentColor" opacity="0.4" />
              </g>
            );
          })}
          <polyline fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 3" points={impressionPoints} />
          <text x={pad.left} y={12} fontSize="10" fill="currentColor">
            {formatNumber(maxCaptures)} captures
          </text>
          <text x={width - pad.right} y={12} fontSize="10" fill="currentColor" textAnchor="end">
            {formatNumber(maxImpressions)} views
          </text>
        </svg>
      </s-stack>
    </s-box>
  );
}

function sortHref(
  key: CampaignSortKey,
  currentKey: CampaignSortKey,
  currentDir: "asc" | "desc",
  baseQuery: URLSearchParams,
) {
  const next = new URLSearchParams(baseQuery);
  const dir = currentKey === key && currentDir === "desc" ? "asc" : "desc";
  next.set("sort", key);
  next.set("dir", dir);
  return `?${next.toString()}`;
}

function trendMark(trend: CampaignTableRow["trend"]) {
  if (trend === "up") return "↑";
  if (trend === "down") return "↓";
  return "→";
}

export function CampaignPerformanceTable({
  rows,
  sortKey,
  sortDir,
  currency,
  query,
}: {
  rows: CampaignTableRow[];
  sortKey: CampaignSortKey;
  sortDir: "asc" | "desc";
  currency: string;
  query: Record<string, string>;
}) {
  const params = new URLSearchParams(query);
  const csvQuery = new URLSearchParams(params);
  csvQuery.set("export", "csv");

  const columns: Array<{ key: CampaignSortKey; label: string }> = [
    { key: "name", label: "Name" },
    { key: "status", label: "Status" },
    { key: "impressions", label: "Impressions" },
    { key: "submits", label: "Submits" },
    { key: "submitRate", label: "Submit rate" },
    { key: "emails", label: "Emails" },
    { key: "sms", label: "SMS" },
    { key: "codes", label: "Codes issued" },
    { key: "revenue", label: "Attributed revenue" },
    { key: "trend", label: "Trend" },
  ];

  return (
    <s-section heading="Campaigns">
      <s-stack direction="block" gap="small">
        <s-link href={`?${csvQuery.toString()}`}>Export CSV</s-link>
        {rows.length === 0 ? (
          <s-paragraph>No campaigns yet.</s-paragraph>
        ) : (
          <s-table>
            <s-table-header-row>
              {columns.map((col) => (
                <s-table-header key={col.key}>
                  <s-link href={sortHref(col.key, sortKey, sortDir, params)}>{col.label}</s-link>
                </s-table-header>
              ))}
            </s-table-header-row>
            <s-table-body>
              {rows.map((row) => (
                <s-table-row key={row.id}>
                  <s-table-cell>
                    <s-link href={`/app/campaigns/${row.id}`}>{row.name}</s-link>
                  </s-table-cell>
                  <s-table-cell>
                    <StatusBadge status={row.status} />
                  </s-table-cell>
                  <s-table-cell>{formatNumber(row.impressions)}</s-table-cell>
                  <s-table-cell>{formatNumber(row.submits)}</s-table-cell>
                  <s-table-cell>{formatPercent(row.submitRate)}</s-table-cell>
                  <s-table-cell>{formatNumber(row.emails)}</s-table-cell>
                  <s-table-cell>{formatNumber(row.sms)}</s-table-cell>
                  <s-table-cell>{formatNumber(row.codesIssued)}</s-table-cell>
                  <s-table-cell>{formatMoney(row.attributedRevenue, currency)}</s-table-cell>
                  <s-table-cell>{trendMark(row.trend)}</s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        )}
      </s-stack>
    </s-section>
  );
}
