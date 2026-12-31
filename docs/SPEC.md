# 📋 Техническое задание (ТЗ / SPEC — Web/PWA): News AI `v4.6.0`

- **Версия**: `4.6.0` (`VERSION`)
- **Дата утверждения**: `2026-12-31`
- **Уровень сложности (Tier)**: `Tier M` (Крупное функциональное обновление + бэкенд-оптимизация)
- **Каталог проекта**: `D:\Antigravity\git\news-ai`
- **Прод URL**: `https://thathouroff-create.github.io/news-ai/` (`thathouroff-create/news-ai`, ветка `main` → `gh-pages`)

---

## 1. Цель релиза и границы (Scope & Non-Goals)
**Цель**: перевести открытие сводки на клик по заголовку/картинке, добавить навигацию `←/→` и свайп в ридере, глобальный поиск по 8 рубрикам, персональный Watchlist (`×1.35`), умный «Топ-5 за день» и устранить проблемы совместимости Safari < 16.4, гонки перевода, CSP и RSS-источников.

- **Входит в релиз (`v4.6.0`)**:
  1. **Reader 2.0 & UX**: клик по `.card-title`/`.card-img` открывает `#reader-modal` (Ctrl/Cmd и `Источник ↗` открывают ссылку), навигация `#reader-prev`/`#reader-next`/`#reader-counter` + `ArrowLeft`/`ArrowRight` + свайп, отложенный перерендер при закрытии ридера, точечный DOM-апдейт `toggleBm()`.
  2. **Поиск, Watchlist & Hot Score 3.1**: `#btn-search-all` по всем 8 рубрикам с дедупликацией, `news_watchlist` (`<=10×40`), `news_dedup_digest`, непрерывное затухание в `hotScore()`, окно 24ч для «Топ-5», чистый `extractThreeFacts(it, lang)` без заглушек и allowlist брендов в `detectAndCleanClickbait()`.
  3. **Safari, AppSec & PWA**: 0 lookbehind в `js/*.js` (`splitSentences`), `reqSeq`-защита `autoTranslateItems` + debounce `news_tr`, суженный CSP `img-src 'self' https: data:`, `no-referrer`, ленивый фоллбэк валют/погоды после `meta.json`, `STALE_SNAPSHOT_MS = 6 ч`, maskable PNG 192/512 + `apple-touch-icon.png` 180×180, `sw.js` `v4.6.0` с проверкой версии `index.html`.
  4. **Бэкенд `fetch-feeds.js` v4.6**: `РИА Новости` (`ALL`/`WORLD`) и `ПРАЙМ` (`ECONOMY`), HTTPS-парсинг `media:content`/`media:thumbnail`/`yandex:enclosure`, фикс дедупликации кластеров и ISO-дат ЦБ РФ, валидация `'4.6'` в `update-feeds.yml`.
- **Non-Goals (Не входит)**:
  - Web Speech API / TTS (чтение вслух явно исключено).
  - Сторонние CDN или ослабление `script-src 'self'`; `style-src 'self'`.

---

## 2. Матрица вьюпортов, тем и доступности
- **Брейкпоинты**: `1440×900` (Desktop), `768×1024` (Tablet), `375×812` (Mobile M), `320×740` (Mobile S) + масштаб шрифта `135%`.
- **Темы**: Dark (`#09090b`), Light (`#f4f4f5`), Indigo (`#080b18`) с контрастом `>= 4.5:1`.
- **Офлайн и PWA**: корректная работа без сети с понятным баннером и сохранённым снапшотом.

---

## 3. Критерии приёмки (`AC-1..AC-8`)

