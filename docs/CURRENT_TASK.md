# 📋 Контракт текущей задачи (`CURRENT_TASK.md`): News AI v4.7.0

- **Каталог**: `D:\Antigravity\git\news-ai`
- **Репозиторий / Ветка**: `thathouroff-create/news-ai` @ `main`
- **Live URL**: `https://thathouroff-create.github.io/news-ai/`
- **Уровень (`Tier`)**: `Tier M (Feature/Bugfix)`
- **Профиль**: `PWA`
- **Попытка (`Attempt`)**: `2 / 2` *(при 3-м провале — СТОП и эскалация пользователю)*

## 1. Дословная цель пользователя
> "Давай применяй все улучшения, но так же нужно иметь возможность и удалить все статьи которые скачивали в офлайн. Используй web_teamwork"

## 2. Затрагиваемые файлы и Контракт API/DOM
- **Файлы**: `.gitignore`, `VERSION`, `package.json`, `package-lock.json`, `index.html`, `styles.css`, `manifest.json`, `sw.js`, `js/{theme-boot,shared-core,core,storage,ranking,ui,app}.js`, `icons/*`, `data/sample.json`, `fetch-feeds.js`, `.github/workflows/update-feeds.yml`, `README.md`, `ROADMAP.md`, `CHANGELOG.md`, `docs/{SPEC,ADR}.md`, `tests/{news-core.test.html,fetch-feeds.test.js}`
- **Публичные сигнатуры / `#id` / `localStorage`**:
  - Offline Pack: `#btn-offline-pack-download`, `#btn-offline-pack-clear`, `#offline-pack-status` (`downloadOfflinePack()`, `clearOfflinePack()`, `getOfflinePackStats()`; `news_offline_pack_meta` + `fc_<CAT>`, `sw.js` `CLEAR_OFFLINE_DATA`)
  - Briefing & Perspectives: `#btn-briefing`, `#briefing-modal`, `#briefing-body`, `#briefing-prev`, `#briefing-next`, `#briefing-progress`, `#briefing-counter` (`openBriefingModal()`, `navigateBriefing(delta)`), `#reader-perspectives`
  - Anti-Watchlist & Tab Order: `#blocklist-input`, `#btn-blocklist-add`, `#blocklist-chips` (`news_blocklist` <=15x40, `addBlocklistTerm()`, `removeBlocklistTerm()`, `matchesBlocklist()`); `#tab-order-list`, `#btn-reset-tab-order` (`news_tab_order`, `applyTabOrder()`, `moveTabOrder()`, `resetTabOrder()`)
  - Shared Core & Boot: `js/shared-core.js` (`window.NewsShared` / `module.exports`), `js/theme-boot.js`, `safeImgUrl()`, `FEED_CACHE_SCHEMA === '4.7.0'`

## 3. Критерии приёмки (`Delta-AC`) и Non-Goals
| ID | Сценарий (Given / When / Then) | Краевой / Офлайн / Ошибка | Проверка |
| :--- | :--- | :--- | :--- |
| **AC-1** | `downloadOfflinePack()` качает 8 рубрик; `clearOfflinePack()` удаляет все `fc_*`, `news_offline_pack_meta` и `/data/*.json` в `CacheStorage` | Сохраняет закладки `news_bm`, настройки и статику; работает при офлайне | `tests/` + CDP |
| **AC-2** | `fetch-feeds.js` v4.7 (`shared-core.js`): квота >=4/ист., живые URL Коммерсантъ/Ведомости, кэш `fullTextRu` по `id`/`link`, анти-магнит кластеров | `node --test tests/fetch-feeds.test.js`; `matched.date = max(date)` | `fetch-feeds.test.js` |
| **AC-3** | Безопасность/приватность: 0 `preconnect`, `geo` округлён до 2 знаков, `safeImgUrl()` (только `https:` кроме localhost), `history7d` валидация | Битый кэш `fc_*` и `rates` не ломают рендер; CI проверяет 8 рубрик | `tests/` + `update-feeds.yml` |
| **AC-4** | Архитектура/состояние: `tabScrolls` `${cat}:${sort}`, `#all`/`#bookmarks` роутинг, PTR игнорит модалки, закладки хранят `clusterItems`/`vpnHint` | Свайп ридера игнорит мультитач/выделение; кликбейт после доперевода | `tests/` |
| **AC-5** | Алгоритмы: `extractThreeFacts` без дубля заголовка + кирилличные цифры + сокращения; `matchesWatchlist`/`Blocklist` по началу слова | `rankAndDiversify` предрасчёт score; инкрементальный «Показать ещё» | `tests/` |
| **AC-6** | PWA/скорость: `sw.js` `v4.7.0` Cache-First для версионированной статики, `js/theme-boot.js` в `<head>`, сжатые maskable PNG, фикс `icon.svg` | `manifest.json` `start_url: "./"`, `types` в ярлыках; 0 FOUC | `verify_web.ps1` |
| **AC-7** | Фичи: `#briefing-modal` (8 рубрик), `#reader-perspectives`, минус-слова `news_blocklist`, порядок рубрик `news_tab_order` | `dedupDigest=true` по умолч.; отложенный `#pwa-install-banner` | `tests/` + CDP |
| **AC-8** | UX/A11y/Гигиена: тач-зоны >=36px, фокус без обрезки, `.src-tone-*` без `Интерфакс`, `data/sample.json`, актуальные `README`/`ROADMAP`/`ADR` | 0 inline `style=`/`on*=`, 0 lookbehind, 0 overflow `320px @ 135%` | `verify_web.ps1` |
- **Non-Goals**: НЕ добавлять Web Speech API / TTS или внешние CDN.

## 4. Статусы шлюзов (заполняется оркестратором)
| Шлюз | Вердикт | Заметки / Блокеры |
| :--- | :--- | :--- |
| `verify_web.ps1` (`.qa_artifacts/verify_report.json`) | `PASSED` | `233/233` тестов, `0` блокеров, 135% + 3 темы OK |
| `web_sdet_breaker` (`tests/` + PNG осмотр) | `PASSED` | `SDET_GATE: PASSED` (7/7 PNG + `fetch-feeds.test.js`) |
| `web_auditor` (Read-Only Код + AppSec + UX) | `LGTM` | `AUDIT: LGTM` (`AUD-01..04` и `DEF-01..03` закрыты) |
| `deploy_github_tree.ps1` (Live SHA-256) | `PASSED` | `main` (`-PruneRemoteFiles`) + Live Pages SHA-256 |
