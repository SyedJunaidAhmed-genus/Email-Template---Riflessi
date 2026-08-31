import { spinWheel } from "../../../../packages/games/src/spin-wheel.ts";
import { registerGame } from "../game-loader.ts";

try {
  registerGame(spinWheel);
} catch {
  /* never break the storefront */
}
