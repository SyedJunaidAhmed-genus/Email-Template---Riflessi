import type { ReactNode } from "react";

const LINKS = [
  { href: "/app/reports/games", label: "Games" },
  { href: "/app/reports/funnel", label: "Funnel" },
  { href: "/app/reports/attributed", label: "Attributed orders" },
  { href: "/app/reports/driven", label: "Driven orders" },
  { href: "/app/reports/ltv", label: "LTV" },
  { href: "/app/reports/codes", label: "Code performance" },
  { href: "/app/reports/answers", label: "Answers" },
  { href: "/app/reports/answer-performance", label: "Performance by answer" },
] as const;

export function ReportNav({ current }: { current: string }): ReactNode {
  return (
    <s-stack direction="inline" gap="base">
      {LINKS.map((link) =>
        link.href === current ? (
          <s-paragraph key={link.href}>{link.label}</s-paragraph>
        ) : (
          <s-link key={link.href} href={link.href}>
            {link.label}
          </s-link>
        ),
      )}
    </s-stack>
  );
}
