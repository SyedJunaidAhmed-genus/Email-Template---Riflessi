import type { PopupDocument } from "@email-popup/schema";

export const SIGNUP_HOOK_SCOPE =
  "email, phone, name, answers, campaign, variant, game, code";

export const DELETE_ALL_CONFIRM_HINT = "Type your shop domain to confirm.";

export const HOUSEKEEPING_LABEL = "Delete expired unredeemed discount codes";

export type ShopExtraSettings = {
  defaultLogoUrl: string;
  subscriberRetentionDays: number | null;
  deleteExpiredCodes: boolean;
  customEventNames: string;
  signupHook: string;
  autoDelaySeconds: number | null;
};

export const DEFAULT_SHOP_EXTRA_SETTINGS: ShopExtraSettings = {
  defaultLogoUrl: "",
  subscriberRetentionDays: null,
  deleteExpiredCodes: true,
  customEventNames: "",
  signupHook: "",
  autoDelaySeconds: null,
};

export function parseShopExtraSettings(raw: unknown): ShopExtraSettings {
  const value = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const daysRaw = value.subscriber_retention_days ?? value.subscriberRetentionDays;
  const days = daysRaw === "" || daysRaw == null ? null : Number(daysRaw);
  const deleteExpired =
    value.delete_expired_codes === undefined && value.deleteExpiredCodes === undefined
      ? DEFAULT_SHOP_EXTRA_SETTINGS.deleteExpiredCodes
      : Boolean(value.delete_expired_codes ?? value.deleteExpiredCodes);
  return {
    defaultLogoUrl: String(value.default_logo_url ?? value.defaultLogoUrl ?? "").trim(),
    subscriberRetentionDays:
      days == null || !Number.isFinite(days) || days <= 0 ? null : Math.min(3650, Math.floor(days)),
    deleteExpiredCodes: deleteExpired,
    customEventNames: String(value.custom_event_names ?? value.customEventNames ?? "").trim(),
    signupHook: String(value.signup_hook ?? value.signupHook ?? ""),
    autoDelaySeconds: (() => {
      const raw = Number(value.auto_delay_seconds ?? value.autoDelaySeconds);
      return Number.isFinite(raw) && raw > 0 ? raw : null;
    })(),
  };
}

export function shopExtraSettingsPatch(settings: ShopExtraSettings): Record<string, unknown> {
  return {
    default_logo_url: settings.defaultLogoUrl,
    subscriber_retention_days: settings.subscriberRetentionDays,
    delete_expired_codes: settings.deleteExpiredCodes,
    custom_event_names: settings.customEventNames,
    signup_hook: settings.signupHook,
    auto_delay_seconds: settings.autoDelaySeconds,
  };
}

export function parseIanaTimezone(value: unknown, fallback = "UTC"): string {
  const zone = String(value || "").trim();
  if (!zone) return fallback;
  try {
    Intl.DateTimeFormat("en-US", { timeZone: zone }).format(new Date());
    return zone;
  } catch {
    return fallback;
  }
}

function isShellLogo(node: { name?: string; type: string; props: { alt?: unknown } }): boolean {
  return node.name === "Logo" || (node.type === "image" && String(node.props.alt || "") === "Logo");
}

export function applyDefaultLogo(doc: PopupDocument, url: string): PopupDocument {
  const assetId = url.trim();
  if (!assetId) return doc;
  const kids = doc.shell.children ?? [];
  if (kids.some(isShellLogo)) return doc;
  return setShellLogo(doc, assetId);
}

export function shellLogoUrl(doc: PopupDocument): string {
  const logo = (doc.shell.children ?? []).find(isShellLogo);
  return typeof logo?.props.assetId === "string" ? logo.props.assetId : "";
}

const LOGO_FIT =
  "align-self:center;object-fit:contain;display:block;width:auto;height:auto;max-width:168px;max-height:56px";

function centeredLogoStyle(style: PopupDocument["shell"]["style"] = {}): PopupDocument["shell"]["style"] {
  return {
    ...style,
    size: {
      width: { value: 0, unit: "auto" },
      height: { value: 0, unit: "auto" },
      maxWidth: { value: 168, unit: "px" },
      maxHeight: { value: 56, unit: "px" },
    },
    margin: { ...style.margin, bottom: { value: 12, unit: "px" } },
    customCss: LOGO_FIT,
  };
}

/** Upgrade the old 120×48 logo frame. A size chosen in the editor is left alone. */
export function fitShellLogo(doc: PopupDocument): PopupDocument {
  const logo = (doc.shell.children ?? []).find(isShellLogo);
  if (!logo) return doc;
  const width = logo.style.size?.width;
  const maxH = logo.style.size?.maxHeight;
  const legacy =
    width?.unit === "px" && width.value === 120 && (!maxH || (maxH.unit === "px" && maxH.value === 48));
  if (!legacy) return doc;
  return setShellLogo(doc, String(logo.props.assetId || ""));
}

export function setShellLogo(doc: PopupDocument, url: string): PopupDocument {
  const assetId = url.trim();
  const kids = doc.shell.children ?? [];
  if (!assetId) {
    return { ...doc, shell: { ...doc.shell, children: kids.filter((node) => !isShellLogo(node)) } };
  }
  const existing = kids.find(isShellLogo);
  if (existing) {
    return {
      ...doc,
      shell: {
        ...doc.shell,
        children: kids.map((node) =>
          isShellLogo(node)
            ? { ...node, props: { ...node.props, assetId, alt: "Logo" }, style: centeredLogoStyle(node.style) }
            : node,
        ),
      },
    };
  }
  const logo = {
    id: "shell_logo",
    type: "image" as const,
    name: "Logo",
    props: { assetId, alt: "Logo" },
    style: centeredLogoStyle(),
  };
  const at = kids.findIndex((node) => node.type === "placeholder");
  const children = kids.slice();
  children.splice(at < 0 ? 0 : at, 0, logo);
  return { ...doc, shell: { ...doc.shell, children } };
}

export function subscribersCsv(
  rows: Array<{ email: string | null; phone: string | null; created_at: string }>,
): string {
  const header = "email,phone,captured";
  const lines = rows.map((row) =>
    [csvEscape(row.email || ""), csvEscape(row.phone || ""), csvEscape(row.created_at)].join(","),
  );
  return [header, ...lines].join("\n");
}

function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function customEventNameList(raw: string): string[] {
  return raw
    .split(/[,\s]+/)
    .map((name) => name.replace(/^ep:/, "").trim())
    .filter(Boolean);
}
