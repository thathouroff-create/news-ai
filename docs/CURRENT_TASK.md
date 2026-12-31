# 📋 Контракт текущей задачи (`CURRENT_TASK.md`): News AI v4.6.0

- **Каталог**: `D:\Antigravity\git\news-ai`
- **Репозиторий / Ветка**: `thathouroff-create/news-ai` @ `main`
- **Live URL**: `https://thathouroff-create.github.io/news-ai/`
- **Уровень (`Tier`)**: `Tier M (Feature/Bugfix)`
- **Профиль**: `PWA`
- **Попытка (`Attempt`)**: `2 / 2` *(при 3-м провале — СТОП и эскалация пользователю)*

## 1. Дословная цель пользователя
> "Давай реализуем все улучшения, кроме чтения вслух. Используй web teamwork" + "нажатие на заголовок должно открывать сводку, а не перебрасывать на источник"

## 2. Затрагиваемые файлы и Контракт API/DOM
- **Файлы**: `.gitignore`, `LICENSE`, `VERSION`, `package.json`, `index.html`, `styles.css`, `manifest.json`, `sw.js`, `js/{core,storage,ranking,ui,app}.js`, `icons/*`, `fetch-feeds.js`, `.github/workflows/update-feeds.yml`, `README.md`, `CHANGELOG.md`, `ROADMAP.md`, `docs/{SPEC,ADR}.md`, `tests/news-core.test.html`
- **Публичные сигнатуры / `#id` / `localStorage`**:
  - `#reader-prev`, `#reader-next`, `#reader-counter`, `#btn-search-all`, `#btn-toggle-dedup-digest`
  - `#watchlist-input`, `#btn-watchlist-add`, `#watchlist-chips` (`news_watchlist` <=10x40, `news_dedup_digest`, `FEED_CACHE_SCHEMA === '4.6.0'`)
  - `extractThreeFacts(it, lang)`, `detectAndCleanClickbait(title, desc)`, `loadWatchlist()`, `addWatchlistTerm(t)`, `removeWatchlistTerm(t)`, `matchesWatchlist(it)`, `searchAllCategories()`, `navigateReader(delta)`

## 3. Критерии приёмки (`Delta-AC`) и Non-Goals
| ID | Сценарий (Given / When / Then) | Краевой / Офлайн / Ошибка | Проверка |
| :--- | :--- | :--- | :--- |
| **AC-1** | Клик по `.card-title` / `.card-img` открывает `#reader-modal` | `Ctrl/Cmd` клик и `Источник ↗` открывают ссылку | `tests/` + CDP |
| **AC-2** | Навигация `←/→` (`navigateReader`) и свайп внутри сводки | Края списка отключают кнопку, скролл вверх | `tests/` |
| **AC-3** | Совместимость Safari & анти-гонка: 0 `(?<=` в `js/*.js`; `autoTranslateItems` с `reqSeq` + debounce `news_tr` | Быстрая смена вкладок обрывает старые батчи | `tests/` + grep |
| **AC-4** | `extractThreeFacts` без дублей/заглушек + EN; `detectAndCleanClickbait` не трогает `NASA`/`NVIDIA`/`OPENAI`/`РОСКОСМОС` | 2 факта если 3-го нет; `>40%` капса | `tests/` |
| **AC-5** | Топ-5 (окно 24ч, имя рубрики, опция дедупликации) + плавный `Hot Score 3.1` | Набор до 5 из 72ч при нехватке | `tests/` |
| **AC-6** | Глобальный поиск `#btn-search-all` (8 JSON, дедуп) + Watchlist (`×1.35`, `★ Ваша тема`) | Санитизация XSS, битый JSON, кап 10 тем | `tests/` |
| **AC-7** | PWA/Безопасность: CSP `img-src https:`, `no-referrer`, `sw.js` `v4.6.0` (версия `index.html`, `visibilitychange`), maskable PNG 192/512 + `apple-touch-icon` 180 | Мгновенный офлайн кэш при `onLine===false`, `toggleBm` без перерендера ленты | `verify_web.ps1` |
| **AC-8** | `fetch-feeds.js` v4.6: `РИА Новости`/`ПРАЙМ` вместо Интерфакс, `media:content`/`thumbnail` HTTPS, фикс кластеризации и UTC ЦБ РФ | Валидация `'4.6'` в `update-feeds.yml` | `update-feeds` |
- **Non-Goals**: НЕ добавлять Web Speech API / TTS, внешние CDN, ломать `320px–1440px` и 3 темы.

## 4. Статусы шлюзов (заполняется оркестратором)
| Шлюз | Вердикт | Заметки / Блокеры |
| :--- | :--- | :--- |
| `verify_web.ps1` (`.qa_artifacts/verify_report.json`) | `PASSED` | `172/172` тестов, `0` блокеров/варнов, 135% + 3 темы OK |
| `web_sdet_breaker` (`tests/` + PNG осмотр) | `PASSED` | `SDET_GATE: PASSED` (DEF-1 & DEF-2 закрыты и проверены в PNG) |
| `web_auditor` (Read-Only Код + AppSec + UX) | `LGTM` | `AUDIT: LGTM` (`AUD-001..AUD-007` проверены и закрыты) |
| `deploy_github_tree.ps1` (Live SHA-256) | `PENDING` | — |
