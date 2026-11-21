import type { PublicGameId } from "./public-games";

/**
 * PRODUCTION games whose released hosts implement Levels 1–10 (difficulty=v2&level=N). Only these receive
 * the v2 query and only these menu cards say "Levels 1–10"; any other game stays on its classic contract
 * (compatibility band only, never difficulty/level).
 *
 * Prepared for the coordinated Levels 1–10 rollout: all 14 fixed public games. Their release destinations
 * are still the approved registry entries (exact origin + releaseId from the live manifest); this list never
 * adds, swaps or unlocks an origin. This hub build must not be published until every listed game's upgraded
 * host is released and verified at its registered origin (docs/LEVELS-1-10-HUB.md, release order).
 */
export const PRODUCTION_UPGRADED_GAME_IDS: readonly PublicGameId[] = [
  "sudoku", "take", "ordering", "radio", "seaside", "airship", "money-change",
  "trains", "robot", "curiosity", "sofa", "water", "seating", "ticket",
];

/** Same list under its original name (session/launch code). */
export const LEVELS_V2_GAMES = PRODUCTION_UPGRADED_GAME_IDS;

export function supportsLevelsV2(gameId: string | undefined): boolean {
  return gameId !== undefined && (PRODUCTION_UPGRADED_GAME_IDS as readonly string[]).includes(gameId);
}
