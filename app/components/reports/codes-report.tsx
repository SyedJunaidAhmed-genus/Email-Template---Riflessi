import { ReportFilterBar } from "../report-filters";
import { ReportChrome } from "../report-chrome";
import { formatNumber, formatPercent } from "../../lib/format";
import { reportQuery } from "../../lib/report-types";
import { reportMoney, type ReportPageMeta } from "../../lib/report-view";
import { REPORT_EXPORT_MAX, type CodePerformanceRow } from "../../lib/attribution-report";

export type CodesReportData = ReportPageMeta & {
  currency: string;
  truncated: boolean;
  gameOptions: string[];
  storeAov: number | null;
  rows: CodePerformanceRow[];
};

export function CodesReportView({ data }: { data: CodesReportData }) {
  const csv = reportQuery({
    type: "codes",
    rangePreset: data.range.preset,
    start: data.range.start,
    end: data.range.end,
    filters: data.filters,
    extra: { export: "csv" },
  });
  const description = `Issued, redeemed, redemption rate, revenue, and average order value per reward, next to the store baseline AOV${
    data.storeAov == null ? "" : ` (${reportMoney(data.storeAov, data.currency)})`
  }.`;

  return (
    <ReportChrome type="codes" csvHref={`?${csv}`} description={description}>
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
        hiddenFields={{ type: "codes" }}
      />
      <s-section heading="Results">
        {data.rows.length === 0 ? (
          <s-paragraph>No codes issued in this range.</s-paragraph>
        ) : (
          <s-table>
            <s-table-header-row>
              <s-table-header>Reward</s-table-header>
              <s-table-header>Issued</s-table-header>
              <s-table-header>Redeemed</s-table-header>
              <s-table-header>Redemption rate</s-table-header>
              <s-table-header>Revenue</s-table-header>
              <s-table-header>Average order value</s-table-header>
              <s-table-header>Store baseline AOV</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {data.rows.map((row) => (
                <s-table-row key={row.rewardId}>
                  <s-table-cell>{row.rewardName}</s-table-cell>
                  <s-table-cell>{formatNumber(row.issued)}</s-table-cell>
                  <s-table-cell>{formatNumber(row.redeemed)}</s-table-cell>
                  <s-table-cell>{formatPercent(row.redemptionRate)}</s-table-cell>
                  <s-table-cell>{reportMoney(row.revenue, data.currency)}</s-table-cell>
                  <s-table-cell>
                    {row.averageOrderValue == null ? "—" : reportMoney(row.averageOrderValue, data.currency)}
                  </s-table-cell>
                  <s-table-cell>
                    {row.baselineAov == null ? "—" : reportMoney(row.baselineAov, data.currency)}
                  </s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        )}
      </s-section>
    </ReportChrome>
  );
}
