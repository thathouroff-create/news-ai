/**
 * NEWS AI v4.6 — Unified Serverless Data Pipeline (fetch-feeds.js)
 * Features:
 *  - Accurate RFC-2822 & ISO-8601 date parser (fixes 100% broken RU dates)
 *  - Multi-URL publisher fallbacks + last-known-good retention
 *  - media:content / media:thumbnail / yandex:enclosure HTTPS-only image extraction
 *  - Per-category weight (w) preservation + URL canonicalization (strips utm_*)
 *  - Full HTML entity decoder + extended fullText extraction for Instant Reader Mode
 *  - Semantic Story Clustering (RU/EN stopwords + Overlap/Jaccard + real clusterItems)
 *  - Batched EN->RU pre-translation (concurrency=4, 120ms pacing + MyMemory fallback)
 *  - Compact JSON serialization (<=60 items/category, slimmed latest.json)
 *  - Bundled 7-day CBR currency history (ISO date prefix, Nominal-normalized) + Open-Meteo default weather
 */

const Parser = require('rss-parser');
const fs = require('fs');
const path = require('path');

const parser = new Parser({
  timeout: 12000,
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Accept': 'application/atom+xml, application/rss+xml, application/xml, text/xml, */*'
  },
  customFields: {
    item: [
      ['description', 'description'],
      ['content:encoded', 'contentEncoded'],
      ['full-text', 'fullTextTag'],
      ['yandex:full-text', 'yandexFullText'],
      ['enclosure', 'enclosure'],
      ['media:content', 'mediaContent'],
      ['media:thumbnail', 'mediaThumbnail'],
      ['yandex:enclosure', 'yandexEnclosure']
    ]
  }
});

const FEEDS = {
  ALL: [
    { id: 'rbc',        name: 'РБК',          urls: ['https://rssexport.rbc.ru/rbcnews/news/30/full.rss', 'https://rssexport.rbc.ru/rbc/topnews.rss'], lang: 'ru', w: 1.45 },
    { id: 'kommersant', name: 'Коммерсантъ',   urls: ['https://www.kommersant.ru/RSS/main.xml', 'https://www.kommersant.ru/RSS/news.xml'],            lang: 'ru', w: 1.35 },
    { id: 'tass',       name: 'ТАСС',          urls: ['https://tass.ru/rss/v2.xml'],                                                                  lang: 'ru', w: 1.32 },
    { id: 'ria',        name: 'РИА Новости',   urls: ['https://ria.ru/export/rss2/archive/index.xml'],                                                lang: 'ru', w: 1.30 },
    { id: 'vedomosti',  name: 'Ведомости',     urls: ['https://www.vedomosti.ru/rss/issue', 'https://www.vedomosti.ru/rss/news'],                     lang: 'ru', w: 1.28 },
    { id: 'habr',       name: 'Habr',          urls: ['https://habr.com/ru/rss/best/daily/?fl=ru', 'https://habr.com/ru/rss/articles/?fl=ru'],        lang: 'ru', w: 1.15 },
    { id: 'bbc_world',  name: 'BBC World',     urls: ['https://feeds.bbci.co.uk/news/world/rss.xml'],                                                 lang: 'en', w: 1.20, vpnHint: true }
  ],
  WORLD: [
    { id: 'bbc_world',  name: 'BBC World',     urls: ['https://feeds.bbci.co.uk/news/world/rss.xml'],                                                 lang: 'en', w: 1.35, vpnHint: true },
    { id: 'tass',       name: 'ТАСС',          urls: ['https://tass.ru/rss/v2.xml'],                                                                  lang: 'ru', w: 1.30 },
    { id: 'ria',        name: 'РИА Новости',   urls: ['https://ria.ru/export/rss2/archive/index.xml'],                                                lang: 'ru', w: 1.28 },
    { id: 'rbc',        name: 'РБК',           urls: ['https://rssexport.rbc.ru/rbcnews/news/30/full.rss', 'https://rssexport.rbc.ru/rbc/topnews.rss'], lang: 'ru', w: 1.22 },
    { id: 'kommersant', name: 'Коммерсантъ',   urls: ['https://www.kommersant.ru/RSS/main.xml', 'https://www.kommersant.ru/RSS/news.xml'],            lang: 'ru', w: 1.18 },
    { id: 'dw',         name: 'DW',            urls: ['https://rss.dw.com/rdf/rss-ru-all'],                                                           lang: 'ru', w: 1.05, vpnHint: true }
  ],
  TECH: [
    { id: 'habr',       name: 'Habr',          urls: ['https://habr.com/ru/rss/best/daily/?fl=ru', 'https://habr.com/ru/rss/articles/?fl=ru'],        lang: 'ru', w: 1.30 },
    { id: '3dnews',     name: '3DNews',        urls: ['https://3dnews.ru/news/rss/'],                                                                 lang: 'ru', w: 1.25 },
    { id: 'theverge',   name: 'The Verge',     urls: ['https://www.theverge.com/rss/index.xml'],                                                      lang: 'en', w: 1.35, vpnHint: false },
    { id: 'arstechnica',name: 'Ars Technica',  urls: ['https://feeds.arstechnica.com/arstechnica/index'],                                             lang: 'en', w: 1.25, vpnHint: false },
    { id: 'techcrunch', name: 'TechCrunch',    urls: ['https://techcrunch.com/feed/'],                                                                lang: 'en', w: 1.20, vpnHint: false }
  ],
  ECONOMY: [
    { id: 'vedomosti',  name: 'Ведомости',     urls: ['https://www.vedomosti.ru/rss/issue', 'https://www.vedomosti.ru/rss/news'],                     lang: 'ru', w: 1.40 },
    { id: 'rbc',        name: 'РБК',           urls: ['https://rssexport.rbc.ru/rbcnews/news/30/full.rss', 'https://rssexport.rbc.ru/rbc/topnews.rss'], lang: 'ru', w: 1.35 },
    { id: 'kommersant', name: 'Коммерсантъ',   urls: ['https://www.kommersant.ru/RSS/main.xml', 'https://www.kommersant.ru/RSS/news.xml'],            lang: 'ru', w: 1.25 },
    { id: 'prime',      name: 'ПРАЙМ',         urls: ['https://1prime.ru/export/rss2/index.xml'],                                                     lang: 'ru', w: 1.25 },
    { id: 'bbc_biz',    name: 'BBC Business',  urls: ['https://feeds.bbci.co.uk/news/business/rss.xml'],                                              lang: 'en', w: 1.10, vpnHint: true }
  ],
  SCIENCE: [
    { id: 'nplus1',     name: 'N+1',           urls: ['https://nplus1.ru/rss', 'https://nplus1.ru/rss/feed/main'],                                    lang: 'ru', w: 1.40 },
    { id: 'naked_sci',  name: 'Naked Science', urls: ['https://naked-science.ru/feed'],                                                               lang: 'ru', w: 1.20 },
    { id: 'physorg',    name: 'Phys.org',      urls: ['https://phys.org/rss-feed/'],                                                                  lang: 'en', w: 1.35, vpnHint: false },
    { id: 'quanta',     name: 'Quanta Magazine', urls: ['https://www.quantamagazine.org/feed/'],                                                      lang: 'en', w: 1.30, vpnHint: false },
    { id: 'sciencedaily', name: 'ScienceDaily',urls: ['https://www.sciencedaily.com/rss/top/science.xml'],                                           lang: 'en', w: 1.25, vpnHint: false }
  ],
  GAMES: [
    { id: 'stopgame',   name: 'StopGame',      urls: ['https://rss.stopgame.ru/rss_news.xml'],                                                        lang: 'ru', w: 1.35 },
    { id: '3dnews_g',   name: '3DNews Игры',   urls: ['https://3dnews.ru/games/rss/'],                                                                lang: 'ru', w: 1.20 },
    { id: 'pcgamer',    name: 'PC Gamer',      urls: ['https://www.pcgamer.com/rss/'],                                                                lang: 'en', w: 1.35, vpnHint: false },
    { id: 'eurogamer',  name: 'Eurogamer',     urls: ['https://www.eurogamer.net/feed/news'],                                                         lang: 'en', w: 1.25, vpnHint: false },
    { id: 'rps',        name: 'Rock Paper Shotgun', urls: ['https://www.rockpapershotgun.com/feed'],                                                  lang: 'en', w: 1.20, vpnHint: false }
  ],
  AI: [
    { id: 'habr_ai',     name: 'Habr ИИ',           urls: ['https://habr.com/ru/rss/hubs/artificial_intelligence/articles/?fl=ru'], lang: 'ru', w: 1.40 },
    { id: 'openai_news', name: 'OpenAI News',       urls: ['https://openai.com/news/rss.xml'],                                      lang: 'en', w: 1.45, vpnHint: true },
    { id: 'google_ai',   name: 'Google AI Blog',    urls: ['https://blog.google/technology/ai/rss/'],                               lang: 'en', w: 1.35, vpnHint: false },
    { id: 'huggingface', name: 'Hugging Face Blog', urls: ['https://huggingface.co/blog/feed.xml'],                                 lang: 'en', w: 1.30, vpnHint: false },
    { id: 'mit_ai',      name: 'MIT Tech Review AI',urls: ['https://www.technologyreview.com/topic/artificial-intelligence/feed'],  lang: 'en', w: 1.32, vpnHint: false },
    { id: 'tc_ai',       name: 'TechCrunch AI',     urls: ['https://techcrunch.com/category/artificial-intelligence/feed/'],        lang: 'en', w: 1.22, vpnHint: false }
  ],
  SPACE: [
    { id: 'nasa',       name: 'NASA',                      urls: ['https://www.nasa.gov/news-release/feed/', 'https://www.nasa.gov/feed/'], lang: 'en', w: 1.45, vpnHint: false },
    { id: 'spacecom',   name: 'Space.com',                 urls: ['https://www.space.com/feeds/all'],                                       lang: 'en', w: 1.35, vpnHint: false },
    { id: 'esa',        name: 'ESA',                       urls: ['https://www.esa.int/rssfeed/TopNews'],                                   lang: 'en', w: 1.30, vpnHint: false },
    { id: 'ns_space',   name: 'NS Космос',                 urls: ['https://naked-science.ru/article/cosmonautics/feed'],                    lang: 'ru', w: 1.32 },
    { id: 'ns_astro',   name: 'NS Астрономия',             urls: ['https://naked-science.ru/article/astronomy/feed'],                       lang: 'ru', w: 1.28 },
    { id: 'habr_space', name: 'Habr Космос',               urls: ['https://habr.com/ru/rss/hubs/astronomy/articles/?fl=ru'],                lang: 'ru', w: 1.22 }
  ]
};

const NAMED_ENTITIES = {
  nbsp: ' ', quot: '"', amp: '&', lt: '<', gt: '>', apos: "'",
  laquo: '«', raquo: '»', mdash: '—', ndash: '–', hellip: '…',
  bull: '•', copy: '©', reg: '®', trade: '™', rub: '₽', euro: '€'
};

const STOPWORDS = new Set([
  // Russian journalistic filler words & stems
  'после', 'стало', 'более', 'менее', 'заявил', 'заяви', 'расска', 'сообщи', 'назвал', 'назва',
  'оценил', 'россии', 'россий', 'страны', 'году', 'года', 'может', 'могут', 'будет', 'будут',
  'этого', 'этом', 'через', 'также', 'только', 'новый', 'новая', 'новые', 'новых', 'время',
  'против', 'между', 'перед', 'около', 'почти', 'почему', 'когда', 'чтобы', 'которы', 'котора',
  'которо', 'должен', 'могла', 'сможет', 'объяви', 'отмети', 'показа', 'оказал', 'начали', 'начала',
  'выясни', 'узнали', 'призва', 'решили', 'создал', 'получи', 'сделал', 'произо', 'словам', 'мнению',
  // English filler words & stems
  'about', 'after', 'again', 'agains', 'becaus', 'before', 'being', 'betwee', 'could', 'first',
  'from', 'have', 'into', 'more', 'most', 'news', 'over', 'report', 'said', 'says', 'should',
  'some', 'than', 'that', 'their', 'them', 'then', 'there', 'these', 'they', 'this', 'under',
  'what', 'when', 'where', 'which', 'while', 'will', 'with', 'would', 'your', 'just', 'make'
]);

const SHORT_KEY_TOKENS = new Set([
  'сша', 'цб', 'рф', 'ии', 'оон', 'ввп', 'аэс', 'мкс', 'мид', 'фсб', 'фнс', 'сми', 'нк', 'ес',
  'gta', 'amd', 'arm', 'ios', 'api', 'gdp', 'fed', 'oil', 'ai', 'gpu', 'cpu', 'xbox', 'ps5',
  'gpt', 'llm', 'nasa', 'esa'
]);

const MAX_ITEMS_PER_CATEGORY = 60;
const TRANSLATE_CONCURRENCY = 4;
const TRANSLATE_DELAY_MS = 120;

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function hasCyrillic(str) {
  return Boolean(str && /[а-яё]/i.test(String(str)));
}

function decodeEntities(str) {
  if (!str) return '';
  return String(str)
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return code > 0 && code <= 0x10FFFF ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return code > 0 && code <= 0x10FFFF ? String.fromCodePoint(code) : '';
    })
    .replace(/&([a-z0-9]+);/gi, (m, name) => {
      const key = name.toLowerCase();
      return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, key) ? NAMED_ENTITIES[key] : m;
    });
}

function cleanText(html, maxLen) {
  if (!html) return '';
  const stripped = String(html)
    .replace(/<(style|script|iframe|noscript)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<\/(p|div|br|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  const decoded = decodeEntities(stripped)
    .replace(/[ \t\r]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim();
  if (!maxLen || decoded.length <= maxLen) return decoded;
  const cut = decoded.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > maxLen * 0.75 ? cut.slice(0, lastSpace) : cut).trim() + '…';
}

function canonicalizeUrl(raw) {
  if (!raw) return '#';
  try {
    const u = new URL(String(raw).trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '#';
    const stripParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'yclid', 'fbclid', 'from'];
    stripParams.forEach(p => u.searchParams.delete(p));
    return u.toString();
  } catch {
    return '#';
  }
}

function makeId(link) {
  let h = 0;
  for (let i = 0; i < link.length; i++) h = ((h << 5) - h + link.charCodeAt(i)) | 0;
  return 'n' + Math.abs(h).toString(36);
}

// Universal RFC-2822 & ISO-8601 date parser (NEVER corrupts "Sat, 07 Nov..." with .replace(' ', 'T')!)
function safeParseDate(pubDate, isoDate) {
  const now = Date.now();
  if (isoDate) {
    const isoTs = Date.parse(isoDate);
    if (!Number.isNaN(isoTs)) return Math.min(isoTs, now);
  }
  if (!pubDate) return now - 1800000;
  const s = String(pubDate).trim();
  const normalized = /^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}/.test(s) ? s.replace(/\s+/, 'T') : s;
  const ts = Date.parse(normalized);
  if (Number.isNaN(ts)) return now - 1800000;
  return Math.min(ts, now);
}

function toSafeHttpsImage(rawUrl) {
  if (!rawUrl) return null;
  try {
    const clean = canonicalizeUrl(rawUrl);
    if (clean === '#') return null;
    const u = new URL(clean);
    return u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

function pickMediaUrl(field) {
  if (!field) return null;
  if (Array.isArray(field)) {
    for (const entry of field) {
      const candidate = pickMediaUrl(entry);
      if (candidate) return candidate;
    }
    return null;
  }
  if (typeof field === 'string') return field;
  if (typeof field === 'object') {
    if (field.$ && field.$.url) return field.$.url;
    if (field.url) return field.url;
  }
  return null;
}

function extractImageUrl(it) {
  const candidates = [
    pickMediaUrl(it.enclosure),
    pickMediaUrl(it.mediaContent),
    pickMediaUrl(it.mediaThumbnail),
    pickMediaUrl(it.yandexEnclosure)
  ];
  for (const cand of candidates) {
    const safe = toSafeHttpsImage(cand);
    if (safe) return safe;
  }
  const rawHtml = (it.contentEncoded || '') + (it.description || '') + (it.content || '');
  const m = rawHtml.match(/<img[^>]+src=["'](https:\/\/[^"'>\s]+)/i);
  if (m) {
    const safeImg = toSafeHttpsImage(m[1]);
    if (safeImg) return safeImg;
  }
  return null;
}

async function fetchSourceWithFallback(sourceDef) {
  for (const url of sourceDef.urls) {
    try {
      const feed = await parser.parseURL(url);
      if (!feed || !Array.isArray(feed.items) || feed.items.length === 0) continue;
      const items = [];
      for (const it of feed.items) {
        const rawTitle = decodeEntities(it.title || '').replace(/\s+/g, ' ').trim();
        if (!rawTitle) continue;
        const link = canonicalizeUrl(it.link || it.guid);
        if (link === '#') continue;

        const img = extractImageUrl(it);

        const rawBody = it.yandexFullText || it.fullTextTag || it.contentEncoded || it.description || it.content || '';
        const desc = cleanText(it.description || rawBody, 210);
        const fullText = cleanText(rawBody, 950);

        items.push({
          id: makeId(link),
          title: rawTitle,
          link,
          desc,
          fullText: fullText.length > desc.length ? fullText : desc,
          img,
          date: safeParseDate(it.pubDate, it.isoDate),
          src: sourceDef.name,
          lang: sourceDef.lang,
          vpnHint: Boolean(sourceDef.vpnHint),
          titleRu: null,
          descRu: null,
          fullTextRu: null
        });
      }
      if (items.length > 0) {
        items.sort((a, b) => b.date - a.date);
        console.log(`[OK] ${sourceDef.name} (${url}): ${items.length} items`);
        return items.slice(0, 20);
      }
    } catch (err) {
      console.warn(`[WARN] ${sourceDef.name} failed on ${url}: ${err.message}`);
    }
  }
  return [];
}

async function translateGtx(text) {
  if (!text || !text.trim()) return null;
  try {
    const url = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=ru&dt=t&q=' + encodeURIComponent(text.slice(0, 1450));
    const res = await fetch(url, {
      signal: AbortSignal.timeout(7000),
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
    });
    if (!res.ok) return null;
    const d = await res.json();
    if (d && Array.isArray(d[0])) {
      const translated = d[0].map(part => (part && part[0]) ? part[0] : '').join('').trim();
      if (hasCyrillic(translated)) return translated;
    }
  } catch {}
  return null;
}

async function translateMyMemory(text) {
  if (!text || !text.trim()) return null;
  try {
    const url = 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(text.slice(0, 460)) + '&langpair=en|ru';
    const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
    if (!res.ok) return null;
    const d = await res.json();
    const translated = d && d.responseData && d.responseData.translatedText ? String(d.responseData.translatedText).trim() : '';
    if (hasCyrillic(translated) && !/MYMEMORY WARNING/i.test(translated)) return translated;
  } catch {}
  return null;
}

async function translateItemBatched(it) {
  const title = (it.title || '').trim();
  const desc = (it.desc || '').trim();
  const hasDesc = Boolean(desc);
  const hasFull = Boolean(it.fullText && it.fullText.trim() && it.fullText.trim() !== desc);
  const full = hasFull ? it.fullText.trim().slice(0, 820) : '';

  // Single packed GTX request per article using numeric sentinel delimiters mapped explicitly by role
  let packed = title;
  if (hasDesc) packed += '\n[[[991]]]\n' + desc;
  if (hasFull) packed += '\n[[[992]]]\n' + full;

  const hasSentinelResidue = (s) => Boolean(s && /\[\[\[?\s*99[12]\s*\]\]\]?/.test(s));
  let tRu = null, dRu = null, fRu = null;

  if (packed.length <= 1400) {
    const res = await translateGtx(packed);
    if (res) {
      if (!hasDesc && !hasFull) {
        if (hasCyrillic(res) && !hasSentinelResidue(res)) tRu = res.trim();
      } else if (hasDesc && !hasFull) {
        const seg = res.split(/\s*\[\[\[?\s*991\s*\]\]\]?\s*/);
        if (seg.length === 2 && !hasSentinelResidue(seg[0]) && !hasSentinelResidue(seg[1])) {
          if (hasCyrillic(seg[0])) tRu = seg[0].trim();
          if (hasCyrillic(seg[1])) dRu = seg[1].trim();
        }
      } else if (!hasDesc && hasFull) {
        const seg = res.split(/\s*\[\[\[?\s*992\s*\]\]\]?\s*/);
        if (seg.length === 2 && !hasSentinelResidue(seg[0]) && !hasSentinelResidue(seg[1])) {
          if (hasCyrillic(seg[0])) tRu = seg[0].trim();
          if (hasCyrillic(seg[1])) fRu = seg[1].trim();
        }
      } else {
        // Both desc and full present: require BOTH delimiters intact so fullText NEVER leaks into descRu
        const seg1 = res.split(/\s*\[\[\[?\s*991\s*\]\]\]?\s*/);
        if (seg1.length === 2) {
          if (hasCyrillic(seg1[0]) && !hasSentinelResidue(seg1[0])) tRu = seg1[0].trim();
          const seg2 = seg1[1].split(/\s*\[\[\[?\s*992\s*\]\]\]?\s*/);
          if (seg2.length === 2 && !hasSentinelResidue(seg2[0]) && !hasSentinelResidue(seg2[1])) {
            if (hasCyrillic(seg2[0])) dRu = seg2[0].trim();
            if (hasCyrillic(seg2[1])) fRu = seg2[1].trim();
          }
        }
      }

      if (tRu && (!hasDesc || dRu) && (!hasFull || fRu)) {
        it.titleRu = tRu;
        it.descRu = dRu;
        it.fullTextRu = fRu || dRu || null;
        return true;
      }
    }
  }

  // Fallback path: translate only missing fields independently (GTX -> MyMemory)
  if (!hasCyrillic(tRu)) {
    tRu = await translateGtx(title);
    if (!hasCyrillic(tRu)) tRu = await translateMyMemory(title);
  }
  if (hasDesc && !hasCyrillic(dRu)) {
    await sleep(80);
    dRu = await translateGtx(desc);
    if (!hasCyrillic(dRu)) dRu = await translateMyMemory(desc);
  }
  if (hasFull && !hasCyrillic(fRu)) {
    await sleep(80);
    fRu = await translateGtx(full);
  }
  if (hasCyrillic(tRu)) it.titleRu = tRu;
  if (hasCyrillic(dRu)) it.descRu = dRu;
  it.fullTextRu = hasCyrillic(fRu) ? fRu : (it.descRu || null);
  return Boolean(it.titleRu);
}

