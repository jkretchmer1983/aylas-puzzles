import { beforeEach, describe, expect, it } from "vitest";
import { defaultParseSearch, defaultStringifySearch } from "@tanstack/react-router";
import {
  isCanonicalLevelSearch, keepRawLevelKeys, stringifyRawLevelKeys, legacyBandFor, legacyBandToLevel, levelToLegacyBand, readHubLevelQuery,
} from "@/lib/levels";
import { buildLaunchUrl, hrefLevel, isGameRelativeHref, makeMessage, normalizeGameHref, parseChildMessage } from "@/host/protocol";
import { publicGameById } from "@/host/public-games";
import { hubLaunchableGames, parseReleaseManifest } from "@/host/manifest";
import { parseStoredSession, reserveNext, startSession, stepNext, stepPrevious, withCurrentHref } from "@/host/session-queue";
import { readLevelPrefs, readSelectedLevel, recordGameLevel, saveSelectedLevel } from "@/lib/level-prefs";
import { CATALOG_SNAPSHOT, gamesForLevel } from "@/lib/public-catalog";
import { hubLevelStepHref } from "@/lib/commons-launch";
import { Route as SessionRoute } from "@/routes/session";
import { Route as HomeRoute } from "@/routes/index";

const parse = keepRawLevelKeys(defaultParseSearch);
const robot = publicGameById("robot")!;
const water = publicGameById("water")!;
const trains = publicGameById("trains")!;
const id = { session: "session1234", nonce: "nonce12345", gameId: "robot" };

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

describe("hub level query: difficulty=v2&level=N, N an integer 1–10", () => {
  it("accepts exactly 1…10 written as plain digits, including Level 10", () => {
    for (let n = 1; n <= 10; n++) expect(readHubLevelQuery(parse(`?difficulty=v2&level=${n}`))).toEqual({ kind: "v2", level: n });
  });

  it("rejects out-of-range, non-integer, padded, exponent and duplicated values instead of coercing them", () => {
    for (const bad of ["0", "11", "05", "5.0", "1e1", "+5", "-1", "%205", "", "abc", "10.0", "0x5"]) {
      expect(readHubLevelQuery(parse(`?difficulty=v2&level=${bad}`))).toEqual({ kind: "invalid" });
    }
    expect(readHubLevelQuery(parse("?difficulty=v2&level=3&level=4"))).toEqual({ kind: "invalid" });
    expect(readHubLevelQuery(parse("?difficulty=v2&difficulty=v2&level=3"))).toEqual({ kind: "invalid" });
    expect(readHubLevelQuery(parse("?difficulty=v2"))).toEqual({ kind: "invalid" });
    expect(readHubLevelQuery({ difficulty: "v2", level: 3.5 })).toEqual({ kind: "invalid" });
  });

  it("only difficulty=v2 is known; another version is invalid, never guessed", () => {
    for (const difficulty of ["v1", "v3", "V2", "2", "true"]) expect(readHubLevelQuery(parse(`?difficulty=${difficulty}&level=3`))).toEqual({ kind: "invalid" });
  });

  it("never reinterprets an unversioned level=3 as Level 3; a legacy age band migrates through the fixed table", () => {
    expect(readHubLevelQuery(parse("?level=3"))).toEqual({ kind: "none" });
    expect(readHubLevelQuery(parse("?level=3&band=2"))).toEqual({ kind: "legacy", level: 3, band: 2 });
    expect([1, 2, 3, 4, 5, 6].map((band) => readHubLevelQuery(parse(`?band=${band}`)))).toEqual(
      [1, 3, 5, 6, 8, 10].map((level, i) => ({ kind: "legacy", level, band: i + 1 })),
    );
    for (const bad of ["0", "7", "2.5", "x"]) expect(readHubLevelQuery(parse(`?band=${bad}`)).kind).toBe("invalid");
    // An explicit v2 level wins over a stale legacy band in the same link.
    expect(readHubLevelQuery(parse("?band=1&difficulty=v2&level=9"))).toEqual({ kind: "v2", level: 9 });
  });

  it("band ↔ Level tables round-trip and the canonical form is detected exactly", () => {
    for (let band = 1; band <= 6; band++) expect(levelToLegacyBand(legacyBandToLevel(band))).toBe(band);
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(levelToLegacyBand)).toEqual([1, 1, 2, 2, 3, 4, 4, 5, 5, 6]);
    expect(isCanonicalLevelSearch("?difficulty=v2&level=10&mode=single&game=water")).toBe(true);
    for (const bad of ["?level=10", "?difficulty=v2&level=10&band=3", "?difficulty=v2&level=010", "?difficulty=v2&level=1&level=1", ""]) expect(isCanonicalLevelSearch(bad)).toBe(false);
  });

  it("route validators keep Level 10 and drop invalid levels (the page then falls back to the saved Level)", () => {
    const session = SessionRoute.options.validateSearch as (s: Record<string, unknown>) => Record<string, unknown>;
    const home = HomeRoute.options.validateSearch as (s: Record<string, unknown>) => Record<string, unknown>;
    expect(session(parse("?difficulty=v2&level=10&mode=single&game=water"))).toMatchObject({ difficulty: "v2", level: 10, mode: "single", game: "water" });
    expect(session(parse("?difficulty=v2&level=5.0&mode=single&game=water")).level).toBeUndefined();
    expect(session(parse("?difficulty=v2&level=10&level=9&mode=all")).level).toBeUndefined();
    expect(session(parse("?band=4&mode=all&game=sofa&step=next"))).toMatchObject({ difficulty: "v2", level: 6, mode: "all", game: "sofa", step: "next" });
    expect(home(parse("?difficulty=v2&level=10"))).toMatchObject({ difficulty: "v2", level: 10 });
    expect(home(parse("?level=3")).level).toBeUndefined();
    expect(home(parse("?band=6"))).toMatchObject({ level: 10 });
  });

  it("validated search overrides raw leftovers, as the router merges them ({ ...raw, ...validated })", () => {
    const session = SessionRoute.options.validateSearch as (s: Record<string, unknown>) => Record<string, unknown>;
    const home = HomeRoute.options.validateSearch as (s: Record<string, unknown>) => Record<string, unknown>;
    for (const str of ["?level=3&mode=all", "?difficulty=v3&level=2&mode=all", "?difficulty=v2&level=5.0&mode=all", "?difficulty=v2&level=3&level=4&mode=all"]) {
      const raw = parse(str);
      const merged = { ...raw, ...session(raw) };
      expect(merged.level).toBeUndefined();
      expect(merged.difficulty).toBeUndefined();
      expect({ ...raw, ...home(raw) }.level).toBeUndefined();
    }
    const legacy = parse("?band=4&mode=all");
    expect({ ...legacy, ...session(legacy) }).toMatchObject({ difficulty: "v2", level: 6, band: undefined });
  });

  it("address parse and stringify are symmetric, so the server never redirects a canonical address to itself", () => {
    const stringify = stringifyRawLevelKeys(defaultStringifySearch);
    for (const str of ["?difficulty=v2&level=6", "?difficulty=v2&level=10&mode=single&game=water", "?band=4&difficulty=v2&level=6", "?difficulty=v2&level=5.0", "?difficulty=v2&level=1&level=2&pick=1"]) {
      expect(stringify(parse(str))).toBe(str);
    }
    // In-app values (numbers from validateSearch) write the same plain digits.
    expect(stringify({ difficulty: "v2", level: 10, mode: "all" })).toBe("?difficulty=v2&level=10&mode=all");
  });

  it("an upgraded standalone host's arrow keeps its Level on the way to the hub", () => {
    expect(hubLevelStepHref(10, "water", "next", "https://hub.example.app")).toBe("https://hub.example.app/session?difficulty=v2&level=10&mode=all&game=water&step=next");
    expect(() => hubLevelStepHref(11, "water", "next")).toThrow();
  });
});

