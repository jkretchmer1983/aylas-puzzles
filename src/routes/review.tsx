import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { SessionShell } from "@/host/SessionShell";
import { publicGameById, PUBLIC_GAMES } from "@/host/public-games";
import { sessionTargets } from "@/host/eligibility";
import { REVIEW_CHILD_ORIGINS, reviewHarnessAllowed, reviewTargets } from "@/host/review-origins";
import { refreshCatalog, useCatalog, useManifestStatus, useRegistry } from "@/lib/catalog-store";
import { DIFFICULTY_V2, LEVELS, isCanonicalLevelSearch, isLevel, levelLabel, readHubLevelQuery } from "@/lib/levels";
import { readSelectedLevel, saveSelectedLevel } from "@/lib/level-prefs";

type Search = { difficulty?: typeof DIFFICULTY_V2 | undefined; level?: number | undefined; band?: undefined; mode?: "single" | "all" | undefined; game?: string | undefined };

/** Opt-in PRIVATE review harness: real hub session against each child's private review preview. */
export const Route = createFileRoute("/review")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>): Search => {
    const game = typeof s.game === "string" && publicGameById(s.game) ? s.game : undefined;
    const mode = s.mode === "all" ? "all" : s.mode === "single" && game ? "single" : undefined;
    const query = readHubLevelQuery(s);
    const level = query.kind === "v2" || query.kind === "legacy" ? query.level : undefined;
    // Explicit keys: unvalidated raw values (a stale band, an unversioned or invalid level) must not leak through.
    return { difficulty: level !== undefined ? DIFFICULTY_V2 : undefined, level, band: undefined, mode, game: mode === "single" ? game : undefined };
  },
  head: () => ({
    meta: [
      { title: "Private review — Ayla’s Puzzles" },
      { name: "description", content: "Private review of the shared game controls across Ayla’s Puzzles preview games." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Private review — Ayla’s Puzzles" },
      { property: "og:description", content: "Private review of the shared game controls across Ayla’s Puzzles preview games." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ReviewRoute,
});

function ReviewRoute() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const searchStr = useRouterState({ select: (state) => state.location.searchStr });
  const allowed = typeof window !== "undefined" && reviewHarnessAllowed(window.location.origin);
  const canonical = isLevel(search.level) && isCanonicalLevelSearch(searchStr);
  const level = isLevel(search.level) ? search.level : readSelectedLevel(true);
  const { mode, game } = search;
  useEffect(() => {
    if (!allowed || canonical) return;
    void navigate({ to: "/review", search: { difficulty: DIFFICULTY_V2, level, mode, game }, replace: true });
  }, [allowed, canonical, level, mode, game, navigate]);
  if (!allowed) return <main className="min-h-dvh bg-background p-6 text-foreground">
    <h1 className="text-xl font-semibold">Private review only</h1>
    <p className="mt-2 max-w-prose">This review page works only on a private preview of the hub. Nothing is launched here.</p>
    <Link to="/" search={{ difficulty: DIFFICULTY_V2, level }} className="mt-4 inline-flex min-h-12 items-center font-semibold underline">All games</Link>
  </main>;
  if (!canonical) return null;
  if (mode) return <SessionShell key={`review-${level}-${mode}-${game ?? ""}`} review level={level} mode={mode} gameId={game} />;
  return <ReviewPicker level={level} />;
}

function ReviewPicker({ level }: { level: number }) {
  const catalog = useCatalog();
  const registry = useRegistry();
  const status = useManifestStatus();
  const navigate = useNavigate();
  const [origin, setOrigin] = useState("");
  useEffect(() => { setOrigin(window.location.origin); void refreshCatalog(true); }, []);
  const eligible = useMemo(() => origin ? reviewTargets(sessionTargets(catalog, registry, origin), origin) ?? [] : [], [catalog, registry, origin]);
  const ready = new Set(eligible.map((t) => t.gameId));
  const choose = (next: number) => {
    saveSelectedLevel(next, true);
    void navigate({ to: "/review", search: { difficulty: DIFFICULTY_V2, level: next }, replace: true });
  };
  return <main className="min-h-dvh overflow-x-hidden bg-background p-4 text-foreground sm:p-8">
    <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Private review harness · not the live menu</p>
    <h1 className="mt-1 text-2xl font-bold">Shared controls review</h1>
    <p className="mt-2 max-w-prose">Opens each game’s private review preview inside the real hub session. Check: top Next opens a different game, Previous brings back the earlier game with its work, and the centre New keeps the same game and Level.</p>
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <label htmlFor="review-level" className="font-semibold">Level</label>
      <select id="review-level" value={level} onChange={(event) => choose(Number(event.target.value))}
        className="min-h-11 rounded-full border border-input bg-background px-4 font-semibold">
        {LEVELS.map((n) => <option key={n} value={n}>{levelLabel(n)}</option>)}
      </select>
    </div>
    <p className="mt-4" role="status">{status === "pending" ? "Checking the live game list…" : status === "failed" ? "Couldn’t load the live game list; showing the last saved one." : `${eligible.length} games ready · ${levelLabel(level)}.`}</p>
    <div className="mt-3">
      <Link to="/review" search={{ difficulty: DIFFICULTY_V2, level, mode: "all" }} disabled={!eligible.length}
        className="inline-flex min-h-12 items-center rounded-full bg-primary px-5 font-semibold text-primary-foreground aria-disabled:opacity-50">Play all</Link>
    </div>
    <ul className="mt-4 grid gap-2 sm:grid-cols-2">
      {PUBLIC_GAMES.map((g) => <li key={g.gameId} className="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-input p-3">
        <span className="min-w-0"><span className="block font-semibold">{g.title}</span><span className="block break-all text-xs text-muted-foreground">{REVIEW_CHILD_ORIGINS[g.gameId]}</span></span>
        {ready.has(g.gameId)
          ? <Link to="/review" search={{ difficulty: DIFFICULTY_V2, level, mode: "single", game: g.gameId }} className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-input px-4 font-semibold">Open</Link>
          : <span className="shrink-0 text-sm text-muted-foreground">Not released</span>}
      </li>)}
    </ul>
  </main>;
}
