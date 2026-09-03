/* eslint-env node */
/**
 * Local boot. Creates `.env` if needed, fills ENCRYPTION_KEY and empty
 * Shopify/Supabase placeholders so the app can start on localhost.
 * Never overwrites a value that is already set. Never prints secrets.
 *
 *   npm run setup:local
 */
import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const envPath = resolve(process.cwd(), ".env");
const examplePath = resolve(process.cwd(), ".env.example");

const LOCAL_DEFAULTS: Record<string, string> = {
  SHOPIFY_API_KEY: "local_placeholder_api_key",
  SHOPIFY_API_SECRET: "local_placeholder_api_secret",
  SHOPIFY_APP_URL: "http://localhost:3000",
  SCOPES: "read_themes",
  PORT: "3000",
  SUPABASE_URL: "https://placeholder.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "local-placeholder-service-role-key",
};

function parseEnv(contents: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const rawLine of contents.split("\n")) {
    const line = rawLine.replace(/\r$/, "");
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    map.set(line.slice(0, eq).trim(), line.slice(eq + 1).trim());
  }
  return map;
}

function isUnset(value: string | undefined): boolean {
  if (!value) return true;
  return (
    value.includes("YOUR_PROJECT") ||
    value.includes("YOUR_PASSWORD") ||
    value === "https://email-popup-05fef488e648.herokuapp.com"
  );
}

function encryptionKeyBytes(encoded: string): number {
  try {
    return Buffer.from(encoded, "base64").length;
  } catch {
    return 0;
  }
}

function setLine(contents: string, name: string, value: string): string {
  const line = `${name}=${value}`;
  if (new RegExp(`^${name}=`, "m").test(contents)) {
    return contents.replace(new RegExp(`^${name}=.*$`, "m"), line);
  }
  const suffix = contents.endsWith("\n") || contents.length === 0 ? "" : "\n";
  return `${contents}${suffix}${line}\n`;
}

if (!existsSync(envPath)) {
  if (!existsSync(examplePath)) {
    throw new Error("Missing .env.example");
  }
  copyFileSync(examplePath, envPath);
  console.log("Created .env from .env.example (gitignored).");
}

let contents = readFileSync(envPath, "utf8");
const current = parseEnv(contents);
const notes: string[] = [];

for (const [name, fallback] of Object.entries(LOCAL_DEFAULTS)) {
  if (!isUnset(current.get(name))) continue;
  contents = setLine(contents, name, fallback);
  current.set(name, fallback);
  notes.push(name);
}

const existingKey = current.get("ENCRYPTION_KEY") ?? "";
if (encryptionKeyBytes(existingKey) !== 32) {
  const generated = randomBytes(32).toString("base64");
  contents = setLine(contents, "ENCRYPTION_KEY", generated);
  notes.push("ENCRYPTION_KEY");
}

writeFileSync(envPath, contents);

if (notes.length === 0) {
  console.log("Local .env is ready. Start with: npm run start:local");
} else {
  console.log(
    `Updated .env (${notes.join(", ")}). File is gitignored. Start with: npm run start:local`,
  );
}
