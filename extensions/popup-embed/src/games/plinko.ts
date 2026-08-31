import { plinko } from "../../../../packages/games/src/plinko.ts";
import { registerGame } from "../game-loader.ts";

try {
  registerGame(plinko);
} catch {
  /* never break the storefront */
}
