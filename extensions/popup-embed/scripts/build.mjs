import { build } from "esbuild";
import { gzipSync } from "node:zlib";
import { readFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const repo = join(root, "../..");
const assets = join(root, "assets");
const buildId = process.env.EMBED_BUILD_ID || "dev";

mkdirSync(assets, { recursive: true });

const shared = {
  bundle: true,
  minify: true,
  format: "iife",
  target: "es2019",
  sourcemap: false,
  define: { __EP_BUILD_ID__: JSON.stringify(buildId) },
  absWorkingDir: repo,
};

await build({
  ...shared,
  entryPoints: [join(root, "src/launcher.ts")],
  outfile: join(assets, "launcher.js"),
});

await build({
  ...shared,
  entryPoints: [join(root, "src/app.ts")],
  outfile: join(assets, "app.js"),
  alias: {
    "@email-popup/renderer": join(repo, "packages/renderer/src/index.ts"),
    "@email-popup/schema": join(repo, "packages/schema/src/index.ts"),
  },
});

await build({
  ...shared,
  entryPoints: [join(root, "src/games/spin_wheel.ts")],
  outfile: join(assets, "ep-game-spin_wheel.js"),
});

await build({
  ...shared,
  entryPoints: [join(root, "src/games/mystery_box.ts")],
  outfile: join(assets, "ep-game-mystery_box.js"),
});

await build({
  ...shared,
  entryPoints: [join(root, "src/games/pick_a_card.ts")],
  outfile: join(assets, "ep-game-pick_a_card.js"),
});

await build({
  ...shared,
  entryPoints: [join(root, "src/games/scratch_card.ts")],
  outfile: join(assets, "ep-game-scratch_card.js"),
});

await build({
  ...shared,
  entryPoints: [join(root, "src/games/plinko.ts")],
  outfile: join(assets, "ep-game-plinko.js"),
});

await build({
  ...shared,
  entryPoints: [join(root, "src/games/sky_hopper.ts")],
  outfile: join(assets, "ep-game-sky_hopper.js"),
});

await build({
  ...shared,
  entryPoints: [join(root, "src/games/slingshot_smash.ts")],
  outfile: join(assets, "ep-game-slingshot_smash.js"),
});

const budgets = {
  "launcher.js": 8 * 1024,
  "app.js": 22 * 1024,
  "ep-game-spin_wheel.js": 18 * 1024,
  "ep-game-mystery_box.js": 18 * 1024,
  "ep-game-pick_a_card.js": 18 * 1024,
  "ep-game-scratch_card.js": 18 * 1024,
  "ep-game-plinko.js": 18 * 1024,
  "ep-game-sky_hopper.js": 18 * 1024,
  "ep-game-slingshot_smash.js": 18 * 1024,
};

let failed = false;
for (const [file, max] of Object.entries(budgets)) {
  const gz = gzipSync(readFileSync(join(assets, file))).length;
  const ok = gz <= max;
  console.log(`${file}: ${gz} gzipped (budget ${max}) ${ok ? "ok" : "FAIL"}`);
  if (!ok) failed = true;
}
if (failed) {
  console.error("embed gzip budgets exceeded");
  process.exit(1);
}
