# Current Task — News AI `v4.8.0` (Vector Icons & Cold Audit Fixes)

- **Tier**: `Tier M` (`web_builder` -> parallel `web_sdet_breaker` || `web_auditor` -> `deploy_github_tree.ps1`)
- **Attempt**: `2 / 2`
- **Status**: `PASSED`

## 1. Scope & Exact Targets
- **Vector SVG Icon System (`js/icons.js` + `window.NewsIcons`)**:
  - Replace all standard emoji / Unicode UI icons in `index.html`, `js/core.js` (`weatherIcon`), `js/ui.js`, `js/app.js`, and `manifest.json` shortcut labels with unified monochrome inline SVGs (`currentColor`, `stroke-width="1.85"`, `stroke-linecap="round"`, `stroke-linejoin="round"`, `aria-hidden="true"`, class `.ui-ic`, zero inline `style=`).
  - Export `NewsIcons.svg(name, cls)` (safe allowlisted lookup; fallback `''`) and CSS classes `.ui-ic`, `.ui-ic-sm`, `.ui-ic-lg`, `.ui-ic-fill`, `.ui-ic-spin`.
  - Keep existing DOM `#id`s intact (`#btn-briefing`, `#btn-refresh`, `#btn-settings`, `#search-clear`, `#weather-pill`, `#seg-control`, `#tabs-grid`, `#btn-search-all`, `#btn-digest-toggle`, `#btn-offline-pack-download`, `#btn-offline-pack-clear`, `#theme-chips`, `#reader-perspectives`, `#reader-timeline`, `#btn-weather-geo`, etc.).
- **Cold Audit Fixes (MAJOR)**:
  1. `styles.css`: fix desktop/tablet `.seg-control` overflow (`grid-template-columns: repeat(3, minmax(0, 1fr))`, `.sort-row { flex-shrink: 0 }`, widen `.seg-control` min-width); fix `#btn-brand` tap target `>= 36x36px` at `<=380px`.
  2. `js/app.js`: fix `#bookmarks` startup -> `Главное`/`Свежее` empty feed (`applyHashRoute` triggers `loadFeed('ALL', false)` or `setSortMode()` loads when `state.items.length === 0`); fix `searchAllCategories()` stuck spinner on tab switch / clear (`reset globalSearchLoading`, bump `state.loadSeq`); clear stale `state.items` on category switch/failure; fix `downloadOfflinePack()` cancel/restart race (`reqSeq === state.offlinePackSeq` guard in `finally`/reset).
  3. `js/ui.js`: honest `RU Перевод` vs `EN` badge (only show `RU Перевод` when `titleRu` exists and has Cyrillic); consolidate duplicate `#reader-perspectives` / `#reader-timeline` (show perspectives grid for multi-source clusters; show timeline only when chronological distinct events differ or render compactly inside single context block).
  4. `fetch-feeds.js`: deduplicate `prevSourceItems` by `id`/`canonicalizeUrl(link)` during RSS failure; avoid caching partial chunk `fullTextRu` when any chunk fails; read `VERSION` dynamically (major.minor `'4.8'`); decode HTML entities in `<img src>`; run `decodeEntities` cleanly without leaking double-escaped tags; reuse `m.minSize`.
  5. `sw.js`: safe `503` `Response` fallback when offline navigation cache is empty; `CLEAR_OFFLINE_DATA` also purges cached `api.open-meteo.com` entries (privacy).
- **Cold Audit Fixes (MINOR / Perf / Cleanup)**:
  - Pre-compile `watchlist`/`blocklist` regexes on change (`js/ranking.js`); compute `Date.now()` once in `rankAndDiversify()`; add `AbortController` timeouts + `r.ok` guards to client `fetch()` calls (`js/app.js`); `safeStorageSet()` returns boolean so callers don't toast success on quota error; `toggleBm()` updates reader button in-place instead of full re-render; `share()` guards `'#'` & missing API with toast; `state.query.trim()` in filter; `js/shared-core.js` `\b` boundary on `nasa|наса`; `js/core.js` expand `splitSentences` abbreviations & `ё` in `buildStoryTimeline`; `js/ranking.js` fix `банк-эмитент`, `суда` boost, `mediaMul` using `descRu || desc`; remove duplicate `indigo` tone CSS rules and redundant `600px` `.tabs-grid` rule; `data/sample.json` `okSources: 36` & `version: '4.8'`; `update-feeds.yml` warn instead of abort on `<5` in one category (abort only if `<1` or missing category).
- **Version, Docs & Card**:
  - Bump `VERSION`, `package.json`, `package-lock.json`, `index.html`, `sw.js`, `js/storage.js`, `data/sample.json`, `update-feeds.yml` to `4.8.0` / `'4.8'`.
  - Update `README.md`, `ROADMAP.md`, `CHANGELOG.md`, `docs/SPEC.md`, `docs/ADR.md`, `manifest.json` (clean shortcut names without emojis).

## 2. Hard Invariants
- Zero inline `style=` or `on*=`, strict CSP (`script-src 'self'; style-src 'self'; img-src 'self' https: data:`), zero RegExp lookbehind in `js/*.js`, zero external CDNs, zero `speechSynthesis`.
- All assets versioned `?v=4.8.0` and mirrored in `sw.js` `STATIC_ASSETS` (including `js/icons.js`).

## 3. Gates & Verification
- `web_builder`: DONE (Attempt 2 / 2, `AUD-1..5` + `DEF-01` fixed)
- `web_sdet_breaker`: `SDET_GATE: PASSED` (`verify_web.ps1 -Mode Full`, `259/259`, `0` blockers, `0` warnings, `scale135Verified: true`, all 7 PNGs verified)
- `web_auditor`: `AUDIT: LGTM` (0 BLOCKER / 0 MAJOR / 0 MINOR)
