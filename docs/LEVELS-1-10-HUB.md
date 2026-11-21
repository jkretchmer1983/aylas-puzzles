# Levels 1–10 — hub and session contract (v2), production

Scope: the player-facing age choice in the hub is replaced by manual **Level 1–10**. No mastery, recommendations,
profiles, accounts or Workshop integration. No automatic progression. Registry, catalog data, release gating, exact
origin/source/session/nonce/path validation and the approved homepage art, parallax, cards, fonts and navigation are
unchanged. Ported from the reviewed hub remix (preview project 457e67a9…, sha 0f8399a) onto this original hub;
the remix's private review origins, direct-tab fallback, review menu links and re-hosted asset URLs were NOT ported.

## Canonical query

`difficulty=v2&level=N` — `N` is exactly `1`…`10` (plain digits: no sign, leading zero, decimal, exponent or space).

| Address | Meaning |
| --- | --- |
| `/?difficulty=v2&level=N` | Menu at Level N |
| `/session?difficulty=v2&level=N&mode=single&game=<gameId>` | One game at Level N |
| `/session?difficulty=v2&level=N&mode=all` | Play all at Level N |
| `/session?difficulty=v2&level=N&mode=all&game=<gameId>&step=next\|previous` | Standalone host arrow (consumed once) |

Validation (src/lib/levels.ts `readHubLevelQuery`; the router keeps `difficulty`/`level` raw — `keepRawLevelKeys` /
`stringifyRawLevelKeys` — so `5.0`, `1e1` or repeated keys are rejected, never coerced):

- `difficulty` present → exactly one `v2` with exactly one valid `level`; otherwise invalid (ignored).
- No `difficulty` → an unversioned `level` is ignored (never read as the new scale); a legacy `band` migrates.
- Invalid or missing → the saved Level (default 1); the address is replaced in place with the canonical form.

## Legacy migration (deterministic)

| Legacy band (ages) | 1 (4–5) | 2 (5–6) | 3 (6–7) | 4 (7–8) | 5 (8–9) | 6 (9–10) |
| --- | --- | --- | --- | --- | --- | --- |
| Level | 1 | 3 | 5 | 6 | 8 | 10 |

Reverse (Level → band): 1–2→1, 3–4→2, 5→3, 6–7→4, 8–9→5, 10→6. Applies to old hub links, the saved menu choice
(`ayla-commons-band-v1` → `ayla-hub-levels-v2`), a pending menu return and stored v1 sessions. A stored v1 session keeps
every instance and saved href byte-for-byte; legacy child level keys (`l`/`lv`/`lvl`/`level` without `difficulty`)
keep their old 1–2 meaning (3 → 2).

## Launching games

- Eligibility is independent of age: released (`available`) + registered + not hidden. Live dashboard ages only pick
  the **compatibility band** (nearest the Level's band among the bands the record covers; ties → lower). A record
  whose ages cover no app band (ages 4–10) is not launchable.
- **Upgraded games** — `PRODUCTION_UPGRADED_GAME_IDS` (src/host/level-capabilities.ts) = all 14 public games:
  sudoku, take, ordering, radio, seaside, airship, money-change, trains, robot, curiosity, sofa, water, seating,
  ticket. They receive `difficulty=v2&level=N` plus `band=<compatibility band>` for their existing host gate.
  Destinations are the approved registry entries (exact origin + releaseId); the list never adds or swaps origins.
- Any game not in the list stays classic: only `band`, never `difficulty`/`level`.
- Menu cards: "Levels 1–10" for upgraded playable games, "Classic difficulty" otherwise; coming-soon cards make no
  level claim. No age labels in counts, previews, SEO or session copy.

## Child → hub reports

`location.href` may carry `difficulty=v2&level=N` (1–10, kept exactly — no clamp). Rejected: repeated
`difficulty`/`level`, other versions, non-integer/out-of-range level, `difficulty` without `level`, and a v2 href
that also has `l`/`lv`/`lvl`. All other protocol rules are unchanged.

## Session model (HubSession v2)

- `level` = the menu Level. `levels[gameId]` = the Level the visible game reported itself this session.
- Fresh instance level = `levels[gameId] ?? level`; the tapped menu card always starts at the dock Level.
- **New** (child centre control): same game, same document; the child reports its new board via `location`.
  **Top Next/Previous** change game type; Next deals a fresh instance at its Level; Previous replays the exact saved
  href (e.g. Level 10, same seed/deal) in a fresh document after release verification.
- Hidden prepared frames never change levels. Refresh restores the same instance only for the same Level.
- Device prefs `ayla-hub-levels-v2` = `{ v: 2, selected, games }`; choosing a Level resets `games`.

## Instructions ownership

Per-level instructions for introduced tools/obstacles/constraints live in each game's YOUR MISSION card (including a
direct jump to Level 10 and its narration). The hub never rewrites child instructions or generates answer truth.

## Release order (root-owned)

1. Deploy each of the 14 upgraded child hosts at its registered origin; verify `/api/release` and that it reads
   `difficulty=v2&level=N`, reports `location` with the same pair on its fixed path, keeps the Level on New, and
   accepts the canonical hub as exact parent.
2. Update the release manifest/registry (release IDs) for those hosts.
3. Only then publish this hub. Publishing earlier would send `difficulty=v2&level=N` to hosts that may still be
   classic (they would see an unknown query key next to their usual `band`).

Machine-readable marker: `/LEVELS-INTEGRATION-RELEASE.json` (public/).

## Tests

`src/test/levels-hub.test.ts`, `src/test/levels-session-shell.test.tsx`, `src/test/levels-production-rollout.test.ts`
(14-game capability, registry origins unchanged, Level 10 unclamped on every fixed path, legacy stays legacy) plus the
updated host/session/review/scroll tests.