describe("child hrefs: versioned Level 1–10 next to legacy levels", () => {
  it("keeps difficulty=v2&level=1…10 exactly for every game (no clamp to the legacy cap)", () => {
    for (let n = 1; n <= 10; n++) {
      const href = `/robot?band=4&s=1&difficulty=v2&level=${n}`;
      expect(normalizeGameHref(robot, href)).toBe(href);
    }
    expect(normalizeGameHref(water, "/adventures?game=water&age=7&seed=3&deal=2&difficulty=v2&level=10")).toBe("/adventures?game=water&age=7&seed=3&deal=2&difficulty=v2&level=10");
    expect(normalizeGameHref(trains, "/adventures?game=trains&seed=3&difficulty=v2&level=7")).toBe("/adventures?game=trains&seed=3&difficulty=v2&level=7");
    expect(hrefLevel("/robot?difficulty=v2&level=10")).toBe(10);
    expect(parseChildMessage(makeMessage("location", id, { href: "/robot?band=6&s=9&difficulty=v2&level=10" }), id)?.href).toBe("/robot?band=6&s=9&difficulty=v2&level=10");
  });

  it("rejects malformed versioned hrefs: duplicates, unknown versions, non-integers, missing level, mixed legacy keys", () => {
    for (const query of [
      "difficulty=v2", "difficulty=v2&level=0", "difficulty=v2&level=11", "difficulty=v2&level=05", "difficulty=v2&level=1.5",
      "difficulty=v2&level=1e1", "difficulty=v2&level=", "difficulty=v2&level=3&level=3", "difficulty=v2&difficulty=v2&level=3",
      "difficulty=v3&level=3", "difficulty=V2&level=3", "difficulty=&level=3", "difficulty=v2&level=3&lvl=2", "difficulty=v2&level=3&l=1",
    ]) expect(isGameRelativeHref(robot, `/robot?${query}`)).toBe(false);
    expect(parseChildMessage(makeMessage("location", id, { href: "/robot?difficulty=v2&level=11" }), id)).toBeNull();
  });

  it("an unversioned legacy level 3 stays legacy (normalized to 2), never Level 3", () => {
    expect(normalizeGameHref(trains, "/adventures?game=trains&level=3")).toBe("/adventures?game=trains&level=2");
    expect(hrefLevel("/adventures?game=trains&level=3")).toBeUndefined();
    expect(isGameRelativeHref(water, "/adventures?game=water&level=7")).toBe(false);
    expect(isGameRelativeHref(water, "/adventures?game=water&difficulty=v2&level=7")).toBe(true);
  });

  it("launch URLs send difficulty=v2&level=N only to upgraded games, with the compatibility band beside it", () => {
    const v2 = new URL(buildLaunchUrl({ origin: "https://water.example.app", game: water, band: 6, level: 10, levelsV2: true, identity: { ...id, gameId: "water" }, phase: "active", seed: 5 }));
    expect(Object.fromEntries(v2.searchParams)).toMatchObject({ game: "water", band: "6", difficulty: "v2", level: "10", seed: "5", from: "commons" });
    const classic = new URL(buildLaunchUrl({ origin: "https://robot.example.app", game: robot, band: 6, level: 10, levelsV2: false, identity: id, phase: "prepare", seed: 5 }));
    expect(classic.searchParams.has("difficulty")).toBe(false);
    expect(classic.searchParams.has("level")).toBe(false);
    expect(classic.searchParams.get("band")).toBe("6");
    expect(() => buildLaunchUrl({ origin: "https://water.example.app", game: water, band: 6, level: 11, levelsV2: true, identity: { ...id, gameId: "water" }, phase: "active", seed: 5 })).toThrow();
    // Resume (replay) keeps the saved Level 10 exactly, without adding a second difficulty/level.
    const resumed = new URL(buildLaunchUrl({ origin: "https://water.example.app", game: water, band: 3, level: 1, levelsV2: true, identity: { ...id, gameId: "water" }, phase: "active", seed: 5, resumeHref: "/adventures?game=water&seed=77&difficulty=v2&level=10" }));
    expect(resumed.searchParams.getAll("level")).toEqual(["10"]);
    expect(resumed.searchParams.getAll("difficulty")).toEqual(["v2"]);
    expect(resumed.searchParams.get("seed")).toBe("77");
  });

  it("the compatibility band is the nearest band the live dashboard ages cover", () => {
    expect(legacyBandFor([3, 4, 5, 6], 1)).toBe(3);
    expect(legacyBandFor([3, 4, 5, 6], 10)).toBe(6);
    expect(legacyBandFor([4, 5, 6], 3)).toBe(4);
    expect(legacyBandFor([1, 2], 10)).toBe(2);
    expect(legacyBandFor([2, 4], 5)).toBe(2); // tie → lower band
    expect(legacyBandFor([], 5)).toBeUndefined();
  });
});

