import { DEFAULT_LEVEL, isLegacyBand, isLevel, legacyBandToLevel } from "@/lib/levels";
import { publicGameById } from "@/host/public-games";

/**
 * Basic, versioned, device-local level choice (no accounts, no mastery, no automatic progression).
 *  - selected: the hub dock's Level. Choosing it is an explicit hub choice and resets per-game levels.
 *  - games:    the last Level each upgraded game itself reported (child `location` with difficulty=v2) since
 *              that choice. A fresh instance of that game in a session starts there; the menu card the
 *              visitor taps always launches at the dock's Level.
 * A device that only has the legacy age choice (ayla-commons-band-v1) migrates through the fixed table.
 */
const KEY = "ayla-hub-levels-v2";
const REVIEW_KEY = "ayla-hub-review-levels-v2";
const LEGACY_BAND_KEY = "ayla-commons-band-v1";

export type LevelPrefs = { v: 2; selected: number; games: Record<string, number> };

const keyFor = (review?: boolean) => review ? REVIEW_KEY : KEY;

export function parseLevelPrefs(value: unknown): LevelPrefs | undefined {
  if (!value || typeof value !== "object") return undefined;
  const v = value as Record<string, unknown>;
  if (v.v !== 2 || !isLevel(v.selected)) return undefined;
  const games: Record<string, number> = {};
  if (v.games && typeof v.games === "object" && !Array.isArray(v.games)) {
    for (const [gameId, level] of Object.entries(v.games as Record<string, unknown>)) if (publicGameById(gameId) && isLevel(level)) games[gameId] = level;
  }
  return { v: 2, selected: v.selected, games };
}

export function readLevelPrefs(review?: boolean): LevelPrefs | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const stored = parseLevelPrefs(JSON.parse(localStorage.getItem(keyFor(review)) ?? "null"));
    if (stored) return stored;
    if (review) return undefined;
    const band = Number(localStorage.getItem(LEGACY_BAND_KEY));
    return isLegacyBand(band) ? { v: 2, selected: legacyBandToLevel(band), games: {} } : undefined;
  } catch {
    return undefined;
  }
}

export function readSelectedLevel(review?: boolean): number {
  return readLevelPrefs(review)?.selected ?? DEFAULT_LEVEL;
}

function write(prefs: LevelPrefs, review?: boolean) {
  try { localStorage.setItem(keyFor(review), JSON.stringify(prefs)); } catch { /* Storage is optional. */ }
}

/** Explicit hub choice: sets the dock Level and clears every per-game level. */
export function saveSelectedLevel(level: number, review?: boolean) {
  if (typeof window === "undefined" || !isLevel(level)) return;
  const current = readLevelPrefs(review);
  if (current && current.selected === level && Object.keys(current.games).length === 0) return;
  write({ v: 2, selected: level, games: {} }, review);
}

/** A child's own validated v2 report updates only that game. */
export function recordGameLevel(gameId: string, level: number, review?: boolean) {
  if (typeof window === "undefined" || !publicGameById(gameId) || !isLevel(level)) return;
  const current = readLevelPrefs(review) ?? { v: 2 as const, selected: DEFAULT_LEVEL, games: {} };
  if (current.games[gameId] === level) return;
  write({ ...current, games: { ...current.games, [gameId]: level } }, review);
}
