import type { ReactNode } from "react";
import { ReportNav } from "./report-nav";
import { reportTypeMeta, type ReportType } from "../lib/report-types";

export function ReportChrome({
  type,
  csvHref,
  description,
  children,
}: {
  type: ReportType;
  csvHref: string;
  description?: ReactNode;
  children: ReactNode;
}): ReactNode {
  const meta = reportTypeMeta(type);
  return (
    <s-page heading="Reports">
      <s-button slot="primary-action" variant="primary" href={csvHref}>
        Export CSV
      </s-button>
      <s-stack direction="block" gap="large">
        <ReportNav current={type} />
        <s-stack direction="block" gap="small">
          <s-heading>{meta.heading}</s-heading>
          {description ? <s-text color="subdued">{description}</s-text> : <s-text color="subdued">{meta.description}</s-text>}
        </s-stack>
        {children}
      </s-stack>
    </s-page>
  );
}
