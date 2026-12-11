import type { GameDifficulty, GamePack } from "./game-content";
import { EASY_PACKS } from "./game-packs-easy";
import { MEDIUM_PACKS } from "./game-packs-medium";
import { HARD_PACKS } from "./game-packs-hard";

const PACKS: Record<GameDifficulty, GamePack[]> = {
  easy: EASY_PACKS,
  medium: MEDIUM_PACKS,
  hard: HARD_PACKS,
};

export function getGamePack(difficulty: string, pack: number): GamePack | undefined {
  if (difficulty !== "easy" && difficulty !== "medium" && difficulty !== "hard") {
    return undefined;
  }
  return PACKS[difficulty].find((item) => item.pack === pack);
}

export const GAME_TOTAL_ROUNDS = 20;
export const GAME_PACK_COUNT = 5;
