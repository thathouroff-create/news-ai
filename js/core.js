/**
 * NEWS AI v4.6 — Core Utilities, Theme Bootstrap & Category Metadata
 * Pure CSP-safe helpers (zero DOM mutation side effects except initial Zero-FOUC theme/font bootstrap).
 */
'use strict';

var THEME_COLORS = { dark: '#09090b', light: '#f4f4f5', indigo: '#080b18' };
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

(function bootstrapTheme() {
  try {
    var savedTheme = localStorage.getItem('news_theme') || 'dark';
    if (!Object.prototype.hasOwnProperty.call(THEME_COLORS, savedTheme)) savedTheme = 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);
    var metaTc = document.getElementById('meta-theme-color');
    if (metaTc) metaTc.setAttribute('content', THEME_COLORS[savedTheme]);

    var savedFs = parseFloat(localStorage.getItem('news_fs') || '1');
    if (!isNaN(savedFs) && savedFs >= 0.85 && savedFs <= 1.35) {
      document.documentElement.style.setProperty('--font-scale', String(savedFs));
    }
  } catch (e) {}
})();

var CAT_SOURCES = {
  ALL: [
    { name: 'РБК',          lang: 'ru', w: 1.45 },
    { name: 'Коммерсантъ',  lang: 'ru', w: 1.35 },
    { name: 'ТАСС',         lang: 'ru', w: 1.32 },
    { name: 'РИА Новости',  lang: 'ru', w: 1.30 },
    { name: 'Ведомости',    lang: 'ru', w: 1.28 },
    { name: 'Habr',         lang: 'ru', w: 1.15 },
    { name: 'BBC World',    lang: 'en', w: 1.20 }
  ],
  WORLD: [
    { name: 'BBC World',    lang: 'en', w: 1.35 },
    { name: 'ТАСС',         lang: 'ru', w: 1.30 },
    { name: 'РИА Новости',  lang: 'ru', w: 1.28 },
    { name: 'РБК',          lang: 'ru', w: 1.22 },
    { name: 'Коммерсантъ',  lang: 'ru', w: 1.18 },
    { name: 'DW',           lang: 'ru', w: 1.05 }
  ],
  TECH: [
    { name: 'Habr',         lang: 'ru', w: 1.30 },
    { name: '3DNews',       lang: 'ru', w: 1.25 },
    { name: 'The Verge',    lang: 'en', w: 1.35 },
    { name: 'Ars Technica', lang: 'en', w: 1.25 },
    { name: 'TechCrunch',   lang: 'en', w: 1.20 }
  ],
  ECONOMY: [
    { name: 'Ведомости',    lang: 'ru', w: 1.40 },
    { name: 'РБК',          lang: 'ru', w: 1.35 },
    { name: 'Коммерсантъ',  lang: 'ru', w: 1.25 },
    { name: 'ПРАЙМ',        lang: 'ru', w: 1.25 },
    { name: 'BBC Business', lang: 'en', w: 1.10 }
  ],
  SCIENCE: [
    { name: 'N+1',            lang: 'ru', w: 1.40 },
    { name: 'Naked Science',  lang: 'ru', w: 1.20 },
    { name: 'Phys.org',       lang: 'en', w: 1.35 },
    { name: 'Quanta Magazine',lang: 'en', w: 1.30 },
    { name: 'ScienceDaily',   lang: 'en', w: 1.25 }
  ],
  GAMES: [
    { name: 'StopGame',           lang: 'ru', w: 1.35 },
    { name: '3DNews Игры',        lang: 'ru', w: 1.20 },
    { name: 'PC Gamer',           lang: 'en', w: 1.35 },
    { name: 'Eurogamer',          lang: 'en', w: 1.25 },
    { name: 'Rock Paper Shotgun', lang: 'en', w: 1.20 }
  ],
  AI: [
    { name: 'Habr ИИ',            lang: 'ru', w: 1.40 },
    { name: 'OpenAI News',        lang: 'en', w: 1.45 },
    { name: 'Google AI Blog',     lang: 'en', w: 1.35 },
    { name: 'Hugging Face Blog',  lang: 'en', w: 1.30 },
    { name: 'MIT Tech Review AI', lang: 'en', w: 1.32 },
    { name: 'TechCrunch AI',      lang: 'en', w: 1.22 }
  ],
  SPACE: [
    { name: 'NASA',          lang: 'en', w: 1.45 },
    { name: 'Space.com',     lang: 'en', w: 1.35 },
    { name: 'ESA',           lang: 'en', w: 1.30 },
    { name: 'NS Космос',     lang: 'ru', w: 1.32 },
    { name: 'NS Астрономия', lang: 'ru', w: 1.28 },
    { name: 'Habr Космос',   lang: 'ru', w: 1.22 }
  ]
};
var FEEDS = CAT_SOURCES;

