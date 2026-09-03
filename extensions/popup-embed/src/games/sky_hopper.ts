import { skyHopper } from "../../../../packages/games/src/sky-hopper.ts";
import { registerGame } from "../game-loader.ts";

try {
  registerGame(skyHopper);
} catch {
  /* never break the storefront */
}