| ID | Сценарий (Given / When / Then) | Состояние ошибки / границы | Проверка |
| :--- | :--- | :--- | :--- |
| **AC-1** | **Given** пользователь кликает по `.card-title` / `.card-img` или открывает «📖 Сводка» **When** обычным левым кликом открывается `#reader-modal` **Then** статья помечается как прочитанная (`news_read`, LRU до 400 ID, отложенный перерендер при закрытии ридера при `hideRead=true`), а `Ctrl/Cmd`-клик и `Источник ↗` открывают внешнюю ссылку. | При переполнении `>400` старые ID вытесняются; битый JSON в `news_read` сбрасывается без краша. | `news-core.test.html` + Chrome CDP |
| **AC-2** | **Given** пользователь открыл `#reader-modal` из ленты или «Топ-5» **When** нажимает `#reader-prev`/`#reader-next`, `ArrowLeft`/`ArrowRight` или свайпает влево/вправо **Then** открывается соседняя статья со счётчиком `#reader-counter` и прокруткой вверх; при включении «Скрыть прочитанные» прочитанные скрываются в ленте (но не в Закладках). | Кнопки краёв списка блокируются (`disabled`); если все новости скрыты — экран «Показать все». | `news-core.test.html` + Chrome CDP |
| **AC-3** | **Given** пользователь вводит запрос `>= 2` символов и нажимает `#btn-search-all` или добавляет темы в Watchlist (`news_watchlist`, `<=10×40`) **When** запускается глобальный поиск или пересчитывается `Hot Score 3.1` **Then** 8 `data/<CAT>.json` дедуплицируются с бейджами рубрик, а совпадения Watchlist получают `×1.35` и бейдж `★ Ваша тема` (короткие термины `<=3` симв. проверяются по границам слов). | Валидация/санитизация XSS, битый JSON, кап 10 тем; точечный `toggleBm()` без полного перерендера вне «Закладок». | `news-core.test.html` + Chrome CDP |
| **AC-4** | **Given** пропадает сеть (`offline` event / `navigator.onLine === false`) или снапшот старше 6 часов **When** пользователь открывает или обновляет ленту **Then** мгновенно отдаётся кэш `fc_<CAT>` без сетевых таймаутов и отображается `#net-status-banner` с точным временем (`formatShortTime`), а при `online` лента обновляется. | На `320px @ 135%` баннер, `.sort-row` и `.pwa-banner` не обрезаются и не вызывают горизонтальный скролл. | `news-core.test.html` + Chrome CDP |
| **AC-5** | **Given** пользователь быстро переключает рубрики `ALL → TECH → SCIENCE` или запускает глобальный поиск **When** ответы или батчи `autoTranslateItems(items, reqSeq)` приходят не по порядку **Then** `reqSeq !== state.loadSeq` отбрасывает устаревшие ответы, а запись `news_tr` дебаунсится (`400 мс`). | 0 RegExp lookbehind (`(?<=`, `(?<!`) в `js/*.js` для совместимости с Safari `< 16.4`. | `news-core.test.html` + Code Review |
| **AC-6** | **Given** открыта «📖 Сводка» или блок «Топ-5 за день» **When** формируется `extractThreeFacts(it, lang)` и `detectAndCleanClickbait()` **Then** извлекаются только уникальные факты на выбранном языке без заглушек и с защитой брендов (`NASA`, `NVIDIA`, `OPENAI`, `РОСКОСМОС`), а «Топ-5» отбирает окно 24ч (добор 72ч) с опцией `#btn-toggle-dedup-digest`. | Если доступно только 2 уникальных факта — возвращаются 2 без шаблонного наполнителя. | `news-core.test.html` |
| **AC-7** | **Given** `fetch-feeds.js` v4.6 запускается в GitHub Actions (`update-feeds.yml`) **When** собирает 34+ источников (включая `РИА Новости` в `ALL`/`WORLD` и `ПРАЙМ` в `ECONOMY` вместо `Интерфакс`) **Then** извлекает HTTPS-картинки из `media:content`/`media:thumbnail`/`yandex:enclosure`, дедуплицирует по `src|titlePrefix` до кластеризации, нормализует версии ИИ и ISO-даты ЦБ РФ без UTC-сдвига. | Валидация версии `'4.6'` в `update-feeds.yml`; при сбое источника сохраняется кэш прошлого снапшота. | Code Review + Live `update-feeds.yml` |
| **AC-8** | **Given** загружен `sw.js` `v4.6.0` и строгий CSP (`img-src 'self' https: data:`, `no-referrer`) **When** происходит `navigate` или выход новой версии **Then** `sw.js` кэширует сырой клон `index.html` только при наличии `?v=4.6.0`, картинки при офлайне получают `Response.error()`, `visibilitychange` проверяет `reg.update()` (раз в 30 мин), а иконки включают `maskable` PNG 192/512 и `apple-touch-icon` 180×180. | Ноль inline `style=`/`on*=`, прохождение `verify_web.ps1` и 172/172 автотестов. | All Gates + Chrome CDP |

---

## 4. Phase 0.5 Sanity Check (`web_architect`)
- **Статус**: **`SPEC_APPROVED`** (0 новых сторонних CDN, строгий CSP `script-src 'self'; style-src 'self'`, LRU-лимиты в `localStorage` для shared `github.io` origin, совместимость с контрактом `data/meta.json` + `data/<CAT>.json` + `data/latest.json` v4.6).
