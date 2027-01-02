/**
 * NEWS AI v4.8.0 — Unified Shared Core (Browser UMD + Node.js)
 * Zero DOM side effects, zero RegExp lookbehind (Safari < 16.4 compatible).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.NewsShared = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var CATEGORIES = ['ALL', 'WORLD', 'TECH', 'ECONOMY', 'SCIENCE', 'GAMES', 'AI', 'SPACE'];

  var CAT_LABELS = {
    ALL: 'Сводка',
    WORLD: 'Мир',
    TECH: 'Техно',
    AI: 'ИИ',
    ECONOMY: 'Бизнес',
    SCIENCE: 'Наука',
    SPACE: 'Космос',
    GAMES: 'Игры'
  };

  var FEEDS = {
    ALL: [
      { id: 'rbc',        name: 'РБК',          urls: ['https://rssexport.rbc.ru/rbcnews/news/30/full.rss', 'https://rssexport.rbc.ru/rbc/topnews.rss'], lang: 'ru', w: 1.45 },
      { id: 'kommersant', name: 'Коммерсантъ',   urls: ['https://www.kommersant.ru/RSS/news.xml', 'https://www.kommersant.ru/RSS/main.xml'],            lang: 'ru', w: 1.35 },
      { id: 'tass',       name: 'ТАСС',          urls: ['https://tass.ru/rss/v2.xml'],                                                                  lang: 'ru', w: 1.32 },
      { id: 'ria',        name: 'РИА Новости',   urls: ['https://ria.ru/export/rss2/archive/index.xml'],                                                lang: 'ru', w: 1.30 },
      { id: 'vedomosti',  name: 'Ведомости',     urls: ['https://www.vedomosti.ru/rss/news', 'https://www.vedomosti.ru/rss/issue'],                     lang: 'ru', w: 1.28 },
      { id: 'habr',       name: 'Habr',          urls: ['https://habr.com/ru/rss/best/daily/?fl=ru', 'https://habr.com/ru/rss/articles/?fl=ru'],        lang: 'ru', w: 1.15 },
      { id: 'bbc_world',  name: 'BBC World',     urls: ['https://feeds.bbci.co.uk/news/world/rss.xml'],                                                 lang: 'en', w: 1.20, vpnHint: true }
    ],
    WORLD: [
      { id: 'bbc_world',  name: 'BBC World',     urls: ['https://feeds.bbci.co.uk/news/world/rss.xml'],                                                 lang: 'en', w: 1.35, vpnHint: true },
      { id: 'tass',       name: 'ТАСС',          urls: ['https://tass.ru/rss/v2.xml'],                                                                  lang: 'ru', w: 1.30 },
      { id: 'ria',        name: 'РИА Новости',   urls: ['https://ria.ru/export/rss2/archive/index.xml'],                                                lang: 'ru', w: 1.28 },
      { id: 'rbc',        name: 'РБК',           urls: ['https://rssexport.rbc.ru/rbcnews/news/30/full.rss', 'https://rssexport.rbc.ru/rbc/topnews.rss'], lang: 'ru', w: 1.22 },
      { id: 'kommersant', name: 'Коммерсантъ',   urls: ['https://www.kommersant.ru/RSS/news.xml', 'https://www.kommersant.ru/RSS/main.xml'],            lang: 'ru', w: 1.18 },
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
      { id: 'vedomosti',  name: 'Ведомости',     urls: ['https://www.vedomosti.ru/rss/news', 'https://www.vedomosti.ru/rss/issue'],                     lang: 'ru', w: 1.40 },
      { id: 'rbc',        name: 'РБК',           urls: ['https://rssexport.rbc.ru/rbcnews/news/30/full.rss', 'https://rssexport.rbc.ru/rbc/topnews.rss'], lang: 'ru', w: 1.35 },
      { id: 'kommersant', name: 'Коммерсантъ',   urls: ['https://www.kommersant.ru/RSS/news.xml', 'https://www.kommersant.ru/RSS/main.xml'],            lang: 'ru', w: 1.25 },
      { id: 'prime',      name: 'ПРАЙМ',         urls: ['https://1prime.ru/export/rss2/index.xml'],                                                     lang: 'ru', w: 1.25 },
      { id: 'bbc_biz',    name: 'BBC Business',  urls: ['https://feeds.bbci.co.uk/news/business/rss.xml'],                                              lang: 'en', w: 1.10, vpnHint: true }
    ],
    SCIENCE: [
      { id: 'nplus1',       name: 'N+1',             urls: ['https://nplus1.ru/rss', 'https://nplus1.ru/rss/feed/main'],                                lang: 'ru', w: 1.40 },
      { id: 'naked_sci',    name: 'Naked Science',   urls: ['https://naked-science.ru/feed'],                                                           lang: 'ru', w: 1.20 },
      { id: 'physorg',      name: 'Phys.org',        urls: ['https://phys.org/rss-feed/'],                                                              lang: 'en', w: 1.35, vpnHint: false },
      { id: 'quanta',       name: 'Quanta Magazine', urls: ['https://www.quantamagazine.org/feed/'],                                                  lang: 'en', w: 1.30, vpnHint: false },
      { id: 'sciencedaily', name: 'ScienceDaily',    urls: ['https://www.sciencedaily.com/rss/top/science.xml'],                                       lang: 'en', w: 1.25, vpnHint: false }
    ],
    GAMES: [
      { id: 'stopgame',   name: 'StopGame',           urls: ['https://rss.stopgame.ru/rss_news.xml'],                                                   lang: 'ru', w: 1.35 },
      { id: '3dnews_g',   name: '3DNews Игры',        urls: ['https://3dnews.ru/games/rss/'],                                                           lang: 'ru', w: 1.20 },
      { id: 'pcgamer',    name: 'PC Gamer',           urls: ['https://www.pcgamer.com/rss/'],                                                           lang: 'en', w: 1.35, vpnHint: false },
      { id: 'eurogamer',  name: 'Eurogamer',          urls: ['https://www.eurogamer.net/feed/news'],                                                    lang: 'en', w: 1.25, vpnHint: false },
      { id: 'rps',        name: 'Rock Paper Shotgun', urls: ['https://www.rockpapershotgun.com/feed'],                                                  lang: 'en', w: 1.20, vpnHint: false }
    ],
    AI: [
      { id: 'habr_ai',     name: 'Habr ИИ',            urls: ['https://habr.com/ru/rss/hubs/artificial_intelligence/articles/?fl=ru'],                lang: 'ru', w: 1.40 },
      { id: 'openai_news', name: 'OpenAI News',        urls: ['https://openai.com/news/rss.xml'],                                                       lang: 'en', w: 1.45, vpnHint: true },
      { id: 'google_ai',   name: 'Google AI Blog',     urls: ['https://blog.google/technology/ai/rss/'],                                                lang: 'en', w: 1.35, vpnHint: false },
      { id: 'huggingface', name: 'Hugging Face Blog',  urls: ['https://huggingface.co/blog/feed.xml'],                                                  lang: 'en', w: 1.30, vpnHint: false },
      { id: 'mit_ai',      name: 'MIT Tech Review AI', urls: ['https://www.technologyreview.com/topic/artificial-intelligence/feed'],                   lang: 'en', w: 1.32, vpnHint: false },
      { id: 'tc_ai',       name: 'TechCrunch AI',      urls: ['https://techcrunch.com/category/artificial-intelligence/feed/'],                         lang: 'en', w: 1.22, vpnHint: false }
    ],
    SPACE: [
      { id: 'nasa',       name: 'NASA',          urls: ['https://www.nasa.gov/news-release/feed/', 'https://www.nasa.gov/feed/'],                       lang: 'en', w: 1.45, vpnHint: false },
      { id: 'spacecom',   name: 'Space.com',     urls: ['https://www.space.com/feeds/all'],                                                             lang: 'en', w: 1.35, vpnHint: false },
      { id: 'esa',        name: 'ESA',           urls: ['https://www.esa.int/rssfeed/TopNews'],                                                         lang: 'en', w: 1.30, vpnHint: false },
      { id: 'ns_space',   name: 'NS Космос',     urls: ['https://naked-science.ru/article/cosmonautics/feed'],                                          lang: 'ru', w: 1.32 },
      { id: 'ns_astro',   name: 'NS Астрономия', urls: ['https://naked-science.ru/article/astronomy/feed'],                                             lang: 'ru', w: 1.28 },
      { id: 'habr_space', name: 'Habr Космос',   urls: ['https://habr.com/ru/rss/hubs/astronomy/articles/?fl=ru'],                                      lang: 'ru', w: 1.22 }
    ]
  };

  var NAMED_ENTITIES = {
    nbsp: ' ', quot: '"', amp: '&', lt: '<', gt: '>', apos: "'",
    laquo: '«', raquo: '»', mdash: '—', ndash: '–', hellip: '…',
    bull: '•', copy: '©', reg: '®', trade: '™', rub: '₽', euro: '€'
  };

  var STOPWORDS = new Set([
    // Russian journalistic filler words & stems
    'после', 'стало', 'более', 'менее', 'заявил', 'заяви', 'расска', 'сообщи', 'назвал', 'назва',
    'оценил', 'россии', 'россий', 'страны', 'году', 'года', 'может', 'могут', 'будет', 'будут',
    'этого', 'этом', 'через', 'также', 'только', 'новый', 'новая', 'новые', 'новых', 'время',
    'против', 'между', 'перед', 'около', 'почти', 'почему', 'когда', 'чтобы', 'которы', 'котора',
    'которо', 'должен', 'могла', 'сможет', 'объяви', 'отмети', 'показа', 'оказал', 'начали', 'начала',
    'выясни', 'узнали', 'призва', 'решили', 'создал', 'получи', 'сделал', 'произо', 'словам', 'мнению',
    // v4.7 anti-magnet rubric/year stems
    'новост', 'статьи', 'обзоры', 'итоги', 'главно', 'самые', 'популя', 'читаем', '2025', '2026', '2027',
    // English filler words & stems
    'about', 'after', 'again', 'agains', 'becaus', 'before', 'being', 'betwee', 'could', 'first',
    'from', 'have', 'into', 'more', 'most', 'news', 'over', 'report', 'said', 'says', 'should',
    'some', 'than', 'that', 'their', 'them', 'then', 'there', 'these', 'they', 'this', 'under',
    'what', 'when', 'where', 'which', 'while', 'will', 'with', 'would', 'your', 'just', 'make'
  ]);

  var SHORT_KEY_TOKENS = new Set([
    'сша', 'цб', 'рф', 'ии', 'оон', 'ввп', 'аэс', 'мкс', 'мид', 'фсб', 'фнс', 'сми', 'нк', 'ес',
    'gta', 'amd', 'arm', 'ios', 'api', 'gdp', 'fed', 'oil', 'ai', 'gpu', 'cpu', 'xbox', 'ps5',
    'gpt', 'llm', 'nasa', 'esa'
  ]);

  /** Deterministic 53-bit cyrb53 ID hash ('n' + base36 <= 14 chars). */
  function makeId(link) {
    var str = String(link || '');
    var h1 = 0xdeadbeef;
    var h2 = 0x41c6ce57;
    for (var i = 0; i < str.length; i++) {
      var ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    var hash = 4294967296 * (2097151 & h2) + (h1 >>> 0);
    return 'n' + hash.toString(36);
  }

  function decodeHtmlEntities(str) {
    if (!str) return '';
    return String(str)
      .replace(/&#(\d+);/g, function (_, dec) {
        var code = parseInt(dec, 10);
        return (code >= 1 && code <= 0x10FFFF) ? String.fromCodePoint(code) : '';
      })
      .replace(/&#x([0-9a-f]+);/gi, function (_, hex) {
        var code = parseInt(hex, 16);
        return (code >= 1 && code <= 0x10FFFF) ? String.fromCodePoint(code) : '';
      })
      .replace(/&([a-z0-9]+);/gi, function (m, name) {
        var key = name.toLowerCase();
        return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, key) ? NAMED_ENTITIES[key] : m;
      });
  }

  function safeParseDate(pubDate, isoDate) {
    var now = Date.now();
    if (isoDate) {
      var isoTs = Date.parse(isoDate);
      if (!isNaN(isoTs)) return Math.min(isoTs, now);
    }
    if (!pubDate) return now - 1800000;
    var s = String(pubDate).trim();
    var normalized = /^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}/.test(s) ? s.replace(/\s+/, 'T') : s;
    var ts = Date.parse(normalized);
    return isNaN(ts) ? (now - 1800000) : Math.min(ts, now);
  }

  function canonicalizeUrl(raw) {
    if (!raw) return '#';
    try {
      var u = new URL(String(raw).trim());
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return '#';
      var stripParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'yclid', 'fbclid', 'from'];
      for (var i = 0; i < stripParams.length; i++) u.searchParams.delete(stripParams[i]);
      return u.toString();
    } catch (e) {
      return '#';
    }
  }

  function hasRussianText(str) {
    return Boolean(str && /[а-яё]/i.test(String(str)));
  }

  function normalizeEntities(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/банк\s+россии|центробанк[аеу]?|цб\s+рф/g, ' цб ')
      .replace(/вашингтон[аеу]?|соединенн\w+\s+штат\w*/g, ' сша ')
      .replace(/искусственн\w+\s+интеллект\w*|artificial\s+intelligence/g, ' ии ')
      .replace(/\b(gpt|claude|gemini|llama|qwen|deepseek|grok)[\s-]+(r?\d+(?:\.\d+)?)\b/gi, function (_, m, v) {
        return ' ' + m.toLowerCase() + v.replace(/\./g, '') + ' ';
      })
      .replace(/(^|[^a-zа-яё0-9])(nasa|наса)(?=[^a-zа-яё0-9]|$)/gi, '$1 nasa ');
  }

  return {
    CATEGORIES: CATEGORIES,
    CAT_LABELS: CAT_LABELS,
    FEEDS: FEEDS,
    NAMED_ENTITIES: NAMED_ENTITIES,
    STOPWORDS: STOPWORDS,
    SHORT_KEY_TOKENS: SHORT_KEY_TOKENS,
    makeId: makeId,
    decodeHtmlEntities: decodeHtmlEntities,
    safeParseDate: safeParseDate,
    canonicalizeUrl: canonicalizeUrl,
    hasRussianText: hasRussianText,
    normalizeEntities: normalizeEntities
  };
}));
