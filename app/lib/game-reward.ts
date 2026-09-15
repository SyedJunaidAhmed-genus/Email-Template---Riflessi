import {
  editorGame,
  labelForOutcomeKey,
  mergeGameConfig,
  rewardIdForOutcomeKey,
  winningOutcome,
} from "@email-popup/games";
import type { ElementNode, PopupDocument } from "@email-popup/schema";
import type { RewardRecord } from "./rewards";

function firstGameNode(node: ElementNode | undefined): ElementNode | null {
  if (!node) return null;
  if (node.type === "game") return node;
  for (const child of node.children || []) {
    const found = firstGameNode(child);
    if (found) return found;
  }
  return null;
}

export function firstGameConfig(document: PopupDocument): Record<string, unknown> | null {
  for (const step of document.steps) {
    const node = firstGameNode(step.content);
    if (!node) continue;
    const game = editorGame(String(node.props.gameId || ""));
    if (!game) {
      const raw = node.props.config;
      return raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
    }
    return mergeGameConfig(game.defaultConfig, node.props.config);
  }
  return null;
}

export function prizeLabelFromDocument(document: PopupDocument, outcomeKey = ""): string {
  const config = firstGameConfig(document);
  if (!config) return "";
  if (outcomeKey) return labelForOutcomeKey(config, outcomeKey);
  return winningOutcome(config)?.label || "";
}

export function sliceRewardIdFromDocument(document: PopupDocument, outcomeKey: string): string {
  const config = firstGameConfig(document);
  if (!config || !outcomeKey) return "";
  return rewardIdForOutcomeKey(config, outcomeKey);
}

export function previewExpressionValues(document: PopupDocument): Record<string, string> {
  const prize = prizeLabelFromDocument(document);
  return prize ? { prize } : {};
}

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parsePercentLabel(value: string): number | null {
  const match = value.trim().match(/^(\d+(?:\.\d+)?)\s*%$/);
  if (!match) return null;
  const n = Number(match[1]);
  return Number.isFinite(n) ? n : null;
}

export function matchRewardByRef(
  rewards: Array<Pick<RewardRecord, "id" | "name" | "kind" | "value">>,
  ref: string,
): string {
  const needle = ref.trim();
  if (!needle) return "";
  const byId = rewards.find((row) => row.id === needle);
  if (byId) return byId.id;
  const lower = needle.toLowerCase();
  const byName = rewards.find((row) => row.name.trim().toLowerCase() === lower);
  if (byName) return byName.id;
  const percent = parsePercentLabel(needle);
  if (percent == null) return "";
  const byValue = rewards.find((row) => row.kind === "percentage" && row.value === percent);
  return byValue?.id || "";
}

export function pickCaptureRewardId(
  rewards: Array<Pick<RewardRecord, "id" | "name" | "kind" | "value">>,
  sliceRewardRef: string,
  campaignRewardId: string,
): string {
  const fromSlice = matchRewardByRef(rewards, sliceRewardRef);
  if (fromSlice) return fromSlice;
  if (UUID.test(sliceRewardRef.trim())) return sliceRewardRef.trim();
  const fromCampaign = matchRewardByRef(rewards, campaignRewardId);
  if (fromCampaign) return fromCampaign;
  return campaignRewardId.trim();
}
