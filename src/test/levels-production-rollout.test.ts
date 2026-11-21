import { describe, expect, it } from "vitest";
import { PRODUCTION_UPGRADED_GAME_IDS, supportsLevelsV2 } from "@/host/level-capabilities";
import { PUBLIC_GAMES, PUBLIC_GAME_IDS } from "@/host/public-games";
import { parseReleaseManifest } from "@/host/manifest";
import { sessionTargets } from "@/host/eligibility";
import { reviewTargets } from "@/host/review-origins";
import { buildLaunchUrl, normalizeGameHref } from "@/host/protocol";
import { legacyBandFor } from "@/lib/levels";
import { CATALOG_SNAPSHOT } from "@/lib/public-catalog";

const CANONICAL = "https://aylas-puzzles.lovable.app";
const FOURTEEN = ["sudoku", "take", "ordering", "radio", "seaside", "airship", "money-change", "trains", "robot", "curiosity", "sofa", "water", "seating", "ticket"];

/** All 14 public games released at their own (approved) registry origins. */
function liveManifest() {
  const records = PUBLIC_GAMES.map((game) => ({ ...CATALOG_SNAPSHOT.records.find((r) => r.id === game.catalogId)!, release: "available", hidden: false }));
  const games = Object.fromEntries(PUBLIC_GAMES.map((game) => [game.catalogId, { catalogId: game.catalogId, gameId: game.gameId, url: `https://aylas-${game.gameId}.lovable.app`, releaseId: `${game.gameId}-v2` }]));
  return parseReleaseManifest({ catalog: { version: 2, revision: "r", records }, registry: { version: 1, revision: "r", games } });
}

describe("production Levels 1–10 rollout capability", () => {
  it("marks exactly the 14 fixed public games as upgraded", () => {
    expect([...PRODUCTION_UPGRADED_GAME_IDS].sort()).toEqual([...FOURTEEN].sort());
    expect(new Set(PRODUCTION_UPGRADED_GAME_IDS).size).toBe(14);
    expect([...PUBLIC_GAME_IDS].sort()).toEqual([...FOURTEEN].sort());
    expect(supportsLevelsV2("not-a-game")).toBe(false);
    expect(supportsLevelsV2(undefined)).toBe(false);
  });

  it("every released game is a v2 target at its registry origin and release (origins are never swapped)", () => {
    const targets = sessionTargets(liveManifest().catalog, liveManifest().registry, CANONICAL);
    expect(targets.map((t) => t.gameId).sort()).toEqual([...FOURTEEN].sort());
    for (const t of targets) {
      expect(t.levelsV2).toBe(true);
      expect(t.origin).toBe(`https://aylas-${t.gameId}.lovable.app`);
      expect(t.releaseId).toBe(`${t.gameId}-v2`);
    }
    // The private review mapping never applies on the published hub.
    expect(reviewTargets(targets, CANONICAL)).toBeNull();
  });

  it("each of the 14 games launches at Level 10 with difficulty=v2&level=10 on its fixed path (no clamp to 2)", () => {
    const targets = sessionTargets(liveManifest().catalog, liveManifest().registry, CANONICAL);
    for (const game of PUBLIC_GAMES) {
      const target = targets.find((t) => t.gameId === game.gameId)!;
      const band = legacyBandFor(target.bands, 10)!;
      const url = new URL(buildLaunchUrl({ origin: target.origin, game, band, level: 10, levelsV2: target.levelsV2, identity: { session: "session1234", nonce: "nonce12345", gameId: game.gameId }, phase: "active", seed: 7 }));
      expect(url.origin).toBe(target.origin);
      expect(url.pathname).toBe(game.path);
      expect(url.searchParams.getAll("difficulty")).toEqual(["v2"]);
      expect(url.searchParams.getAll("level")).toEqual(["10"]);
      // A child's Level-10 report stays Level 10.
      const fixed = new URLSearchParams(game.fixed).toString();
      const href = `${game.path}?${fixed ? `${fixed}&` : ""}difficulty=v2&level=10`;
      expect(normalizeGameHref(game, href)).toBe(href);
    }
  });

  it("legacy hrefs stay legacy: an unversioned level 3 is the old cap (2), never Level 3", () => {
    const trains = PUBLIC_GAMES.find((g) => g.gameId === "trains")!;
    expect(normalizeGameHref(trains, "/adventures?game=trains&level=3")).toBe("/adventures?game=trains&level=2");
  });
});
