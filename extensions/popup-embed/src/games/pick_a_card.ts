import { pickACard } from "../../../../packages/games/src/pick-a-card.ts";
import { registerGame } from "../game-loader.ts";

try {
  registerGame(pickACard);
} catch {
  /* never break the storefront */
}
