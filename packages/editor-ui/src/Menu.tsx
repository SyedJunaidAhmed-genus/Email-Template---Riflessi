import type { ReactNode } from "react";

export function Menu({ children }: { children: ReactNode }) {
  return (
    <div className="ep-ui-menu" role="menu">
      {children}
    </div>
  );
}

export function MenuItem({
  children,
  onClick,
}: {
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button type="button" role="menuitem" className="ep-ui-menu__item" onClick={onClick}>
      {children}
    </button>
  );
}
