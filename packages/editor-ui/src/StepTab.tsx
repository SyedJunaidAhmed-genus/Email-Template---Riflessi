import type { ReactNode } from "react";

type Props = {
  active?: boolean;
  children: ReactNode;
  onClick: () => void;
};

export function StepTab({ active, children, onClick }: Props) {
  return (
    <button type="button" className={["ep-ui-step", active ? "is-on" : ""].filter(Boolean).join(" ")} onClick={onClick}>
      {children}
    </button>
  );
}