/* Distinct publisher accent classes (CSP-safe: zero inline style=) */
var SOURCE_TONES = {
  'РБК': 'rbc',
  'Коммерсантъ': 'kommersant',
  'Ведомости': 'vedomosti',
  'ТАСС': 'tass',
  'РИА Новости': 'ria',
  'ПРАЙМ': 'prime',
  'Интерфакс': 'interfax',
  'Habr': 'habr',
  'Habr ИИ': 'habr',
  'BBC World': 'bbc',
  'BBC Business': 'bbc',
  'DW': 'dw',
  '3DNews': 'news3d',
  '3DNews Игры': 'news3d',
  'The Verge': 'verge',
  'Ars Technica': 'ars',
  'TechCrunch': 'tc',
  'TechCrunch AI': 'tc',
  'OpenAI News': 'ai',
  'Google AI Blog': 'ai',
  'Hugging Face Blog': 'ai',
  'MIT Tech Review AI': 'ai',
  'NASA': 'space',
  'Space.com': 'space',
  'ESA': 'space',
  'NS Космос': 'space',
  'NS Астрономия': 'space',
  'Habr Космос': 'space',
  'N+1': 'sci',
  'Naked Science': 'sci',
  'Phys.org': 'sci',
  'Quanta Magazine': 'sci',
  'ScienceDaily': 'sci',
  'StopGame': 'games',
  'PC Gamer': 'games',
  'Eurogamer': 'games',
  'Rock Paper Shotgun': 'games'
};

function getSourceToneClass(src) {
  var key = String(src || '');
  if (Object.prototype.hasOwnProperty.call(SOURCE_TONES, key)) {
    return 'src-tone-' + SOURCE_TONES[key];
  }
  return 'src-tone-default';
}

function safeJSON(str, fallback) {
  try { return str ? JSON.parse(str) : fallback; }
  catch (e) { return fallback; }
}

function isValidNewsItem(it) {
  return Boolean(it && typeof it === 'object' && typeof it.id === 'string' && it.id.length > 0 && typeof it.title === 'string');
}