async function runWithPool(tasks, concurrency, delayMs) {
  let cursor = 0;
  let okCount = 0;
  async function worker() {
    while (cursor < tasks.length) {
      const idx = cursor++;
      const ok = await tasks[idx]();
      if (ok) okCount++;
      if (delayMs > 0 && cursor < tasks.length) await sleep(delayMs);
    }
  }
  const workers = [];
  const count = Math.min(concurrency, tasks.length);
  for (let i = 0; i < count; i++) workers.push(worker());
  await Promise.all(workers);
  return okCount;
}

function normalizeEntities(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/банк\s+россии|центробанк[аеу]?|цб\s+рф/g, ' цб ')
    .replace(/вашингтон[аеу]?|соединенн\w+\s+штат\w*/g, ' сша ')
    .replace(/искусственн\w+\s+интеллект\w*|artificial\s+intelligence/g, ' ии ')
    .replace(/\b(gpt|claude|gemini|llama|qwen|deepseek|grok)[\s-]+(r?\d+(?:\.\d+)?)\b/gi, (_, m, v) => ' ' + m.toLowerCase() + v.replace(/\./g, '') + ' ')
    .replace(/nasa|наса/g, ' nasa ');
}

function tokenizeTitle(title) {
  const words = normalizeEntities(title)
    .replace(/[^a-zа-я0-9\s]/gi, ' ')
    .split(/\s+/);
  const out = new Set();
  for (const raw of words) {
    if (!raw) continue;
    if (SHORT_KEY_TOKENS.has(raw)) {
      out.add(raw);
      continue;
    }
    if (raw.length < 4) continue;
    const stem = raw.slice(0, 6);
    if (STOPWORDS.has(raw) || STOPWORDS.has(stem)) continue;
    out.add(stem);
  }
  return Array.from(out);
}

