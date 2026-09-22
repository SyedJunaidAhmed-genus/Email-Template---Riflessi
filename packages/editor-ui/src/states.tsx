import type { ReactNode } from "react";
import { Button } from "./Button";

export function EmptyState({
  sentence,
  action,
  onAction,
}: {
  sentence: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <div className="ep-ui-empty">
      <p>{sentence}</p>
      {action && onAction ? (
        <Button variant="primary" onClick={onAction}>
          {action}
        </Button>
      ) : null}
    </div>
  );
}

export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="ep-ui-skeleton" aria-hidden>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="ep-ui-skeleton__row" />
      ))}
    </div>
  );
}

export function SaveFailedBar({
  message = "Save failed. Retry to keep this change.",
  onRetry,
}: {
  message?: string;
  onRetry: () => void;
}) {
  return (
    <div className="ep-ui-savefail" role="alert">
      {message}
      <Button variant="secondary" onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  return <p className="ep-ui-error">{children}</p>;
}
