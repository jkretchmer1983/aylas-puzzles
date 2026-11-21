/**
 * Player-facing Levels 1–10 (hub contract v2). Pure and browser-safe so hub, session and tests share it.
 *
 * Canonical query: `difficulty=v2&level=N` with N an integer 1–10 written as plain digits ("1"…"10").
 * The `difficulty=v2` marker is what makes `level` mean the new scale: an unversioned `level` (or l/lv/lvl)
 * keeps its old per-game 1–2 meaning and is NEVER reinterpreted as a new Level.
 *
 * Legacy age bands (1–6 = Ages 4–5 … 9–10) map deterministically to a Level for old hub links and stored
 * sessions, and a Level maps back to a legacy band for games that have not been upgraded yet (and as the
 * compatibility `band` their host gates still check). Both tables are fixed; see docs/LEVELS-1-10-HUB.md.
 */
export const MIN_LEVEL = 1;
export const MAX_LEVEL = 10;
export const LEVELS: readonly number[] = Array.from({ length: MAX_LEVEL }, (_, i) => i + 1);
export const DIFFICULTY_V2 = "v2" as const;
export const DEFAULT_LEVEL = 1;

/** Exactly "1"…"9" or "10": no sign, no leading zero, no decimals, no exponent, no spaces. */
const LEVEL_TEXT = /^(?:[1-9]|10)$/;

export function isLevel(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= MIN_LEVEL && value <= MAX_LEVEL;
}

/** A raw query value (string) or an in-app value (integer). Arrays (duplicated keys) and anything else fail. */
export function parseLevelValue(value: unknown): number | undefined {
  if (typeof value === "string") return LEVEL_TEXT.test(value) ? Number(value) : undefined;
  return isLevel(value) ? value : undefined;
}

/** Legacy hub age band → Level (deterministic, round-trips through levelToLegacyBand). */
const BAND_TO_LEVEL: Readonly<Record<number, number>> = { 1: 1, 2: 3, 3: 5, 4: 6, 5: 8, 6: 10 };
/** Level → nearest legacy age band (index = level). */
const LEVEL_TO_BAND: readonly number[] = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6];

export function isLegacyBand(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 6;
}

export function legacyBandToLevel(band: number): number {
  return BAND_TO_LEVEL[band] ?? DEFAULT_LEVEL;
}

export function levelToLegacyBand(level: number): number {
  return LEVEL_TO_BAND[isLevel(level) ? level : DEFAULT_LEVEL] ?? 1;
}

/**
 * The compatibility band a game is launched with: the band nearest the Level's own band among the bands
 * its live dashboard ages cover (ties go to the lower band). Undefined when it covers none.
 */
export function legacyBandFor(supported: readonly number[], level: number): number | undefined {
  const wanted = levelToLegacyBand(level);
  let best: number | undefined;
  for (const band of supported) {
    if (!isLegacyBand(band)) continue;
    const distance = Math.abs(band - wanted);
    if (best === undefined || distance < Math.abs(best - wanted) || (distance === Math.abs(best - wanted) && band < best)) best = band;
  }
  return best;
}

export type HubLevelQuery =
  | { kind: "v2"; level: number }
  | { kind: "legacy"; level: number; band: number }
  | { kind: "none" }
  | { kind: "invalid" };

/**
 * Reads the hub's level from search values (raw strings from the address bar, or in-app values):
 *  - difficulty present: must be exactly "v2" once, with exactly one valid level; anything else is invalid
 *    (never guessed, never reinterpreted).
 *  - no difficulty: a valid legacy `band` migrates to its Level; an unversioned `level` is ignored.
 */
export function readHubLevelQuery(search: Record<string, unknown>): HubLevelQuery {
  const has = (key: string) => Object.prototype.hasOwnProperty.call(search, key) && search[key] !== undefined;
  if (has("difficulty")) {
    if (search.difficulty !== DIFFICULTY_V2) return { kind: "invalid" };
    const level = parseLevelValue(search.level);
    return level === undefined ? { kind: "invalid" } : { kind: "v2", level };
  }
  if (has("band")) {
    const band = typeof search.band === "string" ? (/^[1-6]$/.test(search.band) ? Number(search.band) : NaN) : search.band;
    if (isLegacyBand(band)) return { kind: "legacy", level: legacyBandToLevel(band), band };
    return { kind: "invalid" };
  }
  return { kind: "none" };
}

/** True when a raw query string already is the canonical v2 form (one difficulty=v2, one valid level, no band). */
export function isCanonicalLevelSearch(searchStr: string): boolean {
  const params = new URLSearchParams(searchStr.startsWith("?") ? searchStr.slice(1) : searchStr);
  const difficulty = params.getAll("difficulty");
  const level = params.getAll("level");
  return difficulty.length === 1 && difficulty[0] === DIFFICULTY_V2 && level.length === 1 && LEVEL_TEXT.test(level[0] ?? "") && !params.has("band");
}

/** Keys whose raw address-bar text must reach validateSearch untouched (see router parseSearch). */
export const RAW_SEARCH_KEYS = ["difficulty", "level"] as const;

/**
 * Wraps the router's default search parser so `difficulty` and `level` stay raw text (a repeated key stays
 * an array). The default JSON parsing would turn "5.0" or "1e1" into integers and hide them from validation.
 */
export function keepRawLevelKeys(parse: (searchStr: string) => Record<string, unknown>) {
  return (searchStr: string): Record<string, unknown> => {
    const parsed = parse(searchStr);
    const raw = new URLSearchParams(searchStr.startsWith("?") ? searchStr.slice(1) : searchStr);
    for (const key of RAW_SEARCH_KEYS) {
      const all = raw.getAll(key);
      if (all.length === 1) parsed[key] = all[0];
      else if (all.length > 1) parsed[key] = all;
    }
    return parsed;
  };
}

/**
 * The matching serializer: difficulty/level are written as plain text (never JSON-quoted), every other key
 * through the router's own serializer, in the same key order. Parse and stringify must be symmetric or the
 * server would see a different href for the same address and redirect it to itself.
 */
export function stringifyRawLevelKeys(stringify: (search: Record<string, unknown>) => string) {
  const raw = RAW_SEARCH_KEYS as readonly string[];
  return (search: Record<string, unknown>): string => {
    const parts: string[] = [];
    for (const [key, value] of Object.entries(search)) {
      if (value === undefined) continue;
      if (raw.includes(key) && (typeof value === "string" || typeof value === "number")) parts.push(new URLSearchParams({ [key]: String(value) }).toString());
      else if (raw.includes(key) && Array.isArray(value) && value.every((item) => typeof item === "string")) parts.push(...value.map((item: string) => new URLSearchParams({ [key]: item }).toString()));
      else {
        const one = stringify({ [key]: value });
        if (one) parts.push(one.replace(/^\?/, ""));
      }
    }
    return parts.length ? `?${parts.join("&")}` : "";
  };
}

/** Player-facing level copy. */
export const levelLabel = (level: number) => `Level ${level}`;
export const LEVELS_RANGE_LABEL = `Levels ${MIN_LEVEL}–${MAX_LEVEL}`;
