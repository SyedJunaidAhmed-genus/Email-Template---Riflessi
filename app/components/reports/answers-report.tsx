import { ReportFilterBar } from "../report-filters";
import { ReportChrome } from "../report-chrome";
import { formatNumber, formatPercent } from "../../lib/format";
import { reportQuery } from "../../lib/report-types";
import { reportMoney, type ReportPageMeta } from "../../lib/report-view";
import type { AnswerPerformanceRow, AnswerShareRow } from "../../lib/answers";

export type AnswersReportData = ReportPageMeta & {
  games: string[];
  rows: AnswerShareRow[];
};

export type AnswerPerformanceReportData = ReportPageMeta & {
  currency: string;
  games: string[];
  rows: AnswerPerformanceRow[];
};

export function AnswersReportView({ data }: { data: AnswersReportData }) {
  const csv = reportQuery({
    type: "answers",
    rangePreset: data.range.preset,
    start: data.range.start,
    end: data.range.end,
    filters: data.filters,
    extra: { export: "csv" },
  });

  return (
    <ReportChrome type="answers" csvHref={`?${csv}`}>
      <ReportFilterBar
        preset={data.range.preset}
        start={data.range.start}
        end={data.range.end}
        compareStart={data.range.compareStart}
        compareEnd={data.range.compareEnd}
        filters={data.filters}
        campaigns={data.campaigns}
        variants={data.variants}
        games={data.games}
        queued={data.queued}
        hiddenFields={{ type: "answers" }}
      />
      <s-section heading="Results">
        {data.rows.length === 0 ? (
          <s-paragraph>No answers in this range.</s-paragraph>
        ) : (
          <s-table>
            <s-table-header-row>
              <s-table-header>Question</s-table-header>
              <s-table-header>Answer</s-table-header>
              <s-table-header>Count</s-table-header>
              <s-table-header>Share</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {data.rows.map((row) => (
                <s-table-row key={`${row.questionKey}:${row.answerKey}`}>
                  <s-table-cell>{row.questionText}</s-table-cell>
                  <s-table-cell>{row.answerLabel}</s-table-cell>
                  <s-table-cell>{formatNumber(row.count)}</s-table-cell>
                  <s-table-cell>{formatPercent(row.share)}</s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        )}
      </s-section>
    </ReportChrome>
  );
}

export function AnswerPerformanceReportView({ data }: { data: AnswerPerformanceReportData }) {
  const csv = reportQuery({
    type: "answer-performance",
    rangePreset: data.range.preset,
    start: data.range.start,
    end: data.range.end,
    filters: data.filters,
    extra: { export: "csv" },
  });

  return (
    <ReportChrome type="answer-performance" csvHref={`?${csv}`}>
      <ReportFilterBar
        preset={data.range.preset}
        start={data.range.start}
        end={data.range.end}
        compareStart={data.range.compareStart}
        compareEnd={data.range.compareEnd}
        filters={data.filters}
        campaigns={data.campaigns}
        variants={data.variants}
        games={data.games}
        queued={data.queued}
        hiddenFields={{ type: "answer-performance" }}
      />
      <s-section heading="Results">
        {data.rows.length === 0 ? (
          <s-paragraph>No answers in this range.</s-paragraph>
        ) : (
          <s-table>
            <s-table-header-row>
              <s-table-header>Question</s-table-header>
              <s-table-header>Answer</s-table-header>
              <s-table-header>Count</s-table-header>
              <s-table-header>Submit rate</s-table-header>
              <s-table-header>Revenue per impression</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {data.rows.map((row) => (
                <s-table-row key={`${row.questionKey}:${row.answerKey}`}>
                  <s-table-cell>{row.questionText}</s-table-cell>
                  <s-table-cell>{row.answerLabel}</s-table-cell>
                  <s-table-cell>{formatNumber(row.count)}</s-table-cell>
                  <s-table-cell>{formatPercent(row.submitRate)}</s-table-cell>
                  <s-table-cell>
                    {row.revenuePerImpression == null
                      ? "—"
                      : reportMoney(row.revenuePerImpression, data.currency)}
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
