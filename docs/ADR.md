# 🏛 Архитектурная спецификация и ADR: News AI `v4.6.0`

- **Основание**: [`docs/SPEC.md`](./SPEC.md) & [`docs/CURRENT_TASK.md`](./CURRENT_TASK.md) (`AC-1..AC-8`)
- **Автор**: `web_architect` / `web_builder`
- **Статус**: `SPEC_APPROVED`

---

## 1. Architecture Decision Records (ADR)

### ADR-001: Пакетный серверный переводчик EN→RU с ограничением параллелизма (`fetch-feeds.js`)
- **Проблема**: прежний код запускал до ~500 параллельных запросов к `translate.googleapis.com` (`3 × 22 × 9` источников), вызывая HTTP 429 и оставляя ~20 статей без перевода.
- **Решение**: объединять поля статьи (`title`, `desc`, `fullText`) через уникальный разделитель `\n[[[NAI_SEP]]]\n` в **1 запрос на статью** (или 2 при длине > 1400 символов), выполнять с воркер-пулом `concurrency = 4` и паузой `120 ms`, а при неудаче GTX использовать резервный `api.mymemory.translated.net` для заголовка/описания.

### ADR-002: Семантическая кластеризация сюжетов со стоп-словами и реальным `clusterItems`
- **Проблема**: порог `jaccard >= 0.34` без фильтрации русских стоп-слов давал `0` кластеров в 5 из 6 рубрик на проде.
- **Решение**:
  - Убрать частые RU/EN стоп-слова (`после`, `стало`, `более`, `заявил`, `россии`, `after`, `about`, `their` и др.).
  - Объединять статьи разных СМИ в окне `24ч` при `(overlap >= 0.45 && inter >= 2)` ИЛИ `jaccard >= 0.28` ИЛИ `inter >= 3` значимых основ.
  - Сохранять в объекте кластера `clusterItems: [{ src, date, title, link }]` (до 4 источников), чтобы `buildStoryTimeline()` в `app.js` показывал реальную хронику развития события с кликабельными ссылками.

### ADR-003: Клиентское хранилище `localStorage` (Shared Origin `thathouroff-create.github.io`)
- Все новые ключи используют префикс `news_` и жёсткие лимиты с `safeJSON`/`safeStorageSet`:
  - `news_read`: JSON-массив строк ID (LRU, максимум **400** элементов; при загрузке фильтруются только валидные строки `<= 24` симв.).
  - `news_muted`: JSON-массив названий скрытых источников (максимум **40** строк, валидация `typeof === 'string'`).
  - `news_hide_read`: `'1' | '0'`.

### ADR-004: Устранение гонок загрузки (`loadSeq`) и CSP-чистота
- Убрать блокировку `if (state.loading) return;` в `loadFeed()`. Ввести монотонный счётчик `state.loadSeq++`; каждый `fetch` проверяет `if (reqSeq !== state.loadSeq) return;`, гарантируя, что медленный ответ от предыдущей рубрики никогда не перезапишет текущую.
- Убрать все inline `style="..."` из `index.html`, переведя скрытие элементов на CSS-класс `.is-hidden` и оформление последнего пункта настроек на `.setting-last`.
- Все динамические строки в `app.js` (включая `clusterItems` и список источников в Настройках) проходят `escHtml()` и `safeUrl()`.

### ADR-005: Service Worker v4.6.0 и Update Banner
- `APP_VERSION = '4.6.0'`, `CACHE_NAME = 'news-ai-v4.6.0'`, `VERSION = 4.6.0`, ассеты `?v=4.6.0`.
- В `navigate`-обработчике `sw.js` проверяется наличие `?v=4.6.0` в HTML перед записью в `CacheStorage`, чтобы не закэшировать устаревший или битый ответ.
- `app.js` отслеживает `visibilitychange` (раз в 30 мин) для `reg.update()` и при `navigator.onLine === false` мгновенно отдаёт сохранённый кэш `fc_<CAT>` без ожидания сетевых таймаутов.

### ADR-006: Safari < 16.4, Анти-гонка перевода и Watchlist/Global Search (`v4.6.0`)
- Заменены все RegExp lookbehind (`(?<=`, `(?<!`) на универсальный `splitSentences()` в `js/core.js`.
- `autoTranslateItems(items, reqSeq)` сверяет `reqSeq === state.loadSeq` перед каждым батчем и перед обновлением DOM; запись `news_tr` дебаунсится на `400 мс`.
- Клиентское хранилище расширено безопасными ключами `news_watchlist` (макс. 10 тем `<= 40` симв.) и `news_dedup_digest` (`'1' | '0'`), а `FEED_CACHE_SCHEMA` обновлён до `'4.6.0'`.
- `fetch-feeds.js` v4.6 заменил `Интерфакс` на `РИА Новости` (`ALL`/`WORLD`) и `ПРАЙМ` (`ECONOMY`), парсит HTTPS-изображения из `media:content`/`media:thumbnail`/`yandex:enclosure` и дедуплицирует по `src + '|' + titlePrefix`, не отбрасывая дублирующие сюжеты разных СМИ до `clusterAndDiversify()`.
