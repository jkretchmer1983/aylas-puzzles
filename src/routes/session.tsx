import { useEffect } from "react";
import { createFileRoute, useNavigate, useRouterState } from "@tanstack/react-router";
import { SessionShell } from "@/host/SessionShell";
import { publicGameById } from "@/host/public-games";
import { DIFFICULTY_V2, isCanonicalLevelSearch, isLevel, readHubLevelQuery } from "@/lib/levels";
import { readSelectedLevel } from "@/lib/level-prefs";

/**
 * Canonical: /session?difficulty=v2&level=N&mode=single|all[&game=X][&step=next|previous].
 * A legacy band link migrates to its Level; an invalid or unversioned level falls back to the saved Level.
 * Either way the address bar is rewritten (replace) to the canonical form before the session starts.
 */
type Search = { difficulty?: typeof DIFFICULTY_V2 | undefined; level?: number | undefined; band?: undefined; mode: "single" | "all"; game?: string | undefined; step?: "next" | "previous" | undefined };

export const Route = createFileRoute("/session")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>): Search => {
    const game = typeof s.game === "string" && publicGameById(s.game) ? s.game : undefined;
    // step: a standalone host's top arrow (only with mode=all and a known public gameId).
    const step = game && s.mode === "all" && (s.step === "next" || s.step === "previous") ? s.step : undefined;
    const query = readHubLevelQuery(s);
    const level = query.kind === "v2" || query.kind === "legacy" ? query.level : undefined;
    return { // Explicit keys: unvalidated raw values (a stale band, an unversioned or invalid level) must not leak through.
      difficulty: level !== undefined ? DIFFICULTY_V2 : undefined, level, band: undefined, mode: s.mode === "all" || !game ? "all" : "single", game, step };
  },
  head: () => ({
    meta: [
      { title: "Playing — Ayla’s Puzzles" },
      { name: "description", content: "Your Ayla’s Puzzles adventure, with the next puzzle ready to go." },
      { property: "og:title", content: "Playing — Ayla’s Puzzles" },
      { property: "og:description", content: "Your Ayla’s Puzzles adventure, with the next puzzle ready to go." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SessionRoute,
});

function SessionRoute() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const searchStr = useRouterState({ select: (state) => state.location.searchStr });
  const canonical = isLevel(search.level) && isCanonicalLevelSearch(searchStr);
  const level = isLevel(search.level) ? search.level : readSelectedLevel();
  const { mode, game, step } = search;
  useEffect(() => {
    if (canonical) return;
    void navigate({ to: "/session", search: { difficulty: DIFFICULTY_V2, level, mode, game, step }, replace: true });
  }, [canonical, level, mode, game, step, navigate]);
  if (!canonical) return null;
  // All-mode sessions key by level only, so cleaning a consumed step from the address bar never remounts.
  return <SessionShell key={mode === "all" ? `${level}-all` : `${level}-single-${game ?? ""}`} level={level} mode={mode} gameId={mode === "single" ? game : undefined} step={step && game ? { gameId: game, step } : undefined} />;
}
