export const SYSTEM_FONTS = ["system-ui", "Arial", "Georgia", "Times New Roman", "Courier New"] as const;

export const GOOGLE_FONTS = [
  "Inter",
  "Poppins",
  "Roboto",
  "Open Sans",
  "Lato",
  "Montserrat",
  "Nunito",
  "Sora",
  "Work Sans",
  "DM Sans",
  "Outfit",
  "Plus Jakarta Sans",
  "Space Grotesk",
  "Manrope",
  "Raleway",
  "Oswald",
  "Playfair Display",
  "Merriweather",
  "Source Sans 3",
  "Figtree",
  "Karla",
  "Rubik",
  "Mulish",
  "Libre Franklin",
  "PT Sans",
  "Nunito Sans",
  "Barlow",
  "Archivo",
  "IBM Plex Sans",
  "Fraunces",
] as const;

export const FONT_CHOICES = [...SYSTEM_FONTS, ...GOOGLE_FONTS];

export function isSystemFont(family: string): boolean {
  return (SYSTEM_FONTS as readonly string[]).includes(family);
}

export function filterFonts(query: string): string[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...FONT_CHOICES];
  return FONT_CHOICES.filter((family) => family.toLowerCase().includes(needle));
}

export function nextStyleKey(bag: Record<string, unknown>, prefix: string): string {
  let n = 1;
  while (bag[`${prefix}${n}`]) n += 1;
  return `${prefix}${n}`;
}

export function textStyleSummary(
  style: { size: number; weight: number; fontRef: string },
  fonts: { display: { family: string }; body: { family: string } },
): string {
  const family = style.fontRef === "display" ? fonts.display.family : fonts.body.family;
  return `${style.size}px ${family} ${style.weight}`;
}
