import type { HTMLAttributes, ReactNode } from "react";

type Props = HTMLAttributes<HTMLDivElement> & {
  depth: number;
  selected?: boolean;
  hovered?: boolean;
  label: string;
  typeLabel: string;
  icon?: ReactNode;
  trailing?: ReactNode;
  dropWhere?: "before" | "after" | "child" | null;
  onSelect: () => void;
  onHover?: () => void;
  onLeave?: () => void;
};

export function LayerRow({
  depth,
  selected,
  hovered,
  label,
  typeLabel,
  icon,
  trailing,
  dropWhere,
  onSelect,
  onHover,
  onLeave,
  className,
  ...rest
}: Props) {
  return (
    <div
      {...rest}
      role={rest.role ?? "treeitem"}
      tabIndex={rest.tabIndex ?? 0}
      aria-selected={selected}
      className={[
        "ep-ui-layer",
        selected ? "is-selected" : "",
        hovered ? "is-hovered" : "",
        dropWhere ? `is-drop-${dropWhere}` : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      style={{ ...rest.style, paddingLeft: 8 + depth * 14 }}
      onClick={onSelect}
      onMouseEnter={onHover}
      onMouseLeave={onLeave}
      onKeyDown={(event) => {
        rest.onKeyDown?.(event);
        if (event.defaultPrevented) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect();
        }
      }}
    >
      {icon ? (
        <span className="ep-ui-layer__icon" aria-hidden>
          {icon}
        </span>
      ) : null}
      <span className="ep-ui-layer__label">{label}</span>
      {typeLabel && typeLabel.toLowerCase() !== label.toLowerCase() ? (
        <span className="ep-ui-layer__type">{typeLabel}</span>
      ) : null}
      <span className="ep-ui-layer__tools">{trailing}</span>
    </div>
  );
}
