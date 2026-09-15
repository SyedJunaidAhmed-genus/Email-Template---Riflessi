export function interpolateExpressions(
  content: string,
  enabled: boolean,
  values: Record<string, string>,
  fillKnown = false,
): string {
  if (!enabled && !fillKnown) return content;
  return content.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key: string) => {
    if (Object.prototype.hasOwnProperty.call(values, key)) return values[key] ?? "";
    if (enabled) return "";
    return match;
  });
}
