import type { ButtonHTMLAttributes, ReactNode } from "react";

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> & {
  active?: boolean;
  children: ReactNode;
};

export function StepTab({ active, children, className, ...rest }: Props) {
  return (
    <button
      {...rest}
      type="button"
      aria-pressed={active}
      className={["ep-ui-step", active ? "is-on" : "", className].filter(Boolean).join(" ")}
    >
      {children}
    </button>
  );
}