function similarityMetrics(tokensA, tokensB) {
  if (!tokensA.length || !tokensB.length) return { inter: 0, jaccard: 0, overlap: 0 };
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let inter = 0;
  for (const t of setA) if (setB.has(t)) inter++;
  const union = setA.size + setB.size - inter;
  const minSize = Math.min(setA.size, setB.size);
  return {
    inter,
    jaccard: union > 0 ? inter / union : 0,
    overlap: minSize > 0 ? inter / minSize : 0
  };
}

function clusterAndDiversify(items) {
  const clusters = [];
  for (const it of items) {
    const tokens = tokenizeTitle(it.titleRu || it.title);
    let matched = null;
    for (const c of clusters) {
      if (c.src !== it.src && Math.abs(c.date - it.date) < 24 * 3600 * 1000) {
        const m = similarityMetrics(c._tokens, tokens);
        if ((m.overlap >= 0.45 && m.inter >= 2) || m.jaccard >= 0.28 || m.inter >= 3) {
          matched = c;
          break;
        }
      }
    }
    if (matched) {
      if (!matched.alsoSources.includes(it.src)) matched.alsoSources.push(it.src);
      matched.clusterCount = 1 + matched.alsoSources.length;

      if (!matched.clusterItems.length) {
        matched.clusterItems.push({
          src: matched.src,
          date: matched.date,
          title: matched.titleRu || matched.title,
          link: matched.link
        });
      }
      if (!matched.clusterItems.some(ci => ci.link === it.link || ci.src === it.src)) {
        matched.clusterItems.push({
          src: it.src,
          date: it.date,
          title: it.titleRu || it.title,
          link: it.link
        });
      }

      if (!matched.img && it.img) matched.img = it.img;
      if ((it.fullText || '').length > (matched.fullText || '').length) matched.fullText = it.fullText;
      if ((it.fullTextRu || '').length > (matched.fullTextRu || '').length) matched.fullTextRu = it.fullTextRu;
    } else {
      clusters.push({
        ...it,
        clusterCount: 1,
        alsoSources: [],
        clusterItems: [],
        _tokens: tokens
      });
    }
  }

  clusters.forEach(c => {
    delete c._tokens;
    if (c.clusterItems && c.clusterItems.length > 0) {
      c.clusterItems.sort((a, b) => a.date - b.date);
      c.clusterItems = c.clusterItems.slice(0, 4);
    }
  });
  clusters.sort((a, b) => b.date - a.date);

  // Enforce diversity: max 2 consecutive articles from same publisher
  const diversified = [];
  const pool = clusters.slice();
  while (pool.length > 0) {
    const n = diversified.length;
    const prev1 = n >= 1 ? diversified[n - 1].src : null;
    const prev2 = n >= 2 ? diversified[n - 2].src : null;
    let idx = 0;
    if (prev1 && prev1 === prev2) {
      const altIdx = pool.findIndex(x => x.src !== prev1);
      if (altIdx >= 0) idx = altIdx;
    }
    diversified.push(pool.splice(idx, 1)[0]);
  }
  return diversified.slice(0, MAX_ITEMS_PER_CATEGORY).map(compactItem);
}

