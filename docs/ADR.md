# 🏛 Архитектурная спецификация и ADR: News AI `v4.8.0`

- **Основание**: [`docs/SPEC.md`](./SPEC.md) & [`docs/CURRENT_TASK.md`](./CURRENT_TASK.md) (`AC-1..AC-8`)
- **Автор**: `web_architect` / `web_builder`
- **Статус**: `SPEC_APPROVED`

---

## 1. Architecture Decision Records (ADR)

### ADR-001: Пакетный серверный переводчик EN→RU и двойной кэш (`fetch-feeds.js`)
- Объединение полей статьи (`title`, `desc`, `fullText`) через числовые разделители `[[[991]]]` и `[[[992]]]` в **1 запрос на статью** с воркер-пулом `concurrency = 4`, паузой `120 ms` и MyMemory fallback.
- В `v4.8.0` кэш предыдущих переводов `buildPrevTransMap()` индексируется по **обоим** ключам (`it.id` и `canonicalizeUrl(it.link)`), проверяет `fullTextRu` при наличии `fullText !== desc`, а fallback для длинного `fullText` режет текст на чанки `<= 420` символов по границам предложений/пробелов и сохраняет `fullTextRu` только при успешном переводе всех чанков.

### ADR-002: Семантическая кластеризация и адаптивные квоты источников (`fetch-feeds.js`)
- Перенос общих констант и функций (`FEEDS`, `STOPWORDS`, `SHORT_KEY_TOKENS`, `makeId` на 53-битном `cyrb53`, `decodeHtmlEntities`, `safeParseDate`, `canonicalizeUrl`, `hasRussianText`, `normalizeEntities`) в UMD-модуль `js/shared-core.js`.
- Защита от склейки коротких заголовков (`minSize <= 3` требует `inter >= 2 && overlap >= 0.65 && jaccard >= 0.32`), стоп-слова против рубрик/дат, сортировка лидеров кластера по репутации и свежести (`w * 1.2 + max(0, 1 - hrs/48)`), обновление `matched.date = Math.max(matched.date, it.date)`.
- Адаптивная квота `applyAdaptiveQuotas()` гарантирует минимум `4` статьи с лучшим `preScore` от каждого присутствующего источника перед добором до `60` и проверкой лимита `<=2` подряд; `compactItem()` сжимает `fullText`/`fullTextRu` до `780` симв. (и EN `fullText` до `650` при наличии `fullTextRu`).

### ADR-003: Клиентское хранилище `localStorage` (`v4.8.0`)
- Все ключи используют префикс `news_` или `fc_` с жёсткими лимитами, валидацией схем и очисткой `fc_*` + сокращением `news_tr` при `QuotaExceededError`:
  - `news_read` (LRU `<= 400`), `news_muted` (`<= 40`), `news_hide_read`, `news_dedup_digest` (по умолчанию `true`).
  - `news_watchlist` (`<= 10 × 40`), `news_blocklist` (`<= 15 × 40`), `news_tab_order` (валидируемая перестановка всех 8 `CATEGORIES`).
  - `news_offline_pack_meta` (`{ ts, count, cats }`), `fc_<CAT>` (`FEED_CACHE_SCHEMA = '4.8.0'`), `news_bm` (сохраняет `vpnHint`, `clusterCount`, `alsoSources`, `clusterItems` и `safeImgUrl`).

### ADR-004: Офлайн-пакет («Читать в дороге») и удаление статей (`js/app.js`, `sw.js`)
- `downloadOfflinePack()` скачивает `data/meta.json` и все 8 `data/<CAT>.json`, сохраняя их в `localStorage` и `CacheStorage`.
- `clearOfflinePack()` очищает все `fc_*` и `news_offline_pack_meta`, удаляет `/data/*.json` из `CacheStorage` и отправляет `CLEAR_OFFLINE_DATA` активному Service Worker (сохраняя `news_bm`, настройки и статический кэш).

### ADR-005: Zero-FOUC Boot, Безопасность, Приватность и Производительность
- `js/theme-boot.js` синхронно применяет `data-theme`, `#meta-theme-color` и `--font-scale` до загрузки `styles.css`, а все остальные скрипты загружаются с `defer`.
- Удалены внешние `<link rel="preconnect">`, добавлен `safeImgUrl()` (только `https:`, кроме `http:` на `localhost`/`127.0.0.1`), геолокация округляется до `0.01°`, `#pwa-install-banner` отложен до скролла/взаимодействий, `#btn-load-more` дописывает карточки инкрементально, а `rankAndDiversify()` использует Schwartzian-обёртку.

### ADR-006: Service Worker `v4.8.0`, Иконки и CI/CD
- `APP_VERSION = '4.8.0'`, `STATIC_ASSETS` в `sw.js` 1:1 синхронизированы с `index.html`, версионированные ассеты (`?v=4.8.0` и `icons/`) отдаются по стратегии **Cache-First**.
- В `icons/icon.svg` исправлен SVG-фильтр `<filter id="glowBlur">`, `icon-maskable-512.png` и `icon-maskable-192.png` оптимизированы без дизеринга (< 26 КБ), в `update-feeds.yml` встроены юнит-тесты `node --test tests/fetch-feeds.test.js` и поэлементная проверка всех 8 категорий v4.8.
