import { ReportFilterBar } from "../report-filters";
import { ReportChrome } from "../report-chrome";
import { formatNumber, formatPercent } from "../../lib/format";
import { reportQuery } from "../../lib/report-types";
import type { ReportPageMeta } from "../../lib/report-view";
import type { FunnelHop } from "../../lib/funnel";

export type FunnelReportData = ReportPageMeta & {
  gameOptions: string[];
  hops: FunnelHop[];
  drop: { key: string; label: string; dropOff: number | null } | null;
};

function conversionLabel(hop: FunnelHop): string {
  if (hop.key === "impression") return "100%";
  const rate = formatPercent(hop.rate);
  if (hop.rateOf === "starts") return `${rate} of starts`;
  return rate;
}

function dropLabel(hop: FunnelHop): string {
  if (hop.key === "impression" || hop.dropOff == null) return "—";
  return `▼ ${formatPercent(hop.dropOff)} dropped`;
}

export function FunnelReportView({ data }: { data: FunnelReportData }) {
  const csv = reportQuery({
    type: "funnel",
    rangePreset: data.range.preset,
    start: data.range.start,
    end: data.range.end,
    filters: data.filters,
    extra: { export: "csv" },
  });

  return (
    <ReportChrome type="funnel" csvHref={`?${csv}`}>
      {data.drop ? (
        <s-banner heading="Largest drop" tone="warning">
          {data.drop.label} — {formatPercent(data.drop.dropOff)} dropped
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
        hiddenFields={{ type: "funnel" }}
      />
      <s-section heading="Results">
        {data.hops.length === 0 ? (
          <s-paragraph>No variants in this shop yet.</s-paragraph>
        ) : (
          <s-table>
            <s-table-header-row>
              <s-table-header>Hop</s-table-header>
              <s-table-header>Count</s-table-header>
              <s-table-header>Conversion</s-table-header>
              <s-table-header>Drop-off</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {data.hops.map((hop) => (
                <s-table-row key={hop.key}>
                  <s-table-cell>
                    {hop.label}
                    {data.drop?.key === hop.key ? " — largest drop" : ""}
                  </s-table-cell>
                  <s-table-cell>{formatNumber(hop.count)}</s-table-cell>
                  <s-table-cell>{conversionLabel(hop)}</s-table-cell>
                  <s-table-cell>{dropLabel(hop)}</s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        )}
      </s-section>
    </ReportChrome>
  );
}
