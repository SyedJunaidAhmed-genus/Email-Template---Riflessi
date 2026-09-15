export const CAMPAIGN_LIST_PAGE_SIZE = 50;

export function parseCampaignListPage(raw: unknown): number {
  const page = Number(raw || 1);
  return Number.isFinite(page) && page >= 1 ? Math.floor(page) : 1;
}
