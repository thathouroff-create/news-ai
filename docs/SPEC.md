# 📋 Техническое задание (ТЗ / SPEC — Web/PWA): News AI `v4.8.0`

- **Версия**: `4.8.0` (`VERSION`)
- **Дата утверждения**: `2027-01-02`
- **Уровень сложности (Tier)**: `Tier M` (Крупное функциональное обновление + унификация ядра + офлайн-пакет)
- **Каталог проекта**: `D:\Antigravity\git\news-ai`
- **Прод URL**: `https://thathouroff-create.github.io/news-ai/` (`thathouroff-create/news-ai`, ветка `main` → `gh-pages`)

---

## 1. Цель релиза и границы (Scope & Non-Goals)
**Цель**: добавить полноценный офлайн-пакет «Читать в дороге» с возможностью скачивания и полного удаления скачанных статей, «Дайджест за 60 секунд», сравнение освещения в СМИ, минус-слова и настройку порядка рубрик, а также унифицировать общее ядро `js/shared-core.js`, улучшить точность алгоритмов кластеризации/выжимки/поиска и повысить производительность PWA.

- **Входит в релиз (`v4.8.0`)**:
  1. **Офлайн-пакет с очисткой**: `#btn-offline-pack-download`, `#btn-offline-pack-clear`, `#offline-pack-status` (`downloadOfflinePack()`, `clearOfflinePack()`, `getOfflinePackStats()`, `news_offline_pack_meta`, `sw.js` `CLEAR_OFFLINE_DATA`).
  2. **Брифинг, Сравнение СМИ, Минус-слова и Порядок рубрик**: `#btn-briefing`, `#briefing-modal` (`openBriefingModal()`, `navigateBriefing()`), `#reader-perspectives`, `#blocklist-input`/`#blocklist-chips` (`news_blocklist`, `matchesBlocklist()`), `#tab-order-list`/`#btn-reset-tab-order` (`news_tab_order`, `applyTabOrder()`, `moveTabOrder()`, `resetTabOrder()`), `loadDedupDigest() = true` по умолчанию.
  3. **Единое ядро, Безопасность и Алгоритмы**: `js/shared-core.js` (UMD, `cyrb53` 53-bit `makeId`, `STOPWORDS`), `js/theme-boot.js`, `safeImgUrl()`, 0 `preconnect`, округление `geo` до 2 знаков, `history7d` валидация, `splitSentences()` с защитой сокращений без lookbehind, `extractThreeFacts()` без дубля заголовка и с кириллическими цифрами, `buildWordStartRegex()`, Schwartzian `rankAndDiversify()`, инкрементальный `#btn-load-more`, скролл `${cat}:${sort}` + `cancelAnimationFrame`, сохранение `clusterItems`/`vpnHint` в закладках, localhost `data/sample.json`.
  4. **Пайплайн `fetch-feeds.js` v4.8, PWA и UX**: живые URL `Коммерсантъ`/`Ведомости`, удаление `Интерфакс`, квота `>=4` на источник, кэш переводов по `id` и `canonicalizeUrl(link)`, чанки `<=420` симв., анти-магнит кластеров, динамический `FEED_VERSION`, `sw.js` Cache-First для версионированной статики, `manifest.json` `start_url: "./"`, сжатые `icon-maskable-*.png`, фикс `icon.svg`, `.src-tone-*` для всех СМИ, CI-проверка `node --test tests/fetch-feeds.test.js` и всех 8 рубрик.
- **Non-Goals (Не входит)**:
  - Web Speech API / TTS (чтение вслух явно исключено).
  - Сторонние CDN или ослабление `script-src 'self'`; `style-src 'self'`.

---

## 2. Матрица вьюпортов, тем и доступности
- **Брейкпоинты**: `1440×900` (Desktop), `768×1024` (Tablet), `375×812` (Mobile M), `320×740` (Mobile S) + масштаб шрифта `135%`.
- **Темы**: Dark (`#09090b`), Light (`#f4f4f5`), Indigo (`#080b18`) с контрастом `>= 4.5:1`.
- **Офлайн и PWA**: работа без сети через кэшированный пакет и чистое удаление офлайн-данных без потери закладок и настроек.

---

## 3. Критерии приёмки (`AC-1..AC-8`)

| ID | Сценарий (Given / When / Then) | Состояние ошибки / границы | Проверка |
| :--- | :--- | :--- | :--- |
| **AC-1** | `downloadOfflinePack()` качает `meta.json` и 8 рубрик; `clearOfflinePack()` удаляет все `fc_*`, `news_offline_pack_meta` и `/data/*.json` в `CacheStorage` (+ `CLEAR_OFFLINE_DATA`). | Сохраняет закладки `news_bm`, настройки и статический кэш; корректно работает при офлайне. | `news-core.test.html` + Chrome CDP |
| **AC-2** | `fetch-feeds.js` v4.8 (`shared-core.js`): квота `>=4`/ист., живые URL Коммерсантъ/Ведомости, кэш `fullTextRu` по `id`/`link`, анти-магнит кластеров. | `node --test tests/fetch-feeds.test.js`; `matched.date = Math.max(date)`. | `fetch-feeds.test.js` |
| **AC-3** | Безопасность/приватность: 0 `preconnect`, `geo` округлён до 2 знаков, `safeImgUrl()` (только `https:` кроме localhost), `history7d` валидация. | Битый кэш `fc_*` и `rates` не ломают рендер; CI проверяет 8 рубрик. | `news-core.test.html` + `update-feeds.yml` |
| **AC-4** | Архитектура/состояние: `tabScrolls` `${cat}:${sort}`, `#all`/`#bookmarks` роутинг, PTR игнорит модалки, закладки хранят `clusterItems`/`vpnHint`. | Свайп ридера игнорит мультитач/выделение; кликбейт после доперевода. | `news-core.test.html` |
| **AC-5** | Алгоритмы: `extractThreeFacts` без дубля заголовка + кириллические цифры + сокращения; `matchesWatchlist`/`Blocklist` по началу слова. | `rankAndDiversify` предрасчёт score; инкрементальный «Показать ещё». | `news-core.test.html` |
| **AC-6** | PWA/скорость: `sw.js` `v4.8.0` Cache-First для версионированной статики, `js/theme-boot.js` в `<head>`, сжатые maskable PNG, фикс `icon.svg`. | `manifest.json` `start_url: "./"`, `type` в ярлыках; 0 FOUC. | `verify_web.ps1` |
| **AC-7** | Фичи: `#briefing-modal` (8 рубрик), `#reader-perspectives`, минус-слова `news_blocklist`, порядок рубрик `news_tab_order`. | `dedupDigest=true` по умолч.; отложенный `#pwa-install-banner`. | `news-core.test.html` + Chrome CDP |
| **AC-8** | UX/A11y/Гигиена: тач-зоны `>=36px`, фокус без обрезки, `.src-tone-*` без `Интерфакс`, `data/sample.json`, актуальные `README`/`ROADMAP`/`ADR`. | 0 inline `style=`/`on*=`, 0 lookbehind, 0 overflow `320px @ 135%`. | `verify_web.ps1` |
