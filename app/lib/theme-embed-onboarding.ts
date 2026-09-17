import { APP_NAME } from "../constants/branding.ts";

export type ThemeAppEmbedTheme = {
  id: string;
  name: string;
  role: string;
};

const SKIP_THEME_ROLES = new Set(["ARCHIVED", "LOCKED"]);

export function isSelectableThemeRole(role: string): boolean {
  return !SKIP_THEME_ROLES.has(String(role || "").toUpperCase());
}

export function themeRoleLabel(role: string): string {
  switch (String(role || "").toUpperCase()) {
    case "MAIN":
      return "Live";
    case "UNPUBLISHED":
      return "Unpublished";
    case "DEVELOPMENT":
      return "Development";
    case "DEMO":
      return "Demo";
    default:
      return role || "Theme";
  }
}

export function themeRoleRank(role: string): number {
  switch (String(role || "").toUpperCase()) {
    case "MAIN":
      return 0;
    case "DEVELOPMENT":
      return 1;
    case "UNPUBLISHED":
      return 2;
    default:
      return 3;
  }
}

export function defaultThemeAppEmbedThemeId(themes: ThemeAppEmbedTheme[]): string {
  const live = themes.find((theme) => String(theme.role).toUpperCase() === "MAIN");
  return live?.id || themes[0]?.id || "";
}

export function themeOptionLabel(theme: ThemeAppEmbedTheme): string {
  return `${theme.name} · ${themeRoleLabel(theme.role)}`;
}

export const THEME_APP_EMBED_ONBOARDING = {
  heading: "Enable the app embed",
  intro: `${APP_NAME} uses a theme app embed, not an app block. Turn the embed on for a theme so popups can show on that storefront. It works on every Shopify theme, including vintage themes.`,
  themeLabel: "Theme to add the embed to",
  themeHelp:
    "Choose the theme where you want popups to appear. Use your live theme for customers, or a draft or development theme to preview first.",
  noThemes:
    "Themes could not be loaded here. The button below opens the theme editor for your current live theme.",
  activateHeading: "Turn the embed on",
  activateSteps: [
    `Choose a theme, then open the theme editor. In the app, the Open theme editor link opens App embeds with ${APP_NAME} ready to activate.`,
    `Toggle ${APP_NAME} on.`,
    "Save. Preview the change before you publish if you are editing an unpublished theme.",
  ],
  deactivateHeading: "Turn the embed off",
  deactivateSteps: [
    "Open Online Store → Themes and customize the same theme.",
    "Open App embeds in the theme editor.",
    `Toggle ${APP_NAME} off, then save.`,
  ],
  templatesHeading: "Where it appears",
  templatesBody: `Once the embed is on, it loads on every Online Store template for that theme: home, product, collection, cart, page, blog, search, 404, and the password page. It does not run in checkout. Campaign targeting in ${APP_NAME} still controls which of those pages show a popup.`,
  configureHeading: "Configure the embed",
  configureBody: `The embed has no settings in the theme editor. Design, triggers, targeting, rewards, and which popup is live are configured in this app under Campaigns. After you save the embed, publish a campaign here.`,
  editorPreviewNote:
    "The popup does not show in the theme editor preview. After you save, open the storefront to confirm it is working.",
  openEditor: `Open theme editor with ${APP_NAME}`,
  enabledStatus: "Enabled on the live theme",
  disabledStatus: "Not enabled on the live theme yet",
  manualThemeSteps: [
    "In Shopify admin, go to Online Store → Themes.",
    "On the theme you want, click Customize.",
    "Open App embeds in the left sidebar of the theme editor.",
    `Toggle ${APP_NAME} on to activate, or off to deactivate, then save.`,
  ],
} as const;