# 🛰️ News AI — Интеллектуальный агрегатор новостей нового поколения

<p align="center">
  <img src="icons/icon.svg" alt="News AI Logo" width="96" height="96">
</p>

<p align="center">
  <strong>Молниеносный, адаптивный и объективный PWA-агрегатор новостей для ПК, планшетов и смартфонов.</strong><br>
  8 тематических рубрик без горизонтальной прокрутки, рейтинг Hot Score 3.1, «Дайджест за 60 секунд», сравнение точек зрения СМИ, офлайн-пакет в одно нажатие, выжимка «3 главных факта», анти-кликбейт и автоперевод мировых СМИ.
</p>

<p align="center">
  <a href="https://thathouroff-create.github.io/news-ai/"><img src="https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-blue?style=for-the-badge&logo=github" alt="Live Demo"></a>
  <img src="https://img.shields.io/badge/Version-4.8.2-emerald?style=for-the-badge" alt="Version 4.8.2">
  <img src="https://img.shields.io/badge/PWA-Offline%20Ready-success?style=for-the-badge&logo=pwa" alt="PWA Ready">
  <img src="https://img.shields.io/badge/Security-Strict%20CSP%20%2B%20Zero%20XSS-purple?style=for-the-badge" alt="Security">
</p>

---

## 🌐 Живой сервис

🔗 **Рабочая веб-версия доступна по адресу:**  
👉 **[https://thathouroff-create.github.io/news-ai/](https://thathouroff-create.github.io/news-ai/)**

---

## ⚡ Ключевые возможности

### 1. 🧠 Редакционный интеллект (AI-Кураторство)
* **⚡ Дайджест за 60 секунд (`#briefing-modal`):** по кнопке `#btn-briefing` в шапке открывается пошаговый брифинг из 8 главных новостей по всем рубрикам (в пользовательском порядке `news_tab_order`) с прогресс-баром, курсами ЦБ РФ и погодой.
* **⚖️ Сравнение освещения в СМИ (`#reader-perspectives`):** для мультиисточниковых сюжетов в ридере показывается сетка «Как об этом пишут разные СМИ» с заголовками и ссылками каждого издания рядом.
* **🏆 «Топ-5 за день» (сворачиваемый дайджест):** в каждой рубрике в режиме «Главное» выделяются 5 лучших новостей в окне 24 часов (с добором до 72ч), по одной на уникальное издание. Опция «Не дублировать Топ-5 в ленте» включена по умолчанию (`news_dedup_digest`).
* **⚡ «3 главных факта» (TL;DR Bullet Points):** в окне быстрого чтения («📖 Сводка») извлекаются 3 уникальных факта без дублирования заголовка, с поддержкой русских сокращений (`г.`, `им.`, `млн.`, `млрд.`, `т.д.`, инициалов) и кириллических числовых паттернов.
* **🛡️ Анти-кликбейт фильтр (De-Clickbait AI):** распознаёт манипулятивные шаблоны и смягчает заголовки (включая допереведённые) с защитой брендов (`NASA`, `NVIDIA`, `OPENAI`, `РОСКОСМОС`, `СБЕРБАНК` и др.).
* **⏱️ Хроника развития сюжета (Story Timeline):** для кластеров формируется шкала этапов с реальными заголовками, временем и ссылками по активному пулу (лента, глобальный поиск или закладки).

### 2. 🔥 Умное ранжирование (`Hot Score 3.1`), Watchlist и Минус-слова
* **Единое ядро (`js/shared-core.js`):** общая UMD-библиотека (браузер + Node.js) с детерминированным 53-битным хэшем `cyrb53` (`makeId`), `safeParseDate`, `canonicalizeUrl`, `decodeHtmlEntities` (с поддержкой astral Unicode через `String.fromCodePoint`) и словарём стоп-слов.
* **Мои темы (`news_watchlist`, до 10×40) и Минус-слова (`news_blocklist`, до 15×40):** точный поиск по началу слова для терминов `>=4` символов и строгим границам слов для `<=3` символов; совпадения Watchlist получают приоритет `×1.35` и бейдж `★ Ваша тема`, а минус-слова скрывают нежелательные темы из ленты.
* **Контекстные веса, Schwartzian-оптимизация и плавное затухание:** предрасчёт `hotScore()` один раз на карточку, адаптивные квоты источников на сервере (`>=4` статьи на каждый присутствующий источник до лимита 60) и максимум **2 новости подряд** от одного СМИ.
* **Режимы отображения:** **Главное** (`hot`), **Свежее** (`latest`), **Закладки** (`bookmarks`) с сохранением `clusterItems` и `vpnHint`.

### 3. 📖 Мгновенное чтение, Офлайн-пакет и Продуктивность
* **Офлайн-пакет («Читать в дороге»):** кнопка «📥 Скачать все рубрики» в Настройках загружает `meta.json` и все 8 `data/<CAT>.json` в `localStorage` и `CacheStorage`, а кнопка «🗑 Удалить офлайн-статьи» (`clearOfflinePack()` + `CLEAR_OFFLINE_DATA`) полностью очищает кэш статей (`fc_*`, `news_offline_pack_meta` и `/data/*.json`), не затрагивая закладки, настройки и статический каркас PWA.
* **Настройка порядка рубрик («Моя сводка»):** изменение порядка 8 вкладок и слайдов дайджеста (`news_tab_order`) в Настройках.
* **Instant Reader («📖 Сводка»):** клик по заголовку/картинке открывает сводку внутри приложения с навигацией `← / →`, безопасным свайпом (игнорирует мультитач и выделение текста) и инкрементальным догружением «Показать ещё» без пересборки уже отрендеренных карточек.
* **Глобальный поиск по всем 8 рубрикам:** объединение и дедупликация всех `data/<CAT>.json` с бейджами рубрик.
* **Автоперевод мировых СМИ (EN → RU):** серверный пред-перевод через `[[[991]]]`/`[[[992]]]` с чанкованием `<=420` символов в fallback и двойным ключом кэша (`id` + `canonicalizeUrl(link)`).

### 4. 🎨 Адаптивный дизайн и UX
* **Сетка из 8 рубрик без горизонтальной прокрутки:** `4×2` на смартфонах/планшетах (`< 860px`) и `8×1` на десктопе (`>= 860px`), проверено от `320px @ 135%`. На мобильных при фокусе поиска панель вкладок компактно сворачивается.
* **Плавная автокомпактная шапка:** сворачивание через `grid-template-rows: 1fr → 0fr` + `translateY(-8px)` с `overflow-anchor: none`, cooldown `400 мс` и гистерезисом прокрутки.
* **Единая монохромная система векторных SVG-иконок (`js/icons.js`, `window.NewsIcons`):** все UI-эмодзи в шапке, табах, карточках, модалках и ярлыках манифеста заменены на чёткие outline-SVG в стиле Lucide (`currentColor`, `stroke-width="1.85"`, zero inline `style=`).
* **Отложенный баннер установки PWA и скролл-память:** `#pwa-install-banner` появляется только после прокрутки или взаимодействия, а позиция прокрутки сохраняется по ключу `${cat}:${sort}`.

### 5. 📈 Финансы и погода
* **Курсы валют ЦБ РФ:** `USD`, `EUR`, `CNY` с учётом номинала, суточного изменения и валидацией `history7d` + HiDPI Sparkline графиком (Canvas).
* **Погода Open-Meteo:** виджет в шапке, подробная карточка с автообновлением каждые 15 минут (с сохранением выбранной геопозиции, округлением координат до 2 знаков и меткой «Обновлено в HH:MM»), плюс прямая ссылка «Подробный прогноз» на отдельное PWA-приложение Weather.

### 6. 🔒 Безопасность и офлайн (`AppSec & PWA v4.8.0`)
* **Строгий CSP и приватность:** `script-src 'self'`, `style-src 'self'`, `img-src 'self' https: data:`, `<meta name="referrer" content="no-referrer">`, 0 `preconnect` к внешним API, 0 inline `style=` / `on*=`, 0 RegExp lookbehind.
* **Защита от XSS:** 5-символьное экранирование `escHtml()`, `safeUrl()` для ссылок и строгий `safeImgUrl()` (`https:` для внешних картинок).
* **Service Worker `v4.8.0`:** Cache-First для версионированных ассетов (`?v=4.8.0` и `icons/`), network-first для навигации, канонические ключи `./data/*.json`, очистка по команде `CLEAR_OFFLINE_DATA` (включая `api.open-meteo.com`), безопасный `503` офлайн-фоллбэк, оптимизированные иконки (`icon-maskable-512.png` < 30 КБ) и localhost-фоллбэк `data/sample.json`.

---

## 📂 Структура репозитория

```text
news-ai/
├── index.html                   # Семантическая разметка (Bento Desktop + Mobile Shell + #briefing-modal)
├── styles.css                   # Дизайн-система v4.8.0 (WCAG AA+, 3 темы, плавная шапка, bottom-sheet)
├── js/
│   ├── theme-boot.js            # Zero-FOUC инициализация темы и масштаба шрифта в <head>
│   ├── shared-core.js           # Единое UMD-ядро (браузер + Node.js): FEEDS, cyrb53 makeId, STOPWORDS
│   ├── core.js                  # safeUrl, safeImgUrl, splitSentences, extractThreeFacts, де-кликбейт
│   ├── storage.js               # localStorage v4.8.0 (офлайн-пакет, блок-лист, порядок вкладок, закладки)
│   ├── ranking.js               # Hot Score 3.1 (Schwartzian), Watchlist/Blocklist границы слов
│   ├── icons.js                 # Единая система монохромных векторных SVG-иконок (NewsIcons)
│   ├── ui.js                    # Рендер карточек, инкрементальный Load More, ридер, брифинг и график ЦБ
│   └── app.js                   # Состояние, split-JSON/sample загрузчик, офлайн-пакет, брифинг и события
├── sw.js                        # Service Worker v4.8.1 (Cache-First статики, CLEAR_OFFLINE_DATA, SKIP_WAITING)
├── manifest.json                # Манифест PWA (start_url: "./", maskable PNG, ярлыки)
├── VERSION                      # Текущая версия (4.8.1)
├── fetch-feeds.js               # Серверный RSS-сборщик (Node.js + shared-core, квоты >=4, динамический VERSION)
├── data/
│   ├── sample.json              # Локальный fallback-снапшот для localhost-разработки (по 2 статьи в 8 рубриках)
│   ├── meta.json                # Метаданные снапшота, курсы ЦБ РФ (7 дней) и погода (gh-pages)
│   ├── <CAT>.json               # 8 разделённых файлов рубрик (до 60 статей в каждом, gh-pages)
│   └── latest.json              # Совместимый объединённый снапшот (gh-pages)
├── tests/
│   ├── news-core.test.html      # Браузерные автотесты (headless Chrome)
│   └── fetch-feeds.test.js      # Юнит-тесты бэкенд-пайплайна (node --test)
├── icons/                       # Иконки PWA (SVG, 192/512, оптимизированные maskable PNG, apple-touch 180)
├── docs/                        # ADR.md, SPEC.md, CURRENT_TASK.md
├── CHANGELOG.md                 # История релизов
├── ROADMAP.md                   # Дорожная карта
├── LICENSE                      # Лицензия MIT
└── .github/workflows/
    ├── deploy.yml               # Изолированный деплой .dist/ на GitHub Pages
    └── update-feeds.yml         # Тестирование (node --test) + обновление лент + строгая валидация v4.8
```

---

## 🛠 Рубрики и источники

| Рубрика | Источники новостей |
|---|---|
| **⚡ Сводка** | Сквозной поток главных новостей (РБК, Коммерсантъ, ТАСС, РИА Новости, Ведомости, Habr, BBC World) |
| **🌍 Мир** | BBC World, ТАСС, РИА Новости, РБК, Коммерсантъ, DW |
| **💻 Техно** | Habr, 3DNews, The Verge, Ars Technica, TechCrunch |
| **🤖 ИИ** | Habr ИИ, OpenAI News, Google AI Blog, Hugging Face Blog, MIT Tech Review AI, TechCrunch AI |
| **📈 Бизнес** | Ведомости, РБК, Коммерсантъ, ПРАЙМ, BBC Business |
| **🧪 Наука** | N+1, Naked Science, Phys.org, Quanta Magazine, ScienceDaily |
| **🚀 Космос** | NASA, Space.com, ESA, NS Космос, NS Астрономия, Habr Космос |
| **🎮 Игры** | StopGame, 3DNews Игры, PC Gamer, Eurogamer, Rock Paper Shotgun |

---

## 🚀 Локальный запуск

Проект не требует сборки (zero-build) и запускается любым статическим сервером (на `localhost` / `127.0.0.1` при отсутствии живых снимков автоматически подхватывается `data/sample.json`):

```bash
# Python
python -m http.server 8080

# или Node.js
npx serve .

# Обновить серверные JSON-снапшоты вручную
node fetch-feeds.js

# Запустить юнит-тесты бэкенда
node --test tests/fetch-feeds.test.js
```

> **Совет для стабильного расписания:** помимо встроенного `cron` в GitHub Actions, обновление лент можно запускать точным внешним кроном через `repository_dispatch` с типом события `fetch-news`.

---

## 🧪 Тестирование и верификация

* **Единый шлюз качества (`verify_web.ps1` v3.0):** гигиена, SAST (XSS/CSP/storage), 1:1 паритет ассетов `index.html <-> disk <-> sw.js`, браузерные тесты `tests/news-core.test.html` в headless Chrome и живая проверка вёрстки (`1440px`, `768px`, `375px`, `320px`, `320px @ 135%`, 3 темы).
* **Бэкенд-тесты (`tests/fetch-feeds.test.js`):** проверка `node --test` в CI перед генерацией снапшотов (`update-feeds.yml`).

---

## 📜 Лицензия

Распространяется под лицензией [MIT](LICENSE).
