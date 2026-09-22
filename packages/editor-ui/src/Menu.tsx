import { useEffect, useRef, type ReactNode } from "react";

export function Menu({
  label,
  align = "right",
  onClose,
  children,
}: {
  label?: string;
  align?: "left" | "right";
  onClose?: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!onClose) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      const items = Array.from(
        ref.current?.querySelectorAll<HTMLButtonElement>("[role=menuitem]:not(:disabled)") ?? [],
      );
      if (!items.length) return;
      event.preventDefault();
      const at = items.indexOf(document.activeElement as HTMLButtonElement);
      const step = event.key === "ArrowDown" ? 1 : -1;
      const next = at < 0 ? (step > 0 ? 0 : items.length - 1) : (at + step + items.length) % items.length;
      items[next].focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) onClose();
    };
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      className={["ep-ui-menu", `ep-ui-menu--${align}`].join(" ")}
      role="menu"
      aria-label={label}
    >
      {children}
    </div>
  );
}

export function MenuItem({
  children,
  icon,
  tone,
  shortcut,
  disabled,
  disabledReason,
  onClick,
}: {
  children: ReactNode;
  icon?: ReactNode;
  tone?: "danger";
  shortcut?: string;
  disabled?: boolean;
  disabledReason?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      title={disabled ? disabledReason : undefined}
      className={["ep-ui-menu__item", tone === "danger" ? "is-danger" : ""].filter(Boolean).join(" ")}
      onClick={onClick}
    >
      {icon ? (
        <span className="ep-ui-menu__icon" aria-hidden>
          {icon}
        </span>
      ) : null}
      <span className="ep-ui-menu__label">{children}</span>
      {shortcut ? <span className="ep-ui-menu__shortcut">{shortcut}</span> : null}
    </button>
  );
}
