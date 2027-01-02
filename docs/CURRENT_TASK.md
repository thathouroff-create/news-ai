# Current Task — News AI `v4.8.1` (Header Animation, Weather PWA Link & Auto-Refresh)

- **Tier**: `Tier M` (`web_builder` -> parallel `web_sdet_breaker` || `web_auditor` -> `deploy_github_tree.ps1`)
- **Attempt**: `1 / 2`
- **Status**: `PASSED`

## 1. Scope & Exact Targets
1. **Silky Header Collapse Animation (`styles.css`, `js/ui.js`)**:
   - In `styles.css`: remove simultaneous `padding` transition on `.header-controls-inner` (fixes double-reflow jitter); add `min-height: 0` on `.header-controls-inner` for WebKit/Safari `grid-template-rows: 0fr`; tune GPU-friendly collapse curve (`grid-template-rows .34s cubic-bezier(.2,.8,.2,1)`, faster fade-out `opacity .16s` on collapse, smooth `opacity .22s .05s` on expand, `transform: translate3d(0,-10px,0) scale(.985)`); add subtle `.app-header.is-compact` elevation shadow; add `@media (prefers-reduced-motion: reduce)` safeguard; set `visibility: hidden` cleanly when collapsed so hidden controls are not tab-focused while compact.
   - In `js/ui.js` `initAutoCompactHeader()`: tune thresholds (`y > 120`, `DOWN_THRESHOLD = 42`, `UP_THRESHOLD = 52`, `COOLDOWN_MS = 380`) for responsive swipe-down without wobble.
2. **Weather PWA Link (`index.html`, `styles.css`)**:
   - In `#weather-modal` `.modal-foot`, add `<a href="https://thathouroff-create.github.io/Weather/" target="_blank" rel="noopener noreferrer" class="btn-primary" id="btn-weather-full">` with inline monochrome `external-link` SVG icon (`Подробный прогноз`).
   - Make `.modal-foot` wrap cleanly with balanced gap on narrow `320px` screens so both `#btn-weather-geo` and `#btn-weather-full` fit cleanly without clipping.
3. **Periodic Weather Auto-Refresh (`js/app.js`, `js/ui.js`)**:
   - Add `state.weatherUpdatedAt = 0`, `state.weatherCoords = { lat: 55.76, lon: 37.62, city: 'Москва' }`, `state.weatherTimer = null`, `WEATHER_REFRESH_MS = 15 * 60 * 1000`.
   - Persist chosen rounded coords in `loadWeather(true)` so periodic refreshes stay on the user's selected location (never silently resetting to Moscow).
   - Add `initWeatherAutoRefresh()` (single-instance `setInterval` every 15 min when `!document.hidden` + `visibilitychange` + `online` trigger when stale `>= 15 min`); preserve `#weather-modal` live update & show subtle updated time (`Обновлено в HH:MM`) inside `renderWeatherModal()`.
   - When opening `#weather-modal`, trigger `loadWeather(false)` silently if stale (`>= 15 min`).
4. **Version Sync (`4.8.1`)**:
   - Bump `VERSION`, `package.json`, `package-lock.json`, `index.html` `?v=4.8.1`, `sw.js` `APP_VERSION = '4.8.1'`, `js/storage.js` `FEED_CACHE_SCHEMA` (keep `'4.8.0'` or bump to `'4.8.1'` cleanly — keep `'4.8.0'` so existing cached feeds aren't needlessly dropped, or bump; let's keep `FEED_CACHE_SCHEMA` at `'4.8.0'` since schema didn't change!), `CHANGELOG.md`, `README.md`.

## 2. Hard Invariants
- Zero inline `style=` or `on*=`, strict CSP (`script-src 'self'; style-src 'self'; img-src 'self' https: data:`), zero RegExp lookbehind, zero external CDNs, zero `speechSynthesis`.
- `index.html` `?v=4.8.1` matches `sw.js` `STATIC_ASSETS` 1:1.

## 3. Gates & Verification
- `web_builder`: DONE
- `web_sdet_breaker`: `SDET_GATE: PASSED` (`verify_web.ps1 -Mode Full`, `268/268`, `0` blockers, `0` warnings, `scale135Verified: true`)
- `web_auditor`: `AUDIT: LGTM` (0 BLOCKER / 0 MAJOR / 0 MINOR; 1 non-blocking CSS note)
