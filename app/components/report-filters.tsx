import { Form } from "react-router";
import { DATE_PRESETS } from "../lib/dates";
import type { ReportFilters } from "../lib/report-filters";
import { exportQueuedCopy } from "../lib/report-export";

export type FilterOption = { id: string; name: string; campaignId?: string };

export function ReportFilterBar({
  preset,
  start,
  end,
  compareStart,
  compareEnd,
  filters,
  campaigns,
  variants,
  games,
  hiddenFields,
  queued,
  shopEmail,
  showCompare,
}: {
  preset: string;
  start: string;
  end: string;
  compareStart?: string;
  compareEnd?: string;
  filters: ReportFilters;
  campaigns: FilterOption[];
  variants: FilterOption[];
  games: string[];
  hiddenFields?: Record<string, string>;
  queued?: boolean;
  shopEmail?: string | null;
  showCompare?: boolean;
}) {
  const visibleVariants = filters.campaignId
    ? variants.filter((row) => row.campaignId === filters.campaignId)
    : variants;
  return (
    <Form method="get">
      {hiddenFields
        ? Object.entries(hiddenFields).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))
        : null}
      <s-section heading="Filters">
        <s-stack direction="block" gap="base">
          <s-grid gridTemplateColumns="repeat(auto-fit, minmax(220px, 1fr))" gap="base">
            <s-select name="range" label="Date range" value={preset}>
              {DATE_PRESETS.map((item) => (
                <s-option key={item.id} value={item.id}>
                  {item.label}
                </s-option>
              ))}
            </s-select>
            {preset === "custom" ? (
              <>
                <s-date-field name="start" label="Start" value={start}></s-date-field>
                <s-date-field name="end" label="End" value={end}></s-date-field>
              </>
            ) : null}
            {showCompare ? (
              <s-select name="compare" label="Compare to previous period" value={filters.compare ? "1" : "0"}>
                <s-option value="1">Yes</s-option>
                <s-option value="0">No</s-option>
              </s-select>
            ) : null}
            <s-select name="campaign" label="Campaign" value={filters.campaignId || "all"}>
              <s-option value="all">All campaigns</s-option>
              {campaigns.map((campaign) => (
                <s-option key={campaign.id} value={campaign.id}>
                  {campaign.name}
                </s-option>
              ))}
            </s-select>
            <s-select name="variant" label="Variant" value={filters.variantId || "all"}>
              <s-option value="all">All variants</s-option>
              {visibleVariants.map((variant) => (
                <s-option key={variant.id} value={variant.id}>
                  {variant.name}
                </s-option>
              ))}
            </s-select>
            <s-select name="game" label="Game" value={filters.gameId || "all"}>
              <s-option value="all">All games</s-option>
              {games.map((game) => (
                <s-option key={game} value={game}>
                  {game}
                </s-option>
              ))}
            </s-select>
            <s-select name="device" label="Device" value={filters.device}>
              <s-option value="all">All devices</s-option>
              <s-option value="mobile">Mobile</s-option>
              <s-option value="desktop">Desktop</s-option>
              <s-option value="tablet">Tablet</s-option>
            </s-select>
            <s-select name="visitor" label="Visitor" value={filters.visitorType}>
              <s-option value="all">New and returning</s-option>
              <s-option value="new">New</s-option>
              <s-option value="returning">Returning</s-option>
            </s-select>
            <s-text-field name="country" label="Country" value={filters.country} placeholder="US"></s-text-field>
            <s-text-field name="utm_source" label="UTM source" value={filters.utmSource}></s-text-field>
            <s-text-field name="utm_medium" label="UTM medium" value={filters.utmMedium}></s-text-field>
            <s-text-field name="utm_campaign" label="UTM campaign" value={filters.utmCampaign}></s-text-field>
            <s-text-field name="page_type" label="Page type" value={filters.pageType} placeholder="product"></s-text-field>
          </s-grid>
          <s-stack direction="inline" gap="base" justifyContent="end">
            <s-button type="submit" variant="primary">
              Apply
            </s-button>
          </s-stack>
          {queued ? (
            <s-banner tone="info" heading="Export started">
              {exportQueuedCopy(shopEmail)}
            </s-banner>
          ) : null}
          {showCompare && filters.compare && compareStart && compareEnd ? (
            <s-text color="subdued">
              Compare to previous period {compareStart} – {compareEnd}
            </s-text>
          ) : null}
        </s-stack>
      </s-section>
    </Form>
  );
}