function compactItem(it) {
  const out = {
    id: it.id,
    title: it.title,
    link: it.link,
    desc: it.desc || '',
    date: it.date,
    src: it.src,
    lang: it.lang,
    w: it.w
  };
  if (it.fullText && it.fullText !== it.desc) out.fullText = it.fullText;
  if (it.img) out.img = it.img;
  if (it.vpnHint) out.vpnHint = true;
  if (it.titleRu) out.titleRu = it.titleRu;
  if (it.descRu) out.descRu = it.descRu;
  if (it.fullTextRu && it.fullTextRu !== it.descRu) out.fullTextRu = it.fullTextRu;
  if (it.clusterCount && it.clusterCount > 1) out.clusterCount = it.clusterCount;
  if (it.alsoSources && it.alsoSources.length > 0) out.alsoSources = it.alsoSources;
  if (it.clusterItems && it.clusterItems.length > 0) out.clusterItems = it.clusterItems;
  return out;
}

async function fetchCbrRatesHistory() {
  const dates = [], usd = [], eur = [], cny = [];
  let current = null;
  let url = 'https://www.cbr-xml-daily.ru/daily_json.js';
  for (let i = 0; i < 7; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) break;
      const d = await res.json();
      if (i === 0 && d.Valute) {
        current = {
          USD: { value: +(d.Valute.USD.Value / (d.Valute.USD.Nominal || 1)).toFixed(2), prev: +(d.Valute.USD.Previous / (d.Valute.USD.Nominal || 1)).toFixed(2) },
          EUR: { value: +(d.Valute.EUR.Value / (d.Valute.EUR.Nominal || 1)).toFixed(2), prev: +(d.Valute.EUR.Previous / (d.Valute.EUR.Nominal || 1)).toFixed(2) },
          CNY: { value: +(d.Valute.CNY.Value / (d.Valute.CNY.Nominal || 1)).toFixed(2), prev: +(d.Valute.CNY.Previous / (d.Valute.CNY.Nominal || 1)).toFixed(2) }
        };
      }
      const dateStr = String(d.Date || '').slice(0, 10);
      const label = /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
        ? `${dateStr.slice(8, 10)}.${dateStr.slice(5, 7)}`
        : `${String(new Date(d.Date).getDate()).padStart(2, '0')}.${String(new Date(d.Date).getMonth() + 1).padStart(2, '0')}`;
      dates.unshift(label);
      usd.unshift(+(d.Valute.USD.Value / (d.Valute.USD.Nominal || 1)).toFixed(2));
      eur.unshift(+(d.Valute.EUR.Value / (d.Valute.EUR.Nominal || 1)).toFixed(2));
      cny.unshift(+(d.Valute.CNY.Value / (d.Valute.CNY.Nominal || 1)).toFixed(2));
      if (!d.PreviousURL) break;
      const candidate = d.PreviousURL.startsWith('//') ? ('https:' + d.PreviousURL) : String(d.PreviousURL);
      try {
        const parsedPrev = new URL(candidate);
        if (parsedPrev.protocol !== 'https:' || parsedPrev.hostname !== 'www.cbr-xml-daily.ru') break;
        url = parsedPrev.toString();
      } catch {
        break;
      }
    } catch {
      break;
    }
  }
  return current ? { updatedAt: new Date().toISOString(), current, history7d: { dates, usd, eur, cny } } : null;
}

