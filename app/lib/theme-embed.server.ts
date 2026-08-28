import { THEME_APP_EMBED_HANDLE } from "./theme-urls";

type AdminGraphql = {
  graphql: (
    query: string,
    options?: { variables?: Record<string, unknown> },
  ) => Promise<Response>;
};

const MAIN_THEME_SETTINGS_QUERY = `#graphql
  query MainThemeAppEmbedStatus {
    themes(first: 1, roles: [MAIN]) {
      nodes {
        files(filenames: ["config/settings_data.json"], first: 1) {
          nodes {
            body {
              ... on OnlineStoreThemeFileBodyText {
                content
              }
            }
          }
        }
      }
    }
  }
`;

function parseSettingsData(content: string): Record<string, unknown> | null {
  const trimmed = content.trim();
  if (!trimmed) return null;

  const cleaned = trimmed.replace(/\/\*[\s\S]*?\*\//, "").trim();
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function isOurEmbedBlock(block: unknown): boolean {
  if (!block || typeof block !== "object") return false;
  const record = block as { type?: string; disabled?: boolean };
  if (typeof record.type !== "string") return false;
  if (!record.type.includes(`/blocks/${THEME_APP_EMBED_HANDLE}/`)) {
    return false;
  }
  return record.disabled !== true;
}

export function settingsDataHasActiveAppEmbed(
  settings: Record<string, unknown>,
): boolean {
  const current = settings.current;
  if (!current || typeof current !== "object") return false;

  const blocks = (current as { blocks?: Record<string, unknown> }).blocks;
  if (!blocks || typeof blocks !== "object") return false;

  return Object.values(blocks).some(isOurEmbedBlock);
}

const THEME_EMBED_CACHE_TTL_MS = 20_000;
const themeEmbedCache = new Map<
  string,
  { expires: number; value: Promise<boolean> }
>();

export async function isThemeAppEmbedEnabled(
  admin: AdminGraphql,
  cacheKey = "default",
): Promise<boolean> {
  const now = Date.now();
  const cached = themeEmbedCache.get(cacheKey);
  if (cached && cached.expires > now) {
    return cached.value;
  }

  const value = (async () => {
    try {
      const response = await admin.graphql(MAIN_THEME_SETTINGS_QUERY);
      const json = await response.json();

      const content =
        json.data?.themes?.nodes?.[0]?.files?.nodes?.[0]?.body?.content;
      if (typeof content !== "string") return false;

      const settings = parseSettingsData(content);
      if (!settings) return false;

      return settingsDataHasActiveAppEmbed(settings);
    } catch {
      return false;
    }
  })().catch((error) => {
    themeEmbedCache.delete(cacheKey);
    throw error;
  });

  themeEmbedCache.set(cacheKey, {
    expires: now + THEME_EMBED_CACHE_TTL_MS,
    value,
  });
  return value;
}
