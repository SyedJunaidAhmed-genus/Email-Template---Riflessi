import { scratchCard } from "../../../../packages/games/src/scratch-card.ts";
import { registerGame } from "../game-loader.ts";

try {
  registerGame(scratchCard);
} catch {
  /* never break the storefront */
}
