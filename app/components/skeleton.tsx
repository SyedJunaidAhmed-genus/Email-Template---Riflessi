const SKELETON_CSS = `
.ep-skel-bar {
  display: block;
  height: 12px;
  max-width: 100%;
  border-radius: 4px;
  background: var(--p-color-bg-fill-tertiary, rgba(0, 0, 0, 0.08));
  animation: ep-skel 1.1s ease-in-out infinite;
}
.ep-skel-stack { display: grid; gap: 10px; }
@keyframes ep-skel {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.45; }
}
@media (prefers-reduced-motion: reduce) {
  .ep-skel-bar { animation: none; }
}
`;

function SkeletonStyles() {
  return <style>{SKELETON_CSS}</style>;
}

export function SkeletonBlock({
  height = 12,
  width = "100%",
}: {
  height?: number;
  width?: string;
}) {
  return <span className="ep-skel-bar" style={{ height, width }} aria-hidden="true" />;
}

export function SkeletonLines({
  count = 3,
  label = "Loading",
}: {
  count?: number;
  label?: string;
}) {
  return (
    <div className="ep-skel-stack" role="status" aria-busy="true" aria-label={label}>
      <SkeletonStyles />
      {Array.from({ length: count }, (_, index) => (
        <SkeletonBlock key={index} width={index === count - 1 ? "55%" : "100%"} />
      ))}
    </div>
  );
}

export function SkeletonTable({
  headers,
  rows = 6,
  label = "Loading",
}: {
  headers: string[];
  rows?: number;
  label?: string;
}) {
  return (
    <div role="status" aria-busy="true" aria-label={label}>
      <SkeletonStyles />
      <s-table>
        <s-table-header-row>
          {headers.map((header) => (
            <s-table-header key={header}>{header}</s-table-header>
          ))}
        </s-table-header-row>
        <s-table-body>
          {Array.from({ length: rows }, (_, row) => (
            <s-table-row key={row}>
              {headers.map((header, column) => (
                <s-table-cell key={header}>
                  <SkeletonBlock width={column === 0 ? "80%" : "48%"} />
                </s-table-cell>
              ))}
            </s-table-row>
          ))}
        </s-table-body>
      </s-table>
    </div>
  );
}

const DASHBOARD_METRICS = ["Emails captured", "SMS captured", "Submit rate", "Attributed revenue"];

const CAMPAIGN_TABLE_HEADERS = [
  "Name",
  "Status",
  "Impressions",
  "Submits",
  "Submit rate",
  "Emails",
  "SMS",
  "Codes issued",
  "Attributed revenue",
  "Trend",
];

export function DashboardSkeleton() {
  return (
    <s-stack direction="block" gap="large">
      <SkeletonStyles />
      <s-grid gridTemplateColumns="repeat(4, 1fr)" gap="base">
        {DASHBOARD_METRICS.map((label) => (
          <s-box key={label} padding="base" border="base" borderRadius="base">
            <s-stack direction="block" gap="small">
              <s-text color="subdued">{label}</s-text>
              <SkeletonBlock height={28} width="70%" />
            </s-stack>
          </s-box>
        ))}
      </s-grid>
      <div role="status" aria-busy="true" aria-label="Loading chart">
        <SkeletonBlock height={180} />
      </div>
      <s-section heading="Campaigns">
        <SkeletonTable headers={CAMPAIGN_TABLE_HEADERS} label="Loading campaigns" />
      </s-section>
    </s-stack>
  );
}

export function FieldSkeleton({ label }: { label: string }) {
  return (
    <s-stack direction="block" gap="small">
      <SkeletonStyles />
      <s-text>{label}</s-text>
      <SkeletonBlock height={36} />
    </s-stack>
  );
}
