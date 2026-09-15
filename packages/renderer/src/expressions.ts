export function interpolateExpressions(
  content: string,
  enabled: boolean,
  values: Record<string, string>,
): string {
  if (!enabled) return content;
  return content.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key: string) => values[key] ?? "");
}
