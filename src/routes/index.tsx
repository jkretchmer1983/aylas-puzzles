import { createFileRoute, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { ArrowRight, Check, Clock3, LoaderCircle, Play, RotateCcw, X } from "lucide-react";
import { playForestSound, setForestSoundEnabled } from "@/lib/forest-audio";
import { playAllNote } from "@/lib/play-all";
import { roleAdapterResolver } from "@/host/eligibility";
import { publicGameById } from "@/host/public-games";
import { consumeMenuReturn, saveMenuReturn, type MenuAnchor, type MenuReturnState } from "@/lib/menu-state";
import { readLevelPrefs, saveSelectedLevel } from "@/lib/level-prefs";
import { DEFAULT_LEVEL, DIFFICULTY_V2, LEVELS, LEVELS_RANGE_LABEL, isCanonicalLevelSearch, isLevel, levelLabel, readHubLevelQuery } from "@/lib/levels";
import { supportsLevelsV2 } from "@/host/level-capabilities";
import { claimMenuScroll, isInitialPageRender } from "@/lib/scroll-ownership";
import { gamesForLevel, playableGamesForLevel, type CatalogGame } from "@/lib/public-catalog";
import { refreshCatalog, useCatalog, useManifestStatus, useRegistry } from "@/lib/catalog-store";
import { HOST_ROLE } from "@/host/config";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import sceneLandscape from "@/assets/stacked/stacked-worlds-landscape.webp.asset.json";
import scenePortrait from "@/assets/stacked/stacked-worlds-portrait.webp.asset.json";
import scenePhoneTall from "@/assets/stacked/stacked-worlds-phone-tall.webp.asset.json";
import { SCENE_DRIFT_BOOT, useSceneParallax } from "@/lib/scene-parallax";
import { LevelDropdown } from "@/components/commons/LevelDropdown";
import "@fontsource/baloo-2/800.css";
import "@/puzzle-commons.css";

/** Canonical: /?difficulty=v2&level=N. A legacy ?band= link migrates to its Level; invalid levels are ignored. */
type HomeSearch = { difficulty?: typeof DIFFICULTY_V2 | undefined; level?: number | undefined; band?: undefined; pick?: 1 | undefined };

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): HomeSearch => {
    const query = readHubLevelQuery(search);
    const level = query.kind === "v2" || query.kind === "legacy" ? query.level : undefined;
    return {
      // Explicit keys: unvalidated raw values (a stale band, an unversioned or invalid level) must not leak through.
      difficulty: level !== undefined ? DIFFICULTY_V2 : undefined, level, band: undefined,
      pick: search.pick ? 1 : undefined,
    };
  },
  head: () => ({
    meta: [
      { title: "Ayla’s Puzzles — Every puzzle has a story." },
      { name: "description", content: "Choose a level and find something worth figuring out: story puzzle adventures for curious kids." },
      { property: "og:title", content: "Ayla’s Puzzles — Every puzzle has a story." },
      { property: "og:description", content: "Choose a level and find something worth figuring out: story puzzle adventures for curious kids." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PuzzleCommons,
});

/** Upper bound for keeping the returned-to card in place while thumbnails above it finish sizing. */
const SETTLE_MS = 2500;

/**
 * An element's viewport top from layout offsets, ignoring transforms: the catalog's arrival animation scales
 * and shifts it for a moment on every menu mount, which would mislead a getBoundingClientRect-based anchor.
 */
function layoutTop(el: HTMLElement): number {
  let top = 0;
  for (let node: HTMLElement | null = el; node; node = node.offsetParent as HTMLElement | null) top += node.offsetTop;
  return top - window.scrollY;
}

/** The menu card a return should land on: the given card, else the one across the middle of the screen. */
function menuAnchor(cardId?: string): MenuAnchor | undefined {
  const cards = [...document.querySelectorAll<HTMLElement>(".commons-card[data-card-id]")];
  const mid = window.innerHeight / 2;
  const card = (cardId ? cards.find((item) => item.dataset.cardId === cardId) : undefined)
    ?? cards.find((item) => { const rect = item.getBoundingClientRect(); return rect.top <= mid && rect.bottom >= mid; })
    ?? cards.find((item) => item.getBoundingClientRect().bottom > 0);
  const id = card?.dataset.cardId;
  return card && id ? { id, top: layoutTop(card) } : undefined;
}

function PuzzleCommons() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const linkLevel = isLevel(search.level) ? search.level : undefined;
  const [level, setLevel] = useState(linkLevel ?? DEFAULT_LEVEL);
  const searchStr = useRouterState({ select: (state) => state.location.searchStr });
  const catalog = useCatalog();
  const registry = useRegistry();
  // Role-aware playability: master build = installed adapters; production hub = available + registered host.
  const resolveAdapter = useMemo(() => roleAdapterResolver(catalog, registry), [catalog, registry]);
  const [preview, setPreview] = useState<CatalogGame>();
  const [quickBar, setQuickBar] = useState(false);
  const dockRef = useRef<HTMLElement>(null);
  const quickRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<HTMLDivElement>(null);
  useSceneParallax(sceneRef);
  const previewTrigger = useRef<HTMLButtonElement | null>(null);
  const games = useMemo(() => gamesForLevel(catalog, level, resolveAdapter), [catalog, level, resolveAdapter]);
  const manifestStatus = useManifestStatus();
  // Hub: until this load's release registry is known (first visit, slow or failed fetch), published games are
  // "checking", never mislabelled Coming soon; they only become playable from the real registry.
  const registryUnknown = HOST_ROLE === "hub" && manifestStatus !== "fresh" && Object.keys(registry.games).length === 0;
  const ready = games.filter((game) => game.adapter);
  const checking = registryUnknown ? games.filter((game) => !game.adapter && game.release === "available") : [];
  const upcoming = games.filter((game) => !game.adapter && !checking.includes(game));
  const playable = useMemo(() => playableGamesForLevel(catalog, level, resolveAdapter), [catalog, level, resolveAdapter]);

  // An explicit link Level (or a migrated legacy age link) becomes the saved choice; otherwise the saved
  // Level is used. A non-canonical address (legacy band, invalid or missing level) is replaced in place.
  useEffect(() => {
    const saved = readLevelPrefs()?.selected;
    const next = linkLevel ?? saved ?? DEFAULT_LEVEL;
    setLevel(next);
    if (linkLevel !== undefined && linkLevel !== saved) saveSelectedLevel(linkLevel);
    if (!isCanonicalLevelSearch(searchStr)) void navigate({ to: "/", search: { difficulty: DIFFICULTY_V2, level: next, pick: search.pick }, replace: true, resetScroll: false });
  }, [linkLevel, search.pick, searchStr, navigate]);
  useEffect(() => {
    try { setForestSoundEnabled(localStorage.getItem("forest-sound") !== "off"); } catch { setForestSoundEnabled(true); }
  }, []);

  // Offline and private-dashboard responses keep the last valid catalog.
  useEffect(() => { void refreshCatalog(true); }, []);

  // Return from a game: restore the saved menu position exactly once, before paint, for the Level it was saved
  // with. A deliberate level choice or the visitor's own wheel/touch/key scrolling cancels a pending restore, and
  // on a full page load a scroll already made before hydration wins.
  const pendingReturn = useRef<MenuReturnState | undefined>(undefined);
  // While thumbnails above the restored card are still sizing, keep that card at its saved viewport offset
  // (bounded; the visitor's own wheel/touch/key input or a level choice ends it at once).
  const settlingAnchor = useRef<MenuAnchor | undefined>(undefined);
  const settleUntil = useRef(0);
  useLayoutEffect(() => {
    const saved = consumeMenuReturn();
    if (!saved || (isInitialPageRender() && window.scrollY > 0)) return;
    pendingReturn.current = saved;
    claimMenuScroll();
    const drop = () => { pendingReturn.current = undefined; settlingAnchor.current = undefined; };
    const options = { passive: true, once: true } as const;
    window.addEventListener("wheel", drop, options);
    window.addEventListener("touchstart", drop, options);
    window.addEventListener("keydown", drop, options);
    return () => {
      window.removeEventListener("wheel", drop);
      window.removeEventListener("touchstart", drop);
      window.removeEventListener("keydown", drop);
    };
  }, []);
  useLayoutEffect(() => {
    const saved = pendingReturn.current;
    if (saved && saved.level === level) {
      pendingReturn.current = undefined;
      window.scrollTo({ top: saved.scrollY, behavior: "instant" });
      settlingAnchor.current = saved.anchor;
      settleUntil.current = performance.now() + SETTLE_MS;
    }
    if (!settlingAnchor.current) return;
    // Cleanup only disconnects (an effect re-run re-arms it); the anchor itself ends on its deadline, on the
    // visitor's own input, or on a level choice.
    const align = () => {
      const anchor = settlingAnchor.current;
      if (!anchor || performance.now() > settleUntil.current) { settlingAnchor.current = undefined; return; }
      const card = document.querySelector<HTMLElement>(`[data-card-id="${CSS.escape(anchor.id)}"]`);
      if (!card) return;
      const delta = Math.round(layoutTop(card) - anchor.top);
      if (Math.abs(delta) > 1) window.scrollBy({ top: delta, behavior: "instant" });
    };
    align();
    const observer = new ResizeObserver(align);
    // Anything above the card can still settle (hero type, dock, catalog thumbnails); watch all of it.
    for (const el of [document.querySelector(".commons-hero"), dockRef.current, document.getElementById("commons-catalog")]) if (el) observer.observe(el);
    const timer = window.setTimeout(() => { settlingAnchor.current = undefined; observer.disconnect(); }, Math.max(0, settleUntil.current - performance.now()));
    return () => { observer.disconnect(); window.clearTimeout(timer); };
  }, [level]);

  // Compact level bar appears once the in-flow dock has slid up behind the place the bar occupies (just under the
  // protected sign, where the canopy hides the dock). Both bar and dock are out of/fixed in layout and move
  // monotonically with scroll, so toggling this cannot change page height or bounce across the threshold.
  useEffect(() => {
    const dock = dockRef.current;
    const quick = quickRef.current;
    if (!dock || !quick) return;
    let frame = 0;
    const check = () => {
      frame = 0;
      const railTop = quick.parentElement?.getBoundingClientRect().top ?? 0;
      setQuickBar(dock.getBoundingClientRect().bottom <= railTop + quick.offsetHeight);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(check); };
    check();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("scroll", schedule); window.removeEventListener("resize", schedule); };
  }, []);

  // Explicit hub choice: sets the launch Level (and resets per-game levels); never automatic.
  const chooseLevel = (next: number) => {
    pendingReturn.current = undefined;
    settlingAnchor.current = undefined;
    setLevel(next);
    saveSelectedLevel(next);
    void navigate({ to: "/", search: { difficulty: DIFFICULTY_V2, level: next }, replace: true, resetScroll: false });
  };

  // Menu card = single-game session; Play all = shuffled no-repeat session. The session shell owns the
  // queue and the one prepared next instance; the menu keeps the Level and scroll for Back.
  const launch = (game: CatalogGame) => {
    const current = playableGamesForLevel(catalog, level, resolveAdapter).find((item) => item.id === game.id);
    const gameId = current?.adapter?.templateId;
    if (!gameId || !publicGameById(gameId)) return;
    saveMenuReturn(level, window.scrollY, menuAnchor(game.id));
    playForestSound("tap");
    void navigate({ to: "/session", search: { difficulty: DIFFICULTY_V2, level, mode: "single", game: gameId } });
  };

  const playAll = () => {
    if (!playable.length) return;
    saveMenuReturn(level, window.scrollY, menuAnchor());
    playForestSound("tap");
    void navigate({ to: "/session", search: { difficulty: DIFFICULTY_V2, level, mode: "all" } });
  };

  const openPreview = (game: CatalogGame, trigger: HTMLButtonElement) => {
    previewTrigger.current = trigger;
    setPreview(game);
  };
  const closePreview = () => {
    setPreview(undefined);
    requestAnimationFrame(() => previewTrigger.current?.focus({ preventScroll: true }));
  };

  const onLevelKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % LEVELS.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + LEVELS.length) % LEVELS.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = LEVELS.length - 1;
    else return;
    event.preventDefault();
    const selected = LEVELS[next];
    if (selected === undefined) return;
    chooseLevel(selected);
    document.getElementById(`level-tab-${selected}`)?.focus();
  };

  return <main className="puzzle-commons">
    {/* Top canopy: the exact top slice of the same scene (same art, scale and drift) laid over the scrolling
        content, opaque through the hanging sign and softly fading below it, so content melts into the scene
        before it reaches the sign. Placed before the scene so the server-booted driver already finds it. */}
    <div className="commons-canopy" data-scene-follow aria-hidden="true" suppressHydrationWarning><SceneArt /></div>
    <div ref={sceneRef} className="commons-scene" aria-hidden="true" suppressHydrationWarning>
      <SceneArt priority />
      <span className="commons-scene-travel" />
      <span className="commons-scene-vh" />
      {/* Runs during HTML parse so the drift is right even if the visitor scrolls before hydration; the hook adopts it. */}
      <script suppressHydrationWarning dangerouslySetInnerHTML={{ __html: SCENE_DRIFT_BOOT }} />
    </div>
    <section className="commons-hero" aria-labelledby="commons-title">
      <div className="commons-hero-copy">
        {/* The hanging logo is painted into the scene; this names it for assistive tech. */}
        <p className="commons-visually-hidden">Ayla’s Puzzles</p>
        <h1 id="commons-title"><span className="commons-h1-line">Every puzzle</span> <span className="commons-h1-line">has a story.</span></h1>
        <p className="commons-tagline">Choose a level and find something worth figuring out.</p>
      </div>
    </section>

    <section ref={dockRef} className="commons-age-dock" aria-label="Choose your level">
      <div className="commons-age-main">
        <h2 id="level-label">Choose your level</h2>
        {/* Wide, tall landscape: ten numbered tabs. Phones, short landscape and narrow docks: one compact dropdown (CSS). */}
        <div className="commons-age-tabs commons-level-tabs" role="tablist" aria-labelledby="level-label">
          {LEVELS.map((item, index) => <button
            key={item}
            id={`level-tab-${item}`}
            type="button"
            role="tab"
            aria-selected={level === item}
            aria-controls="commons-catalog"
            aria-label={levelLabel(item)}
            tabIndex={level === item ? 0 : -1}
            className="commons-age-tab"
            onClick={() => chooseLevel(item)}
            onKeyDown={(event) => onLevelKeyDown(event, index)}
          >{level === item && <Check aria-hidden="true" />}{item}</button>)}
        </div>
        <LevelDropdown idPrefix="level-select" level={level} onChoose={chooseLevel} labelId="level-label" />
      </div>
    </section>

    {/* The rail rides just below the protected sign (it follows the scene drift); the bar itself only shows/hides. */}
    <div className="commons-age-quick-rail" data-scene-follow suppressHydrationWarning>
    <div ref={quickRef} className={`commons-age-quick${quickBar ? " is-shown" : ""}`} inert={!quickBar} aria-hidden={!quickBar}>
      <div className="commons-age-quick-inner">
        <span className="commons-age-select-label commons-level-quick-label" aria-hidden="true">Level</span>
        <div className="commons-age-quick-tabs commons-level-quick-tabs" role="group" aria-label="Quick level choice">
          {LEVELS.map((item) => <button
            key={item}
            type="button"
            aria-pressed={level === item}
            aria-label={levelLabel(item)}
            className="commons-age-tab"
            onClick={() => chooseLevel(item)}
          >{level === item && <Check aria-hidden="true" />}{item}</button>)}
        </div>
        <LevelDropdown idPrefix="level-quick" level={level} onChoose={chooseLevel} label="Choose your level" closed={!quickBar} />
      </div>
    </div>
    </div>

    <div id="commons-catalog" role="tabpanel" aria-labelledby={`level-tab-${level}`} className="commons-catalog">
      <p className="commons-result" aria-live="polite">{games.length} puzzle {games.length === 1 ? "adventure" : "adventures"} · {levelLabel(level)} selected</p>
      <section aria-labelledby="ready-heading" className="commons-section">
        <div className="commons-section-heading ready"><span aria-hidden="true" /><h2 id="ready-heading">Ready to play</h2><span aria-hidden="true" /></div>
        {ready.length > 0 && <div className="commons-play-all-row">
          <button className="commons-play-all" type="button" onClick={playAll} disabled={!playable.length} aria-describedby="play-all-note">
            <Play aria-hidden="true" fill="currentColor" />Play all<ArrowRight aria-hidden="true" />
          </button>
          <p id="play-all-note" className={`commons-play-all-note${playable.length === 1 ? " is-single" : ""}`}>{playAllNote(playable)}</p>
        </div>}
        {ready.length ? <div className="commons-grid" style={{ "--n": Math.min(ready.length, 5) } as CSSProperties}>{ready.map((game) => <GameCard key={game.id} game={game} onPlay={() => launch(game)} onPreview={openPreview} />)}</div>
          : checking.length ? <>
            <p className="commons-empty" role="status">{manifestStatus === "failed" ? "We couldn’t check which adventures are ready. Check your connection and try again." : "Checking which adventures are ready…"}</p>
            <div className="commons-grid" style={{ "--n": Math.min(checking.length, 5) } as CSSProperties}>{checking.map((game) => <GameCard key={game.id} game={game} checking={manifestStatus === "failed" ? "failed" : "pending"} onPlay={() => void refreshCatalog(true)} onPreview={openPreview} />)}</div>
          </>
          : <p className="commons-empty">These adventures are still being prepared. Check back soon for a game ready to play.</p>}
      </section>
      <section aria-labelledby="coming-heading" className="commons-section coming">
        <div className="commons-section-heading"><span aria-hidden="true" /><h2 id="coming-heading">Coming soon</h2><span aria-hidden="true" /></div>
        {upcoming.length ? <div className="commons-grid" style={{ "--n": Math.min(upcoming.length, 5) } as CSSProperties}>{upcoming.map((game) => <GameCard key={game.id} game={game} onPlay={() => launch(game)} onPreview={openPreview} />)}</div> : <p className="commons-empty">Every adventure is ready to play!</p>}
      </section>
    </div>

    <footer className="commons-footer"><span>Ayla’s Puzzles</span><p>A little thinking. A lot of adventure.</p></footer>

    <Dialog open={Boolean(preview)} onOpenChange={(open) => { if (!open) closePreview(); }}>
      <DialogContent className="commons-preview" showCloseButton={false}>
        {preview && <>
          <DialogTitle>{preview.name}</DialogTitle>
          <DialogDescription>{preview.description}</DialogDescription>
          <div className="commons-preview-art"><img src={preview.thumbnailUrl} alt={`Preview illustration for ${preview.name}`} /></div>
          <div className="commons-preview-status"><Clock3 aria-hidden="true" />Coming soon</div>
          <button type="button" className="commons-preview-close" autoFocus onClick={closePreview}><X aria-hidden="true" />Close</button>
        </>}
      </DialogContent>
    </Dialog>
  </main>;
}

