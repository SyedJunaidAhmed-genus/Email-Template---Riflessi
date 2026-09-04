export function polarisString(event: Event): string {
  const current = event.currentTarget as { value?: string } | null;
  const target = event.target as { value?: string } | null;
  return String(current?.value ?? target?.value ?? "");
}

export function polarisChecked(event: Event): boolean {
  const current = event.currentTarget as { checked?: boolean } | null;
  const target = event.target as { checked?: boolean } | null;
  return Boolean(current?.checked ?? target?.checked);
}
