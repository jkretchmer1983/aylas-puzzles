# Old hub → unified app redirect
- Before SHA: cd923c151bb3f4f47699babde5f6df30397f996b; rollback public release: 20261121210323-q4f62x.
- Mechanism: `src/server.ts` returns 302 (no-store) from `redirectTarget` in `src/lib/site-redirect.ts` for top-level GET/HEAD document loads on aylas-puzzles.lovable.app only, to fixed https://aylas-puzzles-unified.lovable.app.
- Kept: `/`, `/session`, `/play` with allowlisted validated query (difficulty, level, band, mode, game, seed); other paths → `/` keeping level. Hash is preserved by the browser. Secrets/session/nonce params dropped.
- Untouched: iframes, API, assets, files, preview/localhost, other hosts. Progress stays on the old origin.
- Rollback: set SITE_REDIRECT_ENABLED=false and republish, or republish the before release.