/** The approved Stacked Worlds scene, logo included; portrait recompose for portrait screens, tall scene for narrow phones. */
function SceneArt({ priority = false }: { priority?: boolean }) {
  return <picture>
    {/* Must match the narrow-phone media query in puzzle-commons.css. */}
    <source media="(orientation: portrait) and (max-aspect-ratio: 2/3)" srcSet={scenePhoneTall.url} width={772} height={1920} />
    <source media="(orientation: portrait)" srcSet={scenePortrait.url} width={1086} height={1448} />
    <img src={sceneLandscape.url} width={1536} height={1024} alt="" fetchPriority={priority ? "high" : "auto"} decoding="async" />
  </picture>;
}

/**
 * Thumbnails already shown during this visit render eagerly: an image in the browser's list of available images
 * is complete at insertion, so returning from a game lays out every card above the saved position at its real
 * height before the one-time scroll restore (lazy images would collapse them and shift the page).
 */
const shownThumbnails = new Set<string>();
function CardThumbnail({ src }: { src: string }) {
  return <img src={src} alt="" loading={shownThumbnails.has(src) ? "eager" : "lazy"} decoding="async" draggable={false}
    ref={(img) => { if (img?.complete && img.naturalWidth) shownThumbnails.add(src); }} onLoad={() => shownThumbnails.add(src)} />;
}

