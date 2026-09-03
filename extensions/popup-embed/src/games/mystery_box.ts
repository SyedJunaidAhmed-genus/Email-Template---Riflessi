import { mysteryBox } from "../../../../packages/games/src/mystery-box.ts";
import { registerGame } from "../game-loader.ts";

try {
  registerGame(mysteryBox);
} catch {
  /* never break the storefront */
}