async function fetchDefaultWeather() {
  try {
    const u = 'https://api.open-meteo.com/v1/forecast?latitude=55.7558&longitude=37.6173&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m';
    const res = await fetch(u, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const d = await res.json();
    if (d && d.current) {
      return {
        city: 'Москва',
        temp: Math.round(d.current.temperature_2m),
        feelsLike: Math.round(d.current.apparent_temperature),
        wind: Math.round(d.current.wind_speed_10m),
        code: d.current.weather_code
      };
    }
  } catch {}
  return null;
}

async function main() {
  const dataDir = path.join(__dirname, 'data');
  const outFile = path.join(dataDir, 'latest.json');

  // Load previous snapshot for translation caching & last-known-good feed resilience
  let prevSnapshot = null;
  const prevTransMap = new Map();
  const prevSourceItems = new Map();
  if (fs.existsSync(outFile)) {
    try {
      prevSnapshot = JSON.parse(fs.readFileSync(outFile, 'utf8'));
      if (prevSnapshot && prevSnapshot.data) {
        for (const cat of Object.keys(prevSnapshot.data)) {
          for (const it of prevSnapshot.data[cat] || []) {
            if (hasCyrillic(it.titleRu)) {
              prevTransMap.set(it.id, {
                titleRu: it.titleRu,
                descRu: it.descRu || null,
                fullTextRu: it.fullTextRu || it.descRu || null
              });
            }
            if (!prevSourceItems.has(it.src)) prevSourceItems.set(it.src, []);
            prevSourceItems.get(it.src).push(it);
          }
        }
      }
    } catch {}
  }

  // Collect unique sources by id
  const uniqueSources = new Map();
  for (const cat of Object.keys(FEEDS)) {
    for (const cfg of FEEDS[cat]) {
      if (!uniqueSources.has(cfg.id)) uniqueSources.set(cfg.id, cfg);
    }
  }

  console.log(`Fetching ${uniqueSources.size} unique news publishers...`);
  const rawBySourceId = new Map();
  const failedSources = [];
  const toTranslate = [];

  await Promise.all(
    Array.from(uniqueSources.values()).map(async srcDef => {
      let items = await fetchSourceWithFallback(srcDef);
      if (items.length === 0 && prevSourceItems.has(srcDef.name)) {
        console.warn(`[FALLBACK] Retaining cached items for ${srcDef.name}`);
        items = prevSourceItems.get(srcDef.name).slice(0, 15);
        failedSources.push(srcDef.name);
      } else if (items.length === 0) {
        failedSources.push(srcDef.name);
      }

      for (const it of items) {
        if (it.lang === 'en') {
          const cached = prevTransMap.get(it.id);
          if (cached && hasCyrillic(cached.titleRu) && (!it.desc || hasCyrillic(cached.descRu))) {
            it.titleRu = cached.titleRu;
            it.descRu = cached.descRu;
            it.fullTextRu = cached.fullTextRu || cached.descRu;
          } else {
            toTranslate.push(it);
          }
        }
      }
      rawBySourceId.set(srcDef.id, items);
    })
  );

  // Rate-limited pooled EN->RU batch translation (prevents 429 storms)
  if (toTranslate.length > 0) {
    console.log(`Translating ${toTranslate.length} new EN articles (concurrency=${TRANSLATE_CONCURRENCY})...`);
    const translatedCount = await runWithPool(
      toTranslate.map(it => () => translateItemBatched(it)),
      TRANSLATE_CONCURRENCY,
      TRANSLATE_DELAY_MS
    );
    console.log(`Translated ${translatedCount}/${toTranslate.length} EN articles.`);
  }

  // Build categories preserving each category's specific source weight (cfg.w)
  const output = {};
  let totalClusters = 0;
  for (const cat of Object.keys(FEEDS)) {
    let catItems = [];
    for (const cfg of FEEDS[cat]) {
      const srcItems = (rawBySourceId.get(cfg.id) || []).map(it => ({ ...it, w: cfg.w }));
      catItems = catItems.concat(srcItems);
    }
    const seenLinks = new Set();
    const seenSrcTitle = new Set();
    const deduped = [];
    for (const it of catItems) {
      const k = it.src + '|' + (it.titleRu || it.title).toLowerCase().slice(0, 36);
      if (!seenSrcTitle.has(k) && !seenLinks.has(it.link)) {
        seenSrcTitle.add(k);
        seenLinks.add(it.link);
        deduped.push(it);
      }
    }
    output[cat] = clusterAndDiversify(deduped);
    const catClusters = output[cat].filter(x => x.clusterCount && x.clusterCount > 1).length;
    totalClusters += catClusters;
    console.log(`[CAT ${cat}] items=${output[cat].length} | clusters=${catClusters}`);
  }

  const [rates, weather] = await Promise.all([
    fetchCbrRatesHistory(),
    fetchDefaultWeather()
  ]);

  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

  const snapTs = Date.now();
  const health = {
    okSources: uniqueSources.size - failedSources.length,
    failedSources
  };
  const finalRates = rates || (prevSnapshot && prevSnapshot.rates) || null;
  const finalWeather = weather || (prevSnapshot && prevSnapshot.weather) || null;

  // Write tiny meta.json + per-category <CAT>.json files (5-6x faster initial load on mobile)
  const metaPayload = {
    version: '4.6',
    ts: snapTs,
    categories: Object.keys(output),
    counts: Object.fromEntries(Object.keys(output).map(k => [k, output[k].length])),
    health,
    rates: finalRates,
    weather: finalWeather
  };
  fs.writeFileSync(path.join(dataDir, 'meta.json'), JSON.stringify(metaPayload));
  for (const cat of Object.keys(output)) {
    fs.writeFileSync(
      path.join(dataDir, `${cat}.json`),
      JSON.stringify({ version: '4.6', cat, ts: snapTs, items: output[cat] })
    );
  }

  // Keep combined latest.json (slimmed without clusterItems) for backward compatibility & CI translation cache reuse
  const slimOutput = {};
  for (const cat of Object.keys(output)) {
    slimOutput[cat] = output[cat].map((it) => {
      if (!it.clusterItems) return it;
      const copy = { ...it };
      delete copy.clusterItems;
      return copy;
    });
  }
  const payload = {
    version: '4.6',
    ts: snapTs,
    health,
    rates: finalRates,
    weather: finalWeather,
    data: slimOutput
  };

  const jsonStr = JSON.stringify(payload);
  fs.writeFileSync(outFile, jsonStr);
  console.log(`Successfully wrote v4.6 split snapshots + latest.json (${Math.round(jsonStr.length / 1024)} KB, ${totalClusters} clusters) to ${dataDir}`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('[FATAL] fetch-feeds failed:', err);
    process.exit(1);
  });
