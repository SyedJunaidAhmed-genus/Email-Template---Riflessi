import { slingshotSmash } from "../../../../packages/games/src/slingshot-smash.ts";
import { registerGame } from "../game-loader.ts";

try {
  registerGame(slingshotSmash);
} catch {
  /* never break the storefront */
}
