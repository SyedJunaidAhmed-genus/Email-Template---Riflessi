import type { ButtonHTMLAttributes, ReactNode } from "react";

export function Toolbar({ children }: { children: ReactNode }) {
  return (
    <div className="ep-ui-toolbar" role="toolbar">
      {children}
    </div>
  );
}

/** Groups related icon buttons so a long toolbar reads as segments, not a queue. */
export function ToolbarGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="ep-ui-toolbar__group" role="group" aria-label={label}>
      {children}
    </div>
  );
}

export function Divider() {
  return <span className="ep-ui-divider" aria-hidden />;
}

type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "aria-label"> & {
  label: string;
  active?: boolean;
  /** "md" is the 32px toolbar size; "sm" is the 24px size used inside list rows. */
  size?: "sm" | "md";
  disabledReason?: string;
  children: ReactNode;
};

export function IconButton({
  label,
  active,
  size = "md",
  disabledReason,
  className,
  disabled,
  title,
  children,
  ...rest
}: IconButtonProps) {
  const isDisabled = Boolean(disabled);
  return (
    <button
      {...rest}
      type="button"
      aria-label={label}
      aria-pressed={active === undefined ? undefined : active}
      disabled={isDisabled}
      title={isDisabled ? disabledReason || title || label : title || label}
      className={["ep-ui-iconbtn", `ep-ui-iconbtn--${size}`, active ? "is-on" : "", className]
        .filter(Boolean)
        .join(" ")}
    >
      {children}
    </button>
  );
}
