import crypto from "node:crypto";
import type { ElementNode, ThemeTokens } from "@email-popup/schema";
import supabase from "../db.server";
import {
  allowedImportType,
  checkGeneratedContent,
  IMPORT_DAILY_LIMIT,
  IMPORT_MAX_BYTES,
  parseModelJson,
  remainingQuota,
  visionSystemPrompt,
  type ImportHints,
} from "./screenshot-import";

export type ScreenshotImportResult =
  | {
      ok: true;
      content: ElementNode;
      hash: string;
      path: string;
      cached: boolean;
      remaining: number;
    }
  | { ok: false; error: string; remaining?: number };

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function screenshotImportQuota(shopId: string): Promise<{ used: number; remaining: number }> {
  const { data, error } = await supabase
    .from("screenshot_import_usage")
    .select("generations")
    .eq("shop_id", shopId)
    .eq("used_on", todayUtc())
    .maybeSingle();
  if (error) throw new Error(error.message);
  const used = Number(data?.generations || 0);
  return { used, remaining: remainingQuota(used) };
}

async function bumpUsage(shopId: string, tokens: number): Promise<number> {
  const day = todayUtc();
  const { data, error: readError } = await supabase
    .from("screenshot_import_usage")
    .select("generations, tokens")
    .eq("shop_id", shopId)
    .eq("used_on", day)
    .maybeSingle();
  if (readError) throw new Error(readError.message);
  const generations = Number(data?.generations || 0) + 1;
  const tokenTotal = Number(data?.tokens || 0) + tokens;
  const { error } = await supabase.from("screenshot_import_usage").upsert(
    { shop_id: shopId, used_on: day, generations, tokens: tokenTotal },
    { onConflict: "shop_id,used_on" },
  );
  if (error) throw new Error(error.message);
  return remainingQuota(generations);
}

async function cachedTree(shopId: string, hash: string): Promise<{ content: ElementNode; path: string } | null> {
  const { data, error } = await supabase
    .from("screenshot_imports")
    .select("content, storage_path")
    .eq("shop_id", shopId)
    .eq("image_hash", hash)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const checked = checkGeneratedContent(data.content);
  if (!checked.ok) return null;
  return { content: checked.node, path: String(data.storage_path || "") };
}

async function storeCache(input: {
  shopId: string;
  hash: string;
  path: string;
  content: ElementNode;
  tokens: number;
}): Promise<void> {
  const { error } = await supabase.from("screenshot_imports").upsert(
    {
      shop_id: input.shopId,
      image_hash: input.hash,
      storage_path: input.path,
      content: input.content,
      tokens: input.tokens,
    },
    { onConflict: "shop_id,image_hash" },
  );
  if (error) throw new Error(error.message);
}

export function sha256Hex(bytes: Uint8Array): string {
  return crypto.createHash("sha256").update(bytes).digest("hex");
}

async function uploadImport(shopId: string, hash: string, ext: "png" | "jpg", bytes: Uint8Array, mime: string): Promise<string> {
  const path = `${shopId}/imports/${hash}.${ext}`;
  const { error } = await supabase.storage.from("imports").upload(path, bytes, {
    contentType: mime,
    upsert: true,
  });
  if (error) throw new Error(error.message);
  return path;
}

export async function callVisionModel(input: {
  imageBase64: string;
  mime: string;
  theme: ThemeTokens;
  hints?: ImportHints;
  retryErrors?: string[];
}): Promise<{ text: string; tokens: number }> {
  const key = process.env.VISION_API_KEY || "";
  const model = process.env.VISION_MODEL || "gpt-4o";
  if (!key) throw new Error("Screenshot import is not configured.");
  const prompt = [
    visionSystemPrompt(input.theme, input.hints),
    input.retryErrors?.length ? `Previous output failed validation: ${input.retryErrors.join("; ")}. Fix and return JSON only.` : "",
  ]
    .filter(Boolean)
    .join("\n");
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      messages: [
        { role: "system", content: prompt },
        {
          role: "user",
          content: [
            { type: "text", text: "Generate one popup step content tree for this image." },
            {
              type: "image_url",
              image_url: { url: `data:${input.mime};base64,${input.imageBase64}` },
            },
          ],
        },
      ],
    }),
  });
  if (!response.ok) {
    throw new Error("The vision model could not read this image.");
  }
  const json = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { total_tokens?: number };
  };
  const text = json.choices?.[0]?.message?.content || "";
  return { text, tokens: Number(json.usage?.total_tokens || 0) };
}