describe("session model v2 (Level)", () => {
  const E = (...ids: string[]) => ids.map((gameId) => ({ gameId, releaseId: "r" }));

  it("fresh instances carry the hub Level; a game's own report changes only that game", () => {
    const s = startSession(10, "single", E("water", "robot"), "water")!;
    expect(s.level).toBe(10);
    expect(s.current?.level).toBe(10);
    const reserved = reserveNext(s, E("water", "robot"), () => 0);
    expect(reserved.reserved).toMatchObject({ gameId: "robot", level: 10 });
    const reported = withCurrentHref(reserved, reserved.current!.instanceId, "/adventures?game=water&seed=8&difficulty=v2&level=7", 7);
    expect(reported.level).toBe(10);
    expect(reported.levels).toEqual({ water: 7 });
    // A hidden preload's href is stored but never changes a level.
    const hidden = withCurrentHref(reported, reported.reserved!.instanceId, "/robot?s=1&difficulty=v2&level=2", 2);
    expect(hidden.levels).toEqual({ water: 7 });
  });

  it("New keeps the game (child-owned href update); top Next/Previous change type and Previous replays the exact Level-10 board", () => {
    const eligible = E("water", "robot");
    const s = startSession(10, "single", eligible, "water", () => 0)!;
    const board = "/adventures?game=water&seed=999&difficulty=v2&level=10";
    const renewed = withCurrentHref(s, s.current!.instanceId, board, 10);
    expect(renewed.current?.gameId).toBe("water");
    expect(renewed.current?.instanceId).toBe(s.current?.instanceId);
    const next = stepNext(renewed, eligible, () => 0)!;
    expect(next.current).toMatchObject({ gameId: "robot", level: 10 });
    const back = stepPrevious(next, eligible)!;
    expect(back.current).toMatchObject({ gameId: "water", href: board, instanceId: s.current?.instanceId });
  });

  it("migrates a stored v1 (age band) session to its Level and keeps old boards exactly", () => {
    const v1 = {
      v: 1, id: "abc", band: 4, mode: "single", gameId: "sofa", reserved: null, seen: ["sofa"], history: [], forward: [],
      current: { instanceId: "a".repeat(24), gameId: "sofa", seed: 77, releaseId: "b1", href: "/sofa?band=4&seed=77&lvl=3" },
    };
    const migrated = parseStoredSession(v1);
    expect(migrated).toMatchObject({ v: 2, level: 6, mode: "single", gameId: "sofa" });
    expect(migrated?.current?.href).toBe("/sofa?band=4&seed=77&lvl=3");
    expect(migrated?.current?.level).toBeUndefined();
    const v2 = parseStoredSession(JSON.parse(JSON.stringify({ ...migrated, levels: { water: 9, evil: 3 } })));
    expect(v2?.levels).toEqual({ water: 9 });
    expect(parseStoredSession({ ...migrated, level: 11 })).toBeNull();
    expect(parseStoredSession({ ...migrated, current: { ...migrated!.current, level: 0 } })).toBeNull();
    expect(parseStoredSession({ ...v1, band: 7 })).toBeNull();
  });
});

