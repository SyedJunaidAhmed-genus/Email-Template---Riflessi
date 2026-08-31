import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost";

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "variant"> & {
  variant?: ButtonVariant;
  disabledReason?: string;
  children: ReactNode;
};

export function Button({
  variant = "secondary",
  disabledReason,
  className,
  disabled,
  title,
  children,
  ...rest
}: Props) {
  const isDisabled = Boolean(disabled);
  return (
    <button
      {...rest}
      type={rest.type ?? "button"}
      className={["ep-ui-btn", `ep-ui-btn--${variant}`, className].filter(Boolean).join(" ")}
      disabled={isDisabled}
      title={isDisabled ? disabledReason || title : title}
    >
      {children}
    </button>
  );
}
