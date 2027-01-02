# 🗺️ News AI — Product Roadmap (`ROADMAP.md`)

- **Актуальная версия**: `v4.8.3` (`VERSION`)

## ✅ Выполнено в релизе v4.8.3 (Январь 2027)
- [x] Компактный числовой бейдж счётчика новостей рядом с логотипом `N` на мобильных экранах (`<=520px`, `data-num`) и идеальное выравнивание кнопок `#btn-weather-geo` / `#btn-weather-full` в окне погоды (CSS Grid, одинаковые размеры, иконки и центрированный текст).

## ✅ Выполнено в релизе v4.8.2 (Январь 2027)
- [x] **Новая фирменная иконка Glass-Ribbon `N`:** обновлены векторные `icons/icon.svg` и `icons/icon-maskable.svg`, растрированы PNG (`192`, `512`, `maskable-192/512`, `apple-touch-icon.png`) и встроенный логотип `.brand-logo` в шапке приложения.
- [x] **Доработка UX шапки и погоды:** счётчик найденных новостей `#feed-status` перенесён рядом с логотипом `N` (на узких экранах `<=520px` скрывается ради полноширинного переключателя режимов), ссылка `#btn-weather-full` («Подробный прогноз») приведена к нативному стилю `.btn-secondary`.

## ✅ Выполнено в релизе v4.8.1 (Январь 2027)
- [x] **Плавная GPU-анимация шапки:** убран reflow-transition `padding`, добавлен `min-height: 0` для WebKit, раздельный fade/transform + `visibility: hidden`, тень `.is-compact`, `prefers-reduced-motion`, пороги `initAutoCompactHeader()` (`y > 120`, `DOWN=42`, `UP=52`, `COOLDOWN=380`).
- [x] **Ссылка на Weather PWA и автообновление погоды (15 мин):** кнопка `#btn-weather-full` (`https://thathouroff-create.github.io/Weather/`), адаптивный `.modal-foot`, `initWeatherAutoRefresh()` с сохранением выбранной геопозиции, метка `Обновлено в HH:MM` и обновление `#briefing-widgets-summary`.

## ✅ Выполнено в релизе v4.8.0 (Январь 2027)
- [x] **Монохромная векторная система SVG-иконок (`js/icons.js`):** единый набор Lucide-style иконок (`window.NewsIcons.svg`) вместо эмодзи во всём UI, погоде и `manifest.json`.
- [x] **Исправления Cold Audit (UI / SW / Pipeline / Perf):** `.seg-control` и `#btn-brand >= 36px`, `#bookmarks` → `Главное`/`Свежее`, `searchAllCategories()`/`downloadOfflinePack()` гонки, честный бейдж `RU Перевод`/`EN`, устранение дубля `#reader-perspectives`/`#reader-timeline`, `503` офлайн-фоллбэк и очистка `open-meteo` в `sw.js`, динамический `FEED_VERSION`, `fetchWithTimeout()`, мемоизация regex и `update-feeds.yml` v4.8.

