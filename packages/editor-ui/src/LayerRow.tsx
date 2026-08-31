import type { ReactNode } from "react";

type Props = {
  depth: number;
  selected?: boolean;
  label: string;
  typeLabel: string;
  trailing?: ReactNode;
  onSelect: () => void;
  onHover?: () => void;
};

export function LayerRow({
  depth,
  selected,
  label,
  typeLabel,
  trailing,
  onSelect,
  onHover,
}: Props) {
  return (
    <div
      className={["ep-ui-layer", selected ? "is-selected" : ""].filter(Boolean).join(" ")}
      style={{ paddingLeft: 8 + depth * 14 }}
      onClick={onSelect}
      onMouseEnter={onHover}
    >
      <span className="ep-ui-layer__label">{label}</span>
      <span className="ep-ui-layer__type">{typeLabel}</span>
      <span className="ep-ui-layer__tools">{trailing}</span>
    </div>
  );
}
