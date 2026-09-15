import { ReportFilterBar } from "../report-filters";
import { ReportChrome } from "../report-chrome";
import { formatNumber } from "../../lib/format";
import { reportQuery, type ReportType } from "../../lib/report-types";
import { reportMoney, type ReportPageMeta } from "../../lib/report-view";
import { REPORT_EXPORT_MAX, type AttributedOrderRow } from "../../lib/attribution-report";

export type OrdersReportData = ReportPageMeta & {
  currency: string;
  truncated: boolean;
  gameOptions: string[];
  rows: AttributedOrderRow[];
};

export function OrdersReportView({
  type,
  empty,
  bannerTone,
  data,
}: {
  type: Extract<ReportType, "attributed" | "driven">;
  empty: string;
  bannerTone: "info" | "warning";
  data: OrdersReportData;
}) {
  const csv = reportQuery({
    type,
    rangePreset: data.range.preset,
    start: data.range.start,
    end: data.range.end,
    filters: data.filters,
    extra: { export: "csv" },
  });

  return (
    <ReportChrome type={type} csvHref={`?${csv}`}>
      {data.truncated ? (
        <s-banner tone={bannerTone} heading={bannerTone === "info" ? "Large table" : "Export capped"}>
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
        hiddenFields={{ type }}
      />
      <s-section heading="Results">
        {data.rows.length === 0 ? (
          <s-paragraph>{empty}</s-paragraph>
        ) : (
          <s-table>
            <s-table-header-row>
              <s-table-header>Order</s-table-header>
              <s-table-header>Date</s-table-header>
              <s-table-header>Subscriber email</s-table-header>
              <s-table-header>Campaign</s-table-header>
              <s-table-header>Variant</s-table-header>
              <s-table-header>Game</s-table-header>
              <s-table-header>Code used</s-table-header>
              <s-table-header>Order total</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {data.rows.map((row) => (
                <s-table-row key={row.shopifyOrderId}>
                  <s-table-cell>{row.shopifyOrderId}</s-table-cell>
                  <s-table-cell>{row.orderedAt.slice(0, 10)}</s-table-cell>
                  <s-table-cell>{row.subscriberEmail || "—"}</s-table-cell>
                  <s-table-cell>{row.campaignName || "—"}</s-table-cell>
                  <s-table-cell>{row.variantName || "—"}</s-table-cell>
                  <s-table-cell>{row.gameId || "—"}</s-table-cell>
                  <s-table-cell>{row.codeUsed || "—"}</s-table-cell>
                  <s-table-cell>{reportMoney(row.orderTotal, row.currencyCode || data.currency)}</s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        )}
      </s-section>
    </ReportChrome>
  );
}

export function AttributedReportView({ data }: { data: OrdersReportData }) {
  return (
    <OrdersReportView
      type="attributed"
      empty="No attributed orders in this range."
      bannerTone="info"
      data={data}
    />
  );
}

export function DrivenReportView({ data }: { data: OrdersReportData }) {
  return (
    <OrdersReportView
      type="driven"
      empty="No driven orders in this range."
      bannerTone="warning"
      data={data}
    />
  );
}