describe("device level choice (versioned, basic, no progression)", () => {
  it("a hub choice sets the Level and resets per-game levels; child reports update only that game", () => {
    saveSelectedLevel(7);
    recordGameLevel("water", 9);
    recordGameLevel("not-a-game", 5);
    recordGameLevel("robot", 12);
    expect(readLevelPrefs()).toEqual({ v: 2, selected: 7, games: { water: 9 } });
    saveSelectedLevel(3);
    expect(readLevelPrefs()).toEqual({ v: 2, selected: 3, games: {} });
    saveSelectedLevel(3);
    recordGameLevel("water", 4);
    expect(readSelectedLevel()).toBe(3);
  });

  it("migrates the legacy age choice and keeps review choices separate", () => {
    localStorage.setItem("ayla-commons-band-v1", "4");
    expect(readSelectedLevel()).toBe(6);
    saveSelectedLevel(10, true);
    expect(readSelectedLevel(true)).toBe(10);
    expect(readSelectedLevel()).toBe(6);
    localStorage.setItem("ayla-hub-levels-v2", JSON.stringify({ v: 2, selected: 0, games: {} }));
    expect(readSelectedLevel()).toBe(6); // invalid v2 data is ignored
  });
});

describe("level menu eligibility is independent of age but keeps availability and hidden status", () => {
  const rec = (id: string, over: Record<string, unknown> = {}) => ({ ...CATALOG_SNAPSHOT.records.find((r) => r.id === id)!, ...over });
  const reg = (catalogId: string, gameId: string) => ({ [catalogId]: { catalogId, gameId, url: `https://${gameId}-host.lovable.app`, releaseId: "b1" } });

  it("launchable = available + registered + not hidden, whatever the ages; ages only pick the compatibility band", () => {
    const m = parseReleaseManifest({
      catalog: { version: 2, revision: "r", records: [
        rec("v2-robot", { release: "available", minAge: 7, maxAge: 10, hidden: false }),
        rec("v2-sofa", { release: "available", minAge: 4, maxAge: 10, hidden: true }),
        rec("v2-seating", { release: "coming-soon", minAge: 6, maxAge: 10, hidden: false }),
        rec("v1-riddle", { release: "available", minAge: 11, maxAge: 12, hidden: false }),
        rec("v1-sudoku", { release: "available", minAge: 5, maxAge: 10, hidden: false }),
      ] },
      registry: { version: 1, revision: "r", games: { ...reg("v2-robot", "robot"), ...reg("v2-sofa", "sofa"), ...reg("v2-seating", "seating"), ...reg("v1-riddle", "ticket") } },
    });
    expect(hubLaunchableGames(m).map((g) => [g.game.gameId, g.bands])).toEqual([["robot", [4, 5, 6]]]);
  });

  it("the menu lists every non-hidden game at every Level; coming-soon games are never playable", () => {
    const counts = [1, 5, 10].map((level) => gamesForLevel(CATALOG_SNAPSHOT, level).length);
    expect(new Set(counts).size).toBe(1);
    expect(gamesForLevel(CATALOG_SNAPSHOT, 1).some((g) => g.hidden)).toBe(false);
    expect(gamesForLevel(CATALOG_SNAPSHOT, 10).filter((g) => g.release !== "available").every((g) => !g.adapter)).toBe(true);
  });
});
