import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";

type FieldProps = {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
};

export function Field({ label, hint, error, children }: FieldProps) {
  return (
    <label className={["ep-ui-field", error ? "is-error" : ""].filter(Boolean).join(" ")}>
      <span className="ep-ui-field__label">{label}</span>
      {children}
      {error ? <span className="ep-ui-field__error">{error}</span> : hint ? (
        <span className="ep-ui-field__hint">{hint}</span>
      ) : null}
    </label>
  );
}

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={["ep-ui-input", props.className].filter(Boolean).join(" ")} />;
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={["ep-ui-input", props.className].filter(Boolean).join(" ")} />;
}
