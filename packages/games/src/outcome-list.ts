export type OutcomeRow = {
  key: string;
  label: string;
  weight: number;
  minScore?: number;
  rewardId?: string;
};

export function parseOutcomeRows(value: unknown): OutcomeRow[] {
  if (!Array.isArray(value)) return [];
  return value.map((row, index) => {
    const rec = row && typeof row === "object" ? (row as Record<string, unknown>) : {};
    const weight = Number(rec.weight);
    const minScore = rec.minScore == null ? undefined : Number(rec.minScore);
    return {
      ...rec,
      key: String(rec.key || `o_${index + 1}`),
      label: String(rec.label || ""),
      weight: Number.isFinite(weight) ? Math.min(100, Math.max(0, weight)) : 0,
      minScore: Number.isFinite(minScore) ? Math.max(0, minScore as number) : undefined,
      rewardId: rec.rewardId ? String(rec.rewardId) : undefined,
    };
  });
}

export function addOutcome(rows: OutcomeRow[], maxItems: number): OutcomeRow[] {
  if (rows.length >= maxItems) return rows;
  const n = rows.length + 1;
  return [
    ...rows,
    {
      key: `o_${n}_${rows.length}`,
      label: "10% OFF",
      weight: 0,
    },
  ];
}

export function removeOutcome(rows: OutcomeRow[], index: number, minItems: number): OutcomeRow[] {
  if (rows.length <= minItems) return rows;
  return rows.filter((_, i) => i !== index);
}

export function moveOutcome(rows: OutcomeRow[], index: number, direction: -1 | 1): OutcomeRow[] {
  const next = index + direction;
  if (next < 0 || next >= rows.length) return rows;
  const copy = rows.slice();
  const [row] = copy.splice(index, 1);
  copy.splice(next, 0, row!);
  return copy;
}

export function patchOutcome(
  rows: OutcomeRow[],
  index: number,
  patch: Partial<Pick<OutcomeRow, "label" | "weight" | "rewardId" | "minScore">>,
): OutcomeRow[] {
  return rows.map((row, i) => {
    if (i !== index) return row;
    const weight = patch.weight == null ? row.weight : Math.min(100, Math.max(0, Number(patch.weight) || 0));
    const minScore =
      patch.minScore == null ? row.minScore : Math.max(0, Number(patch.minScore) || 0);
    const rewardId = patch.rewardId === "" ? undefined : patch.rewardId ?? row.rewardId;
    return { ...row, ...patch, weight, minScore, rewardId };
  });
}