export async function generateStepFromImage(input: {
  shopId: string;
  bytes?: Uint8Array;
  mime: string;
  filename: string;
  theme: ThemeTokens;
  hints?: ImportHints;
  force?: boolean;
  hash?: string;
  vision?: typeof callVisionModel;
}): Promise<ScreenshotImportResult> {
  const quota = await screenshotImportQuota(input.shopId);
  let bytes = input.bytes;
  let mime = input.mime;
  let filename = input.filename;
  if (!bytes && input.hash) {
    const stored = await cachedTree(input.shopId, input.hash);
    if (!stored?.path) return { ok: false, error: "That image is no longer stored.", remaining: quota.remaining };
    const downloaded = await supabase.storage.from("imports").download(stored.path);
    if (downloaded.error || !downloaded.data) {
      return { ok: false, error: "Could not read the stored image.", remaining: quota.remaining };
    }
    bytes = new Uint8Array(await downloaded.data.arrayBuffer());
    mime = downloaded.data.type || mime;
    filename = stored.path;
  }
  if (!bytes) return { ok: false, error: "Upload a PNG or JPG.", remaining: quota.remaining };
  const kind = allowedImportType(mime, filename);
  if (!kind) return { ok: false, error: "Upload a PNG or JPG.", remaining: quota.remaining };
  if (bytes.byteLength > IMPORT_MAX_BYTES) {
    return { ok: false, error: "Images must be 8 MB or smaller.", remaining: quota.remaining };
  }
  const hash = sha256Hex(bytes);
  if (!input.force) {
    const hit = await cachedTree(input.shopId, hash);
    if (hit) {
      return {
        ok: true,
        content: hit.content,
        hash,
        path: hit.path,
        cached: true,
        remaining: quota.remaining,
      };
    }
  }
  if (quota.remaining <= 0) {
    return { ok: false, error: "Daily import limit reached (20 per shop).", remaining: 0 };
  }

  const uploadMime = mime || (kind === "png" ? "image/png" : "image/jpeg");
  let path = "";
  try {
    path = await uploadImport(input.shopId, hash, kind, bytes, uploadMime);
  } catch {
    return { ok: false, error: "Could not store the image.", remaining: quota.remaining };
  }

  const vision = input.vision ?? callVisionModel;
  const imageBase64 = Buffer.from(bytes).toString("base64");
  let tokens = 0;
  const attempt = async (retryErrors?: string[]) => {
    const result = await vision({ imageBase64, mime: uploadMime, theme: input.theme, hints: input.hints, retryErrors });
    tokens += result.tokens;
    let parsed: unknown;
    try {
      parsed = parseModelJson(result.text);
    } catch {
      return { ok: false as const, errors: ["Output must parse as JSON with no commentary"] };
    }
    return checkGeneratedContent(parsed);
  };

  let checked: Awaited<ReturnType<typeof attempt>>;
  try {
    checked = await attempt();
    if (!checked.ok) checked = await attempt(checked.errors);
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "The vision model could not read this image.",
      remaining: quota.remaining,
    };
  }
  const remaining = await bumpUsage(input.shopId, tokens);
  if (!checked.ok) {
    return { ok: false, error: checked.errors.join("; "), remaining };
  }
  await storeCache({ shopId: input.shopId, hash, path, content: checked.node, tokens });
  return { ok: true, content: checked.node, hash, path, cached: false, remaining };
}
