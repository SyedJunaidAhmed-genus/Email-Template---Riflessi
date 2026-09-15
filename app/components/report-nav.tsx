import type { ReactNode } from "react";
import { useSearchParams } from "react-router";
import { REPORT_TYPES, reportTypeHref, type ReportType } from "../lib/report-types";

export function ReportNav({ current }: { current: ReportType }): ReactNode {
  const [searchParams] = useSearchParams();
  const search = searchParams.toString();
  return (
    <s-stack direction="inline" gap="small">
      {REPORT_TYPES.map((item) => (
        <s-button
          key={item.id}
          href={reportTypeHref(item.id, search)}
          variant={item.id === current ? "primary" : "tertiary"}
        >
          {item.label}
        </s-button>
      ))}
    </s-stack>
  );
}
