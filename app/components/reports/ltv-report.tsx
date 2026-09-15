import { ReportFilterBar } from "../report-filters";
import { ReportChrome } from "../report-chrome";
import { formatNumber } from "../../lib/format";
import { reportQuery } from "../../lib/report-types";
import { reportMoney, type ReportPageMeta } from "../../lib/report-view";
import { REPORT_EXPORT_MAX, type LtvFactRow } from "../../lib/attribution-report";

export type LtvReportData = ReportPageMeta & {
  currency: string;
  truncated: boolean;
  gameOptions: string[];
  rows: Array<LtvFactRow & { gameName: string; ltv: number }>;
};

export function LtvReportView({ data }: { data: LtvReportData }) {
  const csv = reportQuery({
    type: "ltv",
    rangePreset: data.range.preset,
    start: data.range.start,
    end: data.range.end,
    filters: data.filters,
    extra: { export: "csv" },
  });

  return (
    <ReportChrome type="ltv" csvHref={`?${csv}`}>
      {data.truncated ? (
        <s-banner tone="warning" heading="Export capped">
          Showing the first {formatNumber(REPORT_EXPORT_MAX)} rows. Export CSV emails a download link when the full
          file is over 5,000 rows.
        </s-banner>
      ) : null}
      <ReportFilterBar
        preset={data.range.preset}
        start={data.range.start}
        end={data.range.end}
        compareStart={data.range.compareStart}
        compareEnd={data.range.compareEnd}
        filters={data.filters}
        campaigns={data.campaigns}
        variants={data.variants}
        games={data.gameOptions}
        queued={data.queued}
        hiddenFields={{ type: "ltv" }}
      />
      <s-section heading="Results">
        {data.rows.length === 0 ? (
          <s-paragraph>No attributed customers in this range.</s-paragraph>
        ) : (
          <s-table>
            <s-table-header-row>
              <s-table-header>Capture month</s-table-header>
              <s-table-header>Campaign</s-table-header>
              <s-table-header>Game</s-table-header>
              <s-table-header>Subscribers</s-table-header>
              <s-table-header>Orders</s-table-header>
              <s-table-header>Revenue</s-table-header>
              <s-table-header>LTV</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {data.rows.map((row) => (
                <s-table-row key={`${row.captureMonth}:${row.campaignId}:${row.gameId}`}>
                  <s-table-cell>{row.captureMonth}</s-table-cell>
                  <s-table-cell>{row.campaignName || "—"}</s-table-cell>
                  <s-table-cell>{row.gameName}</s-table-cell>
                  <s-table-cell>{formatNumber(row.subscribers)}</s-table-cell>
                  <s-table-cell>{formatNumber(row.orders)}</s-table-cell>
                  <s-table-cell>{reportMoney(row.revenue, data.currency)}</s-table-cell>
                  <s-table-cell>{reportMoney(row.ltv, data.currency)}</s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        )}
      </s-section>
    </ReportChrome>
  );
}
