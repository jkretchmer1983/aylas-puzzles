# Hub installation

## Manual Levels 1–10 (original hub; integrated, NOT published — root releases after all 14 games)
- [x] Port core Levels changes from the reviewed hub remix onto current source: Level 1–10 dock/rail/dropdown, no ages on child-facing hub, age-independent eligibility, canonical `difficulty=v2&level=N` with strict validation and legacy band/session migration, session v2 (New vs Next/Previous, Previous replay, per-game levels, prepared silent frames), saved level.
- [x] PRODUCTION_UPGRADED_GAME_IDS = all 14 public games (registry origins unchanged); no private review origins, direct-tab fallback or foreign asset URLs ported.
- [x] Tests (190) and browser checks; LEVELS-INTEGRATION-RELEASE.json marker.
- [ ] Root: deploy and verify all 14 upgraded game hosts at their registered origins, update manifest, then publish this hub (blocked on child releases; publishing is root-owned).

## Water (Cloud Hired a Plumber) hub connection — draft only
- [x] Add water allowlist entry, location fields (game/age/deal/level 1|2), own-loader capability and water-only directional type navigation with exact seats; focused tests.
- [ ] Root: publish the water host, register it in the release service and accept/publish this draft (blocked on root deployment/registration).

## Shared controls: type navigation + two levels (private hub draft, no accept/publish)
- [x] Top Next/Previous change puzzle type in single and Play all sessions; Previous restores earlier work; standalone `/session?…&step=` consumed once; levels l/lv/lvl 1–2 (legacy 3 → 2); menu shows Checking/Try again instead of Coming soon while the registry is unknown.
- [x] QA notes + screenshots in public/qa/controls-two-level-navigation/, commit (ec2877b).
- [x] Private-QA review harness built at /review (private QA origins only; real SessionShell; simulated-origin browser checks pass).
- [x] Airship review origin → preview-4 (reassigned during refresh); Previous/forward restores verify target origin+release before leaving the current puzzle.
- [x] Accept exact single `level` key (Train reports level=1|2; legacy 3 → 2) alongside l/lv/lvl; Train /adventures location+resume test.
- [x] Train-only legacy `location` payload (bridge 886b444): exact /adventures, validated keys, canonical game=trains from verified identity; href preferred when present.
- [x] Reconcile main 91f183e (Stacked Worlds homepage, Train/Till loaders, Till compact slow recovery) into this draft; keep type navigation, levels, Train fixes, restore release checks and opt-in /review.
- [x] Reconcile main 8e62144 (menu return consumed once, shared scroll-only parallax driver, scroll ownership, canopy/quick rail/card text) into this draft; main files verbatim, homepage keeps Checking/Try again cards.
- [x] Reconcile main a97e934 (Cloud Hired a Plumber/water host: allowlist, location fields, own loader, directional `next`) into this draft; water's ±1 now drives the shared type Next/Previous with saved-work history.
- [ ] Real child verification through /review: opt-in route on private QA hub origin only, mapping the 13 private child preview origins; reuse real SessionShell (identity, age, release, readiness, max 2 frames, suppression); test real child Next/Previous/New/levels; review link + portrait/landscape screenshots. Blocked: signed-in private child frames refuse the hub preview as parent; awaiting final all-host origin map after child refreshes.

## Train and Till loader release support
- [x] Extend only published child-loader capability to trains and money-change; preserve prior ten and all other host behavior (109 tests; build OK).
- [x] Publish original canonical hub (20261119102618-jd3ylf -> 20261119223351-ycy9mb) and verify 24 canonical cold/cached launches at six sizes: zero hub starting cover/opening text over child loaders; 12 Next promotions kept the prepared iframe and seed; Back keeps age. Results and 72 screenshot pointers at public/qa/train-till-hub/results.json.
- [x] Till's 20 s hub slow cover hid its loader until real ready (33-47 s): replaced for money-change only by a compact non-blocking recovery panel (same slow state, timeout and handlers).
- [x] Published the slow-cover fix (hub 20261119234759-ewi3at) and verified canonical Till past 20 s at six sizes cold/cached; results in public/qa/train-till-hub/slow-cover-fix.json.

