import type { ReactNode } from "react";
import { useState } from "react";
import { CaretDown, CaretRight } from "@phosphor-icons/react";

type Props = {
  title: string;
  count?: number;
  defaultOpen?: boolean;
  action?: ReactNode;
  children: ReactNode;
};

export function PanelSection({ title, count, defaultOpen = false, action, children }: Props) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="ep-ui-section">
      <div className="ep-ui-section__head-row">
        <button
          type="button"
          className="ep-ui-section__head"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          <span className="ep-ui-section__title">{title}</span>
          {typeof count === "number" ? <span className="ep-ui-section__count">{count}</span> : null}
          <span className="ep-ui-section__chevron" aria-hidden>
            {open ? <CaretDown size={16} weight="regular" /> : <CaretRight size={16} weight="regular" />}
          </span>
        </button>
        {action}
      </div>
      {open ? <div className="ep-ui-section__body">{children}</div> : null}
    </section>
  );
}