function escHtml(s) {
  if (s == null) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeUrl(raw) {
  if (!raw) return '#';
  try {
    var u = new URL(String(raw).trim());
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.href;
    return '#';
  } catch (e) {
    return '#';
  }
}

function safeIdAttr(rawId) {
  var cleaned = String(rawId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  return cleaned ? 'card-' + cleaned : 'card-item';
}

function decodeHtmlEntities(str) {
  if (!str) return '';
  var map = { nbsp: ' ', quot: '"', amp: '&', lt: '<', gt: '>', apos: "'", laquo: '«', raquo: '»', mdash: '—', ndash: '–', hellip: '…' };
  return String(str)
    .replace(/&#(\d+);/g, function(_, d) { var c = parseInt(d, 10); return c > 0 ? String.fromCharCode(c) : ''; })
    .replace(/&#x([0-9a-f]+);/gi, function(_, h) { var c = parseInt(h, 16); return c > 0 ? String.fromCharCode(c) : ''; })
    .replace(/&([a-z0-9]+);/gi, function(m, k) { var l = k.toLowerCase(); return Object.prototype.hasOwnProperty.call(map, l) ? map[l] : m; });
}

function stripHtml(html, maxLen) {
  if (!html) return '';
  var text = decodeHtmlEntities(
    String(html)
      .replace(/<(style|script|iframe)[^>]*>[\s\S]*?<\/\1>/gi, '')
      .replace(/<[^>]+>/g, ' ')
  ).replace(/\s+/g, ' ').trim();
  return text.slice(0, maxLen || 210);
}

function safeParseDate(str) {
  var now = Date.now();
  if (!str) return now - 1800000;
  var s = String(str).trim();
  var normalized = /^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}/.test(s) ? s.replace(/\s+/, 'T') : s;
  var ts = Date.parse(normalized);
  return isNaN(ts) ? (now - 1800000) : Math.min(ts, now);
}

function relTime(ts) {
  var s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return 'только что';
  var m = Math.floor(s / 60);
  if (m < 60) return m + ' мин';
  var h = Math.floor(m / 60);
  if (h < 24) return h + ' ч';
  var d = Math.floor(h / 24);
  if (d === 1) return 'вчера';
  if (d < 7) return d + ' дн';
  return new Date(ts).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}

function noun(n, one, two, five) {
  var a = Math.abs(n) % 100;
  if (a >= 5 && a <= 20) return five;
  a %= 10;
  return a === 1 ? one : (a >= 2 && a <= 4) ? two : five;
}

function makeId(link) {
  var h = 0;
  for (var i = 0; i < link.length; i++) h = ((h << 5) - h + link.charCodeAt(i)) | 0;
  return 'n' + Math.abs(h).toString(36);
}

function hasRussianText(str) {
  return str ? /[а-яё]/i.test(String(str)) : false;
}

function vibe(ms) {
  try { if (navigator.vibrate) navigator.vibrate(ms || 12); } catch (e) {}
}

function formatShortTime(ts) {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  } catch (e) {
    return '';
  }
}

function safeFiniteNumber(val, fallback) {
  var n = Number(val);
  return (typeof n === 'number' && isFinite(n)) ? Math.round(n) : fallback;
}

function colorWithAlpha(hexOrRgb, alpha) {
  var s = String(hexOrRgb || '').trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) {
    var r = parseInt(s.slice(1, 3), 16);
    var g = parseInt(s.slice(3, 5), 16);
    var b = parseInt(s.slice(5, 7), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }
  return 'rgba(56,189,248,' + alpha + ')';
}

function weatherIconAndDesc(code) {
  var c = Number(code || 0);
  if (c === 0) return { ic: '☀️', text: 'Ясно' };
  if (c <= 3) return { ic: '⛅', text: 'Переменная облачность' };
  if (c <= 48) return { ic: '🌫', text: 'Туман / дымка' };
  if (c <= 67) return { ic: '🌧', text: 'Дождь' };
  if (c <= 77) return { ic: '❄️', text: 'Снег' };
  return { ic: '⛈', text: 'Гроза / осадки' };
}

function isStandaloneMode() {
  return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
}

/* ═══ EDITORIAL AI CURATION (De-Clickbait, 3 Key Facts, Story Timeline) ═══ */
var UPPERCASE_BRAND_ALLOWLIST = {
  NASA: true, NVIDIA: true, OPENAI: true, STEAM: true, APPLE: true, GOOGLE: true,
  'РОСКОСМОС': true, 'СБЕРБАНК': true, 'АВТОВАЗ': true, 'ЯНДЕКС': true,
  'МИНФИН': true, 'ГОСДУМА': true, 'ЦЕНТРОБАНК': true, 'ИНТЕРФАКС': true,
  'РОСНЕФТЬ': true, 'ГАЗПРОМ': true
};

function splitSentences(str) {
  if (!str) return [];
  var norm = String(str).replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').trim();
  if (!norm) return [];
  var marked = norm.replace(/([.!?]+)\s+/g, '$1\u0000').replace(/\n+/g, '\u0000');
  var parts = marked.split('\u0000');
  var out = [];
  for (var i = 0; i < parts.length; i++) {
    var s = parts[i].trim();
    if (s) out.push(s);
  }
  return out;
}

function detectAndCleanClickbait(title, desc) {
  if (!title) return { isClickbait: false, cleanTitle: '', origTitle: '' };
  var raw = String(title).trim();
  var orig = raw;
  var isCb = false;

  var prefixPattern = /^(?:Шок!|Срочно!|Сенсация!|Стало известно,?|Выяснилось,?|Раскрыто,?|Раскрыт секрет,?|Назван способ,?|Названа причина,?|Вот что произошло:?|Только посмотрите:?|Врачи (?:ахнули|предупредили):?|Ученые (?:выяснили|предупредили):?|Неожиданный поворот:?)\s*/i;
  if (prefixPattern.test(raw)) {
    raw = raw.replace(prefixPattern, '');
    isCb = true;
  }
  if (/[?!]{2,}/.test(raw)) {
    raw = raw.replace(/[?!]{2,}/g, '');
    isCb = true;
  }
  if (/\.\.\.$/.test(raw)) {
    raw = raw.replace(/\.\.\.$/, '');
    isCb = true;
  }
  var enCb = /^(?:You Won't Believe|Shocking Truth|This Simple Trick|Here's Why|Wait Until You See):?\s*/i;
  if (enCb.test(raw)) {
    raw = raw.replace(enCb, '');
    isCb = true;
  }

  var capsMatches = raw.match(/[А-ЯЁA-Z]{5,}/g) || [];
  var nonAllowCaps = 0;
  for (var ci = 0; ci < capsMatches.length; ci++) {
    if (!Object.prototype.hasOwnProperty.call(UPPERCASE_BRAND_ALLOWLIST, capsMatches[ci])) {
      nonAllowCaps++;
    }
  }
  var lettersOnly = raw.match(/[a-zа-яё]/gi) || [];
  var upperOnly = raw.match(/[A-ZА-ЯЁ]/g) || [];
  var highUpperRatio = lettersOnly.length >= 10 && (upperOnly.length / lettersOnly.length) > 0.4;

  if (nonAllowCaps >= 2 || (highUpperRatio && nonAllowCaps >= 1)) {
    raw = raw.replace(/[А-ЯЁA-Z]{5,}/g, function(word) {
      if (Object.prototype.hasOwnProperty.call(UPPERCASE_BRAND_ALLOWLIST, word)) return word;
      return word.charAt(0) + word.slice(1).toLowerCase();
    });
    isCb = true;
  }

  var cliffPattern = /(?:назван лучший способ|раскрыта причина|стало известно почему|назвали причину|объяснили причину)\s*$/i;
  if (cliffPattern.test(raw) && desc) {
    var firstSentence = String(desc).split(/[.!?]\s+/)[0] || '';
    if (firstSentence.length > 15 && firstSentence.length < 120) {
      raw = firstSentence.replace(/^[\s—–-]+/, '').trim();
      isCb = true;
    }
  }
  if (raw.length > 0) raw = raw.charAt(0).toUpperCase() + raw.slice(1);
  return { isClickbait: isCb && (raw !== orig), cleanTitle: raw || orig, origTitle: orig };
}

function normFactPrefix(s) {
  return String(s || '').toLowerCase().replace(/[^a-zа-яё0-9]/gi, '').slice(0, 28);
}

function extractThreeFacts(it, lang) {
  if (!it) return [];
  var preferEn = (lang === 'en');
  var title = preferEn ? (it.title || it.titleRu || '') : (it.titleRu || it.title || '');
  var desc = preferEn ? (it.desc || it.descRu || '') : (it.descRu || it.desc || '');
  var full = preferEn ? (it.fullText || it.fullTextRu || '') : (it.fullTextRu || it.fullText || '');
  var combined = (title + '\n' + desc + '\n' + full).trim();

  var rawSentences = splitSentences(combined).filter(function(s) {
    return s.length > 20 && !/^(читайте также|подробнее|источник|read more)/i.test(s);
  });

  var seenKeys = Object.create(null);
  var titleKey = normFactPrefix(title);
  if (titleKey) seenKeys[titleKey] = true;

  var uniqueSentences = [];
  for (var u = 0; u < rawSentences.length; u++) {
    var sent = rawSentences[u];
    var k = normFactPrefix(sent);
    if (!k || seenKeys[k]) continue;
    seenKeys[k] = true;
    uniqueSentences.push(sent);
  }

  var fact1 = title || (uniqueSentences.length ? uniqueSentences.shift() : '');

  var fact2 = '';
  var fact2Idx = -1;
  var numPattern = /\b(?:\d+[\d\s.,]*%?|\d+\s*(?:млн|млрд|трлн|тыс|руб|долл|\$|€|₽|лет|года|человек|процентов))\b/i;
  for (var i = 0; i < uniqueSentences.length; i++) {
    if (numPattern.test(uniqueSentences[i])) {
      fact2 = uniqueSentences[i];
      fact2Idx = i;
      break;
    }
  }
  if (!fact2 && uniqueSentences.length > 0) {
    fact2 = uniqueSentences[0];
    fact2Idx = 0;
  } else if (!fact2 && desc) {
    var descKey = normFactPrefix(desc);
    if (descKey && !seenKeys[descKey]) {
      seenKeys[descKey] = true;
      fact2 = desc;
    }
  }

  var fact3 = '';
  var ctxPattern = /(?:в связи с|потому что|это позволит|в результате|по словам|отметил|добавил|ожидается|эксперты|будет|планируется|ранее|according to|because|experts|expected)/i;
  for (var j = 0; j < uniqueSentences.length; j++) {
    if (j === fact2Idx) continue;
    if (ctxPattern.test(uniqueSentences[j])) {
      fact3 = uniqueSentences[j];
      break;
    }
  }
  if (!fact3) {
    for (var m = 0; m < uniqueSentences.length; m++) {
      if (m !== fact2Idx) {
        fact3 = uniqueSentences[m];
        break;
      }
    }
  }

  function trimFact(s, max) {
    s = String(s || '').replace(/^[•\s—–-]+/, '').trim();
    return s.length > max ? s.slice(0, max - 1) + '…' : s;
  }

  var out = [];
  if (fact1) out.push({ num: 1, label: 'Суть события', text: trimFact(fact1, 160) });
  if (fact2) out.push({ num: out.length + 1, label: 'Детали и цифры', text: trimFact(fact2, 170) });
  if (fact3) out.push({ num: out.length + 1, label: 'Контекст и значение', text: trimFact(fact3, 170) });
  return out;
}

function buildStoryTimeline(it, allItems) {
  var items = [];
  if (Array.isArray(it.clusterItems) && it.clusterItems.length > 0) {
    var sortedCluster = it.clusterItems.slice().sort(function(a, b) { return (a.date || 0) - (b.date || 0); });
    for (var c = 0; c < Math.min(4, sortedCluster.length); c++) {
      var ci = sortedCluster[c];
      items.push({
        src: ci.src || it.src,
        time: relTime(ci.date || it.date),
        title: ci.title || it.titleRu || it.title,
        link: safeUrl(ci.link),
        isCurrent: (ci.link && ci.link === it.link) || (ci.src === it.src)
      });
    }
    return items;
  }

  var hasCluster = (it.clusterCount && it.clusterCount > 1) || (it.alsoSources && it.alsoSources.length > 0);
  if (!hasCluster) return items;

  var pool = Array.isArray(allItems) ? allItems : (typeof state !== 'undefined' && Array.isArray(state.items) ? state.items : []);
  var related = [];
  var titleWords = (it.titleRu || it.title || '').toLowerCase().match(/[a-zа-я0-9]{4,}/g) || [];
  for (var k = 0; k < pool.length; k++) {
    var candidate = pool[k];
    if (candidate.id === it.id) continue;
    if (candidate.clusterId && it.clusterId && candidate.clusterId === it.clusterId) {
      related.push(candidate);
      continue;
    }
    var candWords = (candidate.titleRu || candidate.title || '').toLowerCase();
    var matchCount = 0;
    for (var w = 0; w < titleWords.length; w++) {
      if (candWords.indexOf(titleWords[w]) >= 0) matchCount++;
    }
    if (matchCount >= 3) related.push(candidate);
  }

  if (related.length > 0) {
    var allStories = [it].concat(related);
    allStories.sort(function(a, b) { return a.date - b.date; });
    for (var s = 0; s < Math.min(4, allStories.length); s++) {
      var itemS = allStories[s];
      items.push({
        src: itemS.src,
        time: relTime(itemS.date),
        title: itemS.titleRu || itemS.title,
        link: safeUrl(itemS.link),
        isCurrent: itemS.id === it.id
      });
    }
  } else if (it.alsoSources && it.alsoSources.length > 0) {
    items.push({ src: it.src, time: relTime(it.date), title: it.titleRu || it.title, link: safeUrl(it.link), isCurrent: true });
    for (var a = 0; a < Math.min(2, it.alsoSources.length); a++) {
      items.push({ src: it.alsoSources[a], time: 'Подтверждение', title: 'Публикация по теме в ' + it.alsoSources[a], link: '#', isCurrent: false });
    }
  }
  return items;
}
