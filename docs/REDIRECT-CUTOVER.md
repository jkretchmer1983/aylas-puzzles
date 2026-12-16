> **Superseded (2026-12-16):** the old address now redirects (308) to `https://aylaspuzzles.com` via `src/lib/legacy-hub-redirect.ts` in `src/start.ts`. The 302-to-unified hook described below was removed from `src/server.ts`; this file is kept as history only.

# Old hub → unified app redirect
- Before SHA: cd923c151bb3f4f47699babde5f6df30397f996b; rollback public release: 20261121210323-q4f62x.
- Mechanism: `src/server.ts` returns 302 (no-store) from `redirectTarget` in `src/lib/site-redirect.ts` for top-level GET/HEAD document loads on aylas-puzzles.lovable.app only, to fixed https://aylas-puzzles-unified.lovable.app.
- Kept: `/`, `/session`, `/play` with allowlisted validated query (difficulty, level, band, mode, game, seed); other paths → `/` keeping level. Hash is preserved by the browser. Secrets/session/nonce params dropped.
- Untouched: iframes, API, assets, files, preview/localhost, other hosts. Progress stays on the old origin.
- Rollback: set SITE_REDIRECT_ENABLED=false and republish, or republish the before release.

## Release validation (source SHA fedf3cf0e0db4aadcc4d83902dbf47015c8f58ce)
- Changed files since cd923c1: package.json, bun.lock, docs/REDIRECT-CUTOVER.md, src/lib/site-redirect.ts, src/server.ts, src/test/site-redirect.test.ts.
- package.json @lovable.dev/vite-tanstack-config 2.27.1→2.28.0 came from platform commit 38ec89d ("Work in progress", before the redirect work); fedf3cf syncs bun.lock (2.28.0, integrity sha512-giWB…). Clean `git archive` + `bun install --frozen-lockfile` installed 2.28.0.
- Clean checkout: typecheck OK; `vite build` OK (nitro cloudflare-module). 197 tests passed on identical code (fedf3cf changes only bun.lock).
- Built worker `dist/server/index.mjs` fetch with Host aylas-puzzles.lovable.app:
  - document `/` → 302 unified `/`, no-store; `/session?difficulty=v2&level=10&mode=single&game=ticket` → 302 same path+query; `/play?band=3` → 302 same.
  - host_session/nonce/token dropped; `//evil.com…` and `?game=https://evil.com` → unified `/`; unknown `/nope/deep?difficulty=v2&level=7&seed=9` → unified `/?difficulty=v2&level=7`.
  - iframe `/session…` → normal app (307 canonical, not cross-origin); `/api/release` → 200 (also as document); static script not redirected; preview host → 200.
- Unified public site: `/play?band=3` and the Ticket Level 10 session resolve to 200.
