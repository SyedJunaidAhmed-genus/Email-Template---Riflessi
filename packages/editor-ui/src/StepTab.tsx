import type { ButtonHTMLAttributes, ReactNode } from "react";

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> & {
  active?: boolean;
  icon?: ReactNode;
  index?: number;
  children: ReactNode;
};

export function StepTab({ active, icon, index, children, className, ...rest }: Props) {
  return (
    <button
      {...rest}
      type="button"
      aria-pressed={active}
      className={["ep-ui-step", active ? "is-on" : "", className].filter(Boolean).join(" ")}
    >
      {icon ? (
        <span className="ep-ui-step__icon" aria-hidden>
          {icon}
        </span>
      ) : null}
      {typeof index === "number" ? <span className="ep-ui-step__index">{index}</span> : null}
      <span className="ep-ui-step__label">{children}</span>
    </button>
  );
}