## Final two approved loader release support
- [x] Extend only published child-loader capability to robot and seaside; preserve prior eight and all other host behavior (109 tests passed).
- [x] Publish original canonical hub (public release 20261119083812-crk9dv -> 20261119102618-jd3ylf) and verify Robot + Seaside: 24 canonical cold/cached captures at six sizes, zero hub cover/opening text, iframe on top; 12 Next promotions kept the prepared iframe; 6 real Seaside wins; Back keeps age. Results and 66 screenshot pointers at public/qa/final-two-hub/results.json. Exact deployed SHA unverified (inherited sourceVersion 50b7764).

## Five approved loader release support
- [x] Extend only published child-loader capability to ticket, take, seating, sofa and ordering; preserve prior three and all other host behavior.
- [x] Run scoped regressions (80 passed; automatic build OK) and 60 canonical cold/cached captures across six viewports; no parent veil in all 60, before-ready in 53. Real story reveals and Next checked; take win-to-Next preserved prepared document. Child timing/Seating repeated-Next limits recorded, not changed.
- [x] Publish original canonical hub; public release changed from 20261119055257-opem1r to 20261119083812-crk9dv. Save 74 canonical screenshot pointers and results at public/qa/approved-five-hub/results.json. Exact deployed SHA remains unverified (inherited sourceVersion 50b7764).

## Approved child-loader hub cover fix
- [x] Scope child-owned starting presentation to Airship, Radio and Curiosity without changing readiness or registry.
- [x] Run focused regressions and real parent/live-child loading checks; save QA evidence (70 tests; 18 real live-child loader captures; Radio preserved-document promotion; timeout and other-game fallback).
- [x] Publish canonical hub and verify all three live loaders before ready; public build/release ID 20261119055056-4i047p. Exact deployed SHA is unavailable because public sourceVersion still reports inherited 50b7764; QA records this limitation without changing the endpoint.

## Train menu connection
- [x] Add only the train allowlist entry and narrowly scoped location fields; retain live dashboard eligibility.
- [x] Run focused regressions and check the live registration once; save for user deployment without publishing.
- [x] Live train handshake/Next verified after registration (see Train and Till loader release support).

- [x] Install supplied thin hub; retain project identity and exact courtyard menu.
- [x] Add release alias and pre-promotion host freshness checks.
- [x] Make dashboard ages the sole dynamic age gate.
- [x] Run focused tests and preview checks; save without publishing.
- [x] Verify and checkpoint one-tap Next for loading preloads and changed public builds; retain safe verification retry (90 tests and preview build OK; real Sofa handshake unavailable on localhost).
- [ ] Public cutover: blocked until all eleven hosts are public/registered and explicitly authorized.

## Stacked Worlds homepage (draft 7 only)
- [x] Approved scenes, ivory cards, headline/subhead, portrait dropdown / landscape age row, Play all under Ready to play, bounded parallax
- [x] Six-size Chromium QA saved in public/qa/stacked-homepage
- [ ] Physical iPad/iPhone Safari check (needs a device)

## Homepage parallax fix (draft 8 only)
- [x] One scroll-position-only scene driver (no CSS timeline), pre-hydration boot, 32px minimum overscan; traces in public/qa/parallax-fix
- [x] Startup page scroll reset after hydration fixed; menu return restored once (scroll-restore-check.json)
- [x] Sign canopy (same art, same driver) + compact age bar below the sign; Coming soon card text fits (public/qa/canopy-fix)
- [ ] Choosing an age from the compact bar deep in the cards can jump the page (browser scroll anchoring; pre-existing, awaiting go-ahead)
- [ ] Physical iPad/iPhone Safari check (needs a device)
