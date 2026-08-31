import type { ReactNode } from "react";

export function Toolbar({ children }: { children: ReactNode }) {
  return (
    <div className="ep-ui-toolbar" role="toolbar">
      {children}
    </div>
  );
}

export function IconButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" className="ep-ui-iconbtn" aria-label={label} onClick={onClick}>
      {children}
    </button>
  );
}
