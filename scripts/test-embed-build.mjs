import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const launcher = readFileSync("extensions/popup-embed/assets/launcher.js", "utf8");
const app = readFileSync("extensions/popup-embed/assets/app.js", "utf8");
assert.equal(launcher.includes("renderPopup"), false, "launcher must not include renderer");
assert.ok(app.includes("dialog") || app.length > 1000, "app bundle present");
assert.ok(gzipSync(readFileSync("extensions/popup-embed/assets/launcher.js")).length <= 8 * 1024);
assert.ok(gzipSync(readFileSync("extensions/popup-embed/assets/app.js")).length <= 22 * 1024);
const src = readFileSync("extensions/popup-embed/src/launcher.ts", "utf8");
assert.match(src, /prefers-reduced-data/);
assert.match(src, /designMode/);
assert.match(src, /inject|appendChild|app\.js|APP_SRC/);
assert.match(src, /eligibilityAllowsLaunch/);
const appSrc = readFileSync("extensions/popup-embed/src/app.ts", "utf8");
assert.match(appSrc, /enabled !== true/);
console.log("pass: embed split + gzip budgets");
