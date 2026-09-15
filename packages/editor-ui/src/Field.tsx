import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";
import { CaretDown } from "@phosphor-icons/react";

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

export function NumberInput({
  unit,
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { unit?: string }) {
  if (!unit) return <TextInput {...props} className={className} />;
  return (
    <span className="ep-ui-input-wrap">
      <input {...props} className={["ep-ui-input", className].filter(Boolean).join(" ")} />
      <span className="ep-ui-input__unit">{unit}</span>
    </span>
  );
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className="ep-ui-select">
      <select
        {...props}
        className={["ep-ui-input", "ep-ui-input--select", props.className].filter(Boolean).join(" ")}
      />
      <CaretDown className="ep-ui-select__caret" size={16} weight="regular" aria-hidden />
    </span>
  );
}
