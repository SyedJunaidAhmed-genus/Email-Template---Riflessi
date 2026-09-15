import { ReportFilterBar } from "../report-filters";
import { ReportChrome } from "../report-chrome";
import { formatNumber, formatPercent } from "../../lib/format";
import { reportQuery } from "../../lib/report-types";
import { reportMoney, type ReportPageMeta } from "../../lib/report-view";
import type { GameReportRow } from "../../lib/game-report";

export type GamesReportData = ReportPageMeta & {
  currency: string;
  gameOptions: string[];
  conclusion: string;
  rows: GameReportRow[];
};

function formatRpi(value: number, currency: string): string {
  return reportMoney(value, currency);
}

function formatMs(ms: number | null): string {
  if (ms == null) return "—";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

export function GamesReportView({ data }: { data: GamesReportData }) {
  const csv = reportQuery({
    type: "games",
    rangePreset: data.range.preset,
    start: data.range.start,
    end: data.range.end,
    filters: data.filters,
    extra: { export: "csv" },
  });

  return (
    <ReportChrome type="games" csvHref={`?${csv}`} description={data.conclusion}>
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
        hiddenFields={{ type: "games" }}
      />
      <s-section heading="Results">
        {data.rows.length === 0 ? (
          <s-paragraph>No game impressions in this range.</s-paragraph>
        ) : (
          <s-table>
            <s-table-header-row>
              <s-table-header>Game</s-table-header>
              <s-table-header>Impressions</s-table-header>
              <s-table-header>Game start rate</s-table-header>
              <s-table-header>Completion rate</s-table-header>
              <s-table-header>Submit rate</s-table-header>
              <s-table-header>Email rate</s-table-header>
              <s-table-header>Revenue per impression</s-table-header>
              <s-table-header>Median time to complete</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {data.rows.map((row) => (
                <s-table-row key={row.gameId}>
                  <s-table-cell>{row.gameName}</s-table-cell>
                  <s-table-cell>{formatNumber(row.impressions)}</s-table-cell>
                  <s-table-cell>{formatPercent(row.startRate)}</s-table-cell>
                  <s-table-cell>{formatPercent(row.completionRate)}</s-table-cell>
                  <s-table-cell>{formatPercent(row.submitRate)}</s-table-cell>
                  <s-table-cell>{formatPercent(row.emailRate)}</s-table-cell>
                  <s-table-cell>
                    {row.revenuePerImpression == null
                      ? "—"
                      : formatRpi(row.revenuePerImpression, data.currency)}
                  </s-table-cell>
                  <s-table-cell>{formatMs(row.medianCompleteMs)}</s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        )}
      </s-section>
    </ReportChrome>
  );
}