function GameCard({ game, onPlay, onPreview, checking }: { game: CatalogGame; onPlay: () => void; onPreview: (game: CatalogGame, trigger: HTMLButtonElement) => void; checking?: "pending" | "failed" | undefined }) {
  if (checking) return <article className="commons-card is-upcoming" data-card-id={game.id}>
    <div className="commons-card-copy"><h3>{game.name}</h3><p>{game.description}</p></div>
    <div className="commons-thumbnail"><CardThumbnail src={game.thumbnailUrl} /></div>
    {checking === "failed"
      ? <button type="button" className="commons-card-action soon" onClick={onPlay} aria-label={`Try again to check ${game.name}`}><RotateCcw aria-hidden="true" />Try again</button>
      : <button type="button" className="commons-card-action soon" disabled aria-label={`Checking ${game.name}`}><LoaderCircle aria-hidden="true" className="animate-spin motion-reduce:animate-none" />Checking…</button>}
  </article>;
  // Only games whose released host implements Levels 1–10 say so; other playable games keep their classic
  // difficulty, and coming-soon cards make no level claim at all.
  const levelNote = game.adapter ? (supportsLevelsV2(game.adapter.templateId) ? LEVELS_RANGE_LABEL : "Classic difficulty") : undefined;
  return <article className={`commons-card ${game.adapter ? "is-playable" : "is-upcoming"}`} data-card-id={game.id}>
    <div className="commons-card-copy">{levelNote && <p className="commons-card-age">{levelNote}</p>}<h3>{game.name}</h3><p>{game.description}</p></div>
    {/* Real catalog thumbnail at its own ratio: no crop, no blurred fill. */}
    <div className="commons-thumbnail"><CardThumbnail src={game.thumbnailUrl} /></div>
    {game.adapter ? <button type="button" className="commons-card-action play" onClick={onPlay} aria-label={`Play ${game.name}`}><Play aria-hidden="true" fill="currentColor" />Play</button> : <button type="button" className="commons-card-action soon" onClick={(event) => onPreview(game, event.currentTarget)} aria-label={`Preview ${game.name}, coming soon`}><Clock3 aria-hidden="true" />Coming soon</button>}
  </article>;
}
