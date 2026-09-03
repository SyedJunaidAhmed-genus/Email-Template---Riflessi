import type { ElementNode, PopupDocument } from "@email-popup/schema";

export type AnswerOptionMeta = { value: string; label: string };

export type AnswerQuestionMeta = {
  stepId: string;
  questionKey: string;
  questionText: string;
  options: AnswerOptionMeta[];
};

export type AnswerFactCounts = {
  questionKey: string;
  answerKey: string;
  count: number;
  submits: number;
  attributedRevenue: number;
};

export type AnswerShareRow = {
  questionKey: string;
  questionText: string;
  answerKey: string;
  answerLabel: string;
  count: number;
  share: number;
};

export type AnswerPerformanceRow = {
  questionKey: string;
  questionText: string;
  answerKey: string;
  answerLabel: string;
  count: number;
  submits: number;
  submitRate: number;
  attributedRevenue: number;
  revenuePerImpression: number | null;
};

export function questionsFromDocument(document: PopupDocument): AnswerQuestionMeta[] {
  const questions: AnswerQuestionMeta[] = [];
  for (const step of document.steps) {
    walkQuestions(step.content, step.id, questions);
  }
  return questions;
}

function walkQuestions(node: ElementNode | undefined, stepId: string, out: AnswerQuestionMeta[]): void {
  if (!node) return;
  if (node.type === "choice_group") {
    const questionKey = String(node.props.questionKey || "").trim();
    const questionText = String(node.props.questionText || questionKey);
    if (questionKey) {
      const options: AnswerOptionMeta[] = [];
      for (const child of node.children ?? []) {
        if (child.type !== "choice") continue;
        const value = String(child.props.value || "").trim();
        if (!value) continue;
        options.push({ value, label: String(child.props.label || value) });
      }
      out.push({ stepId, questionKey, questionText, options });
    }
  }
  for (const child of node.children ?? []) walkQuestions(child, stepId, out);
}

export function mergeAnswerQuestions(lists: unknown[]): AnswerQuestionMeta[] {
  const byKey = new Map<string, AnswerQuestionMeta>();
  for (const raw of lists) {
    for (const question of parseAnswerQuestions(raw)) {
      const existing = byKey.get(question.questionKey);
      if (!existing) {
        byKey.set(question.questionKey, {
          ...question,
          options: [...question.options],
        });
        continue;
      }
      const seen = new Set(existing.options.map((option) => option.value));
      for (const option of question.options) {
        if (seen.has(option.value)) continue;
        existing.options.push(option);
        seen.add(option.value);
      }
    }
  }
  return [...byKey.values()];
}

export function parseAnswerQuestions(raw: unknown): AnswerQuestionMeta[] {
  if (!Array.isArray(raw)) return [];
  const questions: AnswerQuestionMeta[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const rec = row as Record<string, unknown>;
    const stepId = String(rec.stepId || rec.step_id || "");
    const questionKey = String(rec.questionKey || rec.question_key || "");
    const questionText = String(rec.questionText || rec.question_text || questionKey);
    if (!stepId || !questionKey) continue;
    const options: AnswerOptionMeta[] = [];
    if (Array.isArray(rec.options)) {
      for (const opt of rec.options) {
        if (!opt || typeof opt !== "object") continue;
        const value = String((opt as { value?: unknown }).value || "");
        if (!value) continue;
        options.push({
          value,
          label: String((opt as { label?: unknown }).label || value),
        });
      }
    }
    questions.push({ stepId, questionKey, questionText, options });
  }
  return questions;
}

export function stepIdForQuestion(questions: AnswerQuestionMeta[], questionKey: string): string {
  return questions.find((row) => row.questionKey === questionKey)?.stepId || questionKey;
}

export function answerPairs(answers: Record<string, unknown>): Array<{ questionKey: string; value: string }> {
  const pairs: Array<{ questionKey: string; value: string }> = [];
  for (const [questionKey, raw] of Object.entries(answers)) {
    if (questionKey === "game_result") continue;
    for (const value of String(raw ?? "")
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean)) {
      pairs.push({ questionKey, value });
    }
  }
  return pairs;
}

export function buildAnswerShares(
  questions: AnswerQuestionMeta[],
  facts: AnswerFactCounts[],
): AnswerShareRow[] {
  const totals = new Map<string, number>();
  for (const fact of facts) {
    totals.set(fact.questionKey, (totals.get(fact.questionKey) ?? 0) + fact.count);
  }
  const rows: AnswerShareRow[] = [];
  const seen = new Set<string>();
  for (const question of questions) {
    const options = question.options.length
      ? question.options
      : uniqueFacts(facts, question.questionKey).map((fact) => ({
          value: fact.answerKey,
          label: fact.answerKey,
        }));
    for (const option of options) {
      const fact = facts.find(
        (row) => row.questionKey === question.questionKey && row.answerKey === option.value,
      );
      const count = fact?.count ?? 0;
      const total = totals.get(question.questionKey) ?? 0;
      seen.add(`${question.questionKey}:${option.value}`);
      rows.push({
        questionKey: question.questionKey,
        questionText: question.questionText,
        answerKey: option.value,
        answerLabel: option.label,
        count,
        share: total ? count / total : 0,
      });
    }
  }
  for (const fact of facts) {
    const key = `${fact.questionKey}:${fact.answerKey}`;
    if (seen.has(key)) continue;
    const total = totals.get(fact.questionKey) ?? 0;
    rows.push({
      questionKey: fact.questionKey,
      questionText: fact.questionKey,
      answerKey: fact.answerKey,
      answerLabel: fact.answerKey,
      count: fact.count,
      share: total ? fact.count / total : 0,
    });
  }
  return rows;
}

export function buildAnswerPerformance(
  questions: AnswerQuestionMeta[],
  facts: AnswerFactCounts[],
): AnswerPerformanceRow[] {
  return buildAnswerShares(questions, facts).map((row) => {
    const fact = facts.find(
      (item) => item.questionKey === row.questionKey && item.answerKey === row.answerKey,
    );
    const count = fact?.count ?? row.count;
    const submits = fact?.submits ?? 0;
    const revenue = fact?.attributedRevenue ?? 0;
    return {
      questionKey: row.questionKey,
      questionText: row.questionText,
      answerKey: row.answerKey,
      answerLabel: row.answerLabel,
      count,
      submits,
      submitRate: count ? submits / count : 0,
      attributedRevenue: revenue,
      revenuePerImpression: count ? revenue / count : null,
    };
  });
}

function uniqueFacts(facts: AnswerFactCounts[], questionKey: string): AnswerFactCounts[] {
  return facts.filter((row) => row.questionKey === questionKey);
}

export function answersCsv(rows: AnswerShareRow[]): string {
  const lines = ["Question,Answer,Count,Share"];
  for (const row of rows) {
    lines.push(
      [csvCell(row.questionText), csvCell(row.answerLabel), row.count, row.share].join(","),
    );
  }
  return `${lines.join("\n")}\n`;
}

export function answerPerformanceCsv(rows: AnswerPerformanceRow[]): string {
  const lines = ["Question,Answer,Count,Submits,Submit rate,Revenue,Revenue per impression"];
  for (const row of rows) {
    lines.push(
      [
        csvCell(row.questionText),
        csvCell(row.answerLabel),
        row.count,
        row.submits,
        row.submitRate,
        row.attributedRevenue,
        row.revenuePerImpression ?? "",
      ].join(","),
    );
  }
  return `${lines.join("\n")}\n`;
}

function csvCell(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}
