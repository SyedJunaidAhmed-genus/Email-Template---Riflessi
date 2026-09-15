export function colorTokenLabel(key: string): string {
  const numbered = key.match(/^color[_-]?(\d+)$/i);
  if (numbered) return `Color ${numbered[1]}`;
  const imported = key.match(/^import_(\d+)$/i);
  if (imported) return `Import ${imported[1]}`;
  return key
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function normalizeThemeHex(value: string): string {
  const trimmed = value.trim();
  const short = trimmed.match(/^#([0-9a-f]{3})$/i);
  if (short) {
    const [, rgb] = short;
    return `#${[...rgb].map((char) => `${char}${char}`).join("")}`.toUpperCase();
  }
  if (/^#([0-9a-f]{6})$/i.test(trimmed)) return trimmed.toUpperCase();
  return trimmed;
}

export function hexForColorInput(value: string): string {
  const hex = normalizeThemeHex(value);
  return /^#[0-9A-F]{6}$/.test(hex) ? hex : "#000000";
}

export function nextColorTokenKey(colors: Record<string, string>): string {
  let n = 5;
  while (colors[`color${n}`]) n += 1;
  return `color${n}`;
}

export function sortThemeColorEntries(
  colors: Record<string, string>,
  required: readonly string[],
): Array<[string, string]> {
  const rest = Object.keys(colors).filter((key) => !required.includes(key));
  return [...required.filter((key) => key in colors), ...rest].map((key) => [key, colors[key]]);
}

export function isRequiredColorToken(key: string, required: readonly string[]): boolean {
  return required.includes(key);
}
