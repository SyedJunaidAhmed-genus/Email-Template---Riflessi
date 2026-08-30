/* eslint-env node */
/**
 * Local only. Creates `.env` from `.env.example` if needed and fills
 * ENCRYPTION_KEY. Does not print the key. `.env` is gitignored.
 *
 *   npm run setup:local-key
 */
import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const envPath = resolve(process.cwd(), ".env");
const examplePath = resolve(process.cwd(), ".env.example");

if (!existsSync(envPath)) {
  if (!existsSync(examplePath)) {
    throw new Error("Missing .env.example");
  }
  copyFileSync(examplePath, envPath);
  console.log("Created .env from .env.example (gitignored).");
}

function encryptionKeyBytes(encoded: string): number {
  try {
    return Buffer.from(encoded, "base64").length;
  } catch {
    return 0;
  }
}

function readEncryptionKey(contents: string): string | undefined {
  for (const rawLine of contents.split("\n")) {
    const line = rawLine.replace(/\r$/, "");
    if (!line.startsWith("ENCRYPTION_KEY=")) continue;
    return line.slice("ENCRYPTION_KEY=".length).trim();
  }
  return undefined;
}

const contents = readFileSync(envPath, "utf8");
const existing = readEncryptionKey(contents);
if (existing && encryptionKeyBytes(existing) === 32) {
  console.log("ENCRYPTION_KEY is already set in .env. You can keep coding.");
  process.exit(0);
}

const generated = randomBytes(32).toString("base64");
let next: string;
if (/^ENCRYPTION_KEY=/m.test(contents)) {
  next = contents.replace(/^ENCRYPTION_KEY=.*$/m, `ENCRYPTION_KEY=${generated}`);
} else {
  const suffix = contents.endsWith("\n") || contents.length === 0 ? "" : "\n";
  next = `${contents}${suffix}ENCRYPTION_KEY=${generated}\n`;
}
writeFileSync(envPath, next);
console.log(
  "Wrote ENCRYPTION_KEY to .env. Do not commit .env. Heroku is not required for local work.",
);