## ✅ Выполнено в релизе v4.7.0 (Декабрь 2026)
- [x] **Офлайн-пакет («Читать в дороге») с полным удалением:** `downloadOfflinePack()` сохраняет 8 рубрик и `meta.json` в `localStorage` + `CacheStorage`, а `clearOfflinePack()` (`sw.js` `CLEAR_OFFLINE_DATA`) удаляет все `fc_*`, `news_offline_pack_meta` и `/data/*.json`, не затрагивая закладки и настройки.
- [x] **Дайджест за 60 секунд и Сравнение СМИ:** модалка `#briefing-modal` (#1 статья из всех 8 рубрик с прогресс-баром, курсами и погодой) и блок `#reader-perspectives` («Как об этом пишут разные СМИ»).
- [x] **Минус-слова и Порядок рубрик:** `news_blocklist` (до 15×40, фильтр по границам слов), `news_tab_order` (настройка порядка вкладок и слайдов дайджеста), `news_dedup_digest` по умолчанию включён.
- [x] **Архитектура, Производительность и AppSec:** единое UMD-ядро `js/shared-core.js` (`cyrb53` 53-bit `makeId`, UMD для браузера и Node.js), `js/theme-boot.js` в `<head>`, `safeImgUrl()`, округление геопозиции до 2 знаков, удаление `preconnect`, инкрементальный «Показать ещё», Schwartzian-предрасчёт в `rankAndDiversify()`, скролл-память `${cat}:${sort}` с `cancelAnimationFrame`, оптимизированные `icon-maskable-*.png` и `data/sample.json` для `localhost`.
- [x] **Пайплайн `fetch-feeds.js` v4.7:** живые RSS-пути `Коммерсантъ`/`Ведомости`, удаление `Интерфакс`, адаптивная квота `>=4` статей на источник, двойной ключ кэша переводов (`id` + `canonicalizeUrl`) + чанки `<=420` симв., анти-магнит кластеров (`minSize <= 3`, `matched.date = max(date)`), CI-тесты `node --test tests/fetch-feeds.test.js` и строгая проверка всех 8 рубрик в `update-feeds.yml`.

## ✅ Выполнено в релизе v4.6.0 (Декабрь 2026)
- [x] **Instant Reader 2.0:** открытие сводки по клику на заголовок/картинку, навигация `←/→` и свайп, отложенный перерендер при скрытии прочитанных, точечное обновление кнопки закладки.
- [x] **Глобальный поиск и Watchlist:** кнопка `#btn-search-all` по всем 8 рубрикам, персональные темы `news_watchlist` (`×1.35`, `★ Ваша тема`), умный Топ-5 (окно 24ч, имя рубрики, опция дедупликации `news_dedup_digest`) и непрерывный `Hot Score 3.1`.
- [x] **Качество текста и Safari/PWA-харденинг:** удаление RegExp lookbehind (`splitSentences`), чистый `extractThreeFacts(it, lang)` без заглушек, allowlist брендов в `detectAndCleanClickbait`, CSP `img-src https:`, `no-referrer`, `sw.js` `v4.6.0`, maskable PNG 192/512 + `apple-touch-icon` 180×180.
- [x] **Бэкенд `fetch-feeds.js` v4.6:** `РИА Новости` и `ПРАЙМ`, HTTPS-картинки из `media:content`/`thumbnail`, исправление дедупликации кластеров и UTC-дат ЦБ РФ.

## ✅ Выполнено в релизе v4.5.x (Декабрь 2026)
- [x] **Новые рубрики и модульность (`v4.5.0`–`v4.5.3`):** добавлены `🤖 ИИ` и `🚀 Космос` в сетке `4×2` / `8×1`, модули `js/{core,storage,ranking,ui,app}.js`, split-JSON `data/<CAT>.json`, автокомпактная шапка (`grid-template-rows` + `overflow-anchor: none`), `FEED_CACHE_SCHEMA`.

## ✅ Выполнено в релизах v4.0 – v4.4 (Ноябрь–Декабрь 2026)
- [x] Адаптивная Bento-сетка, 3 темы (Dark / Light / Indigo), Hot Score 3.0, трекинг прочитанного (`news_read`), скрытие источников (`news_muted`), пакетный серверный переводчик EN→RU, строгий CSP и автотесты.

## 🔭 Планы на v4.8 – v5.0
- [ ] **v4.8 — Сводка недели и гибкие фильтры:** недельный дайджест по закладкам и сохранённым темам, быстрый фильтр по языку (`Все / Только RU / Мировые СМИ`) и настройка интервала автообновления.
- [ ] **v4.9 — Умные уведомления и RSS-импорт:** опциональные локальные уведомления о вспышках по ключевым словам Watchlist (при открытой вкладке/PWA) и пользовательский импорт OPML/RSS-подписок в локальную ленту.
- [ ] **v5.0 — Локальная синхронизация профиля и аналитика чтения:** единый экспорт/импорт всего профиля (закладки, темы, минус-слова, скрытые СМИ, порядок рубрик) в зашифрованный/валидируемый JSON и статистика прочитанного по рубрикам.
