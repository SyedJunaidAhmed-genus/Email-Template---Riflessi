import { useEffect, useState } from "react";

export type ToastTone = "ok" | "danger";

export type ToastItem = {
  id: string;
  tone: ToastTone;
  message: string;
};

export function ToastStack({
  items,
  onDismiss,
}: {
  items: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  const shown = items.slice(0, 2);
  return (
    <div className="ep-ui-toasts" aria-live="polite">
      {shown.map((item) => (
        <Toast key={item.id} item={item} onDismiss={onDismiss} />
      ))}
    </div>
  );
}

function Toast({ item, onDismiss }: { item: ToastItem; onDismiss: (id: string) => void }) {
  useEffect(() => {
    const timer = window.setTimeout(() => onDismiss(item.id), 4000);
    return () => window.clearTimeout(timer);
  }, [item.id, onDismiss]);
  return (
    <div className={`ep-ui-toast ep-ui-toast--${item.tone}`} role="status">
      {item.message}
    </div>
  );
}

export function useToasts() {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = (tone: ToastTone, message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setItems((current) => [...current, { id, tone, message }].slice(-2));
  };
  return {
    items,
    push,
    dismiss: (id: string) => setItems((current) => current.filter((item) => item.id !== id)),
  };
}
