/**
 * NEWS AI v4.8.0 — Core Utilities, Category Metadata & Editorial Curation
 * Delegates shared metadata, 53-bit makeId, safeParseDate, decodeHtmlEntities & hasRussianText to window.NewsShared.
 * Zero RegExp lookbehind (Safari < 16.4 compatible) and zero DOM mutation side effects.
 */
'use strict';

var _Shared = (typeof window !== 'undefined' && window.NewsShared) ? window.NewsShared : {};

var THEME_COLORS = { dark: '#09090b', light: '#f4f4f5', indigo: '#080b18' };
var CATEGORIES = Array.isArray(_Shared.CATEGORIES)
  ? _Shared.CATEGORIES
  : ['ALL', 'WORLD', 'TECH', 'ECONOMY', 'SCIENCE', 'GAMES', 'AI', 'SPACE'];
var CAT_LABELS = _Shared.CAT_LABELS || {
  ALL: 'Сводка',
  WORLD: 'Мир',
  TECH: 'Техно',
  AI: 'ИИ',
  ECONOMY: 'Бизнес',
  SCIENCE: 'Наука',
  SPACE: 'Космос',
  GAMES: 'Игры'
};
var CAT_SOURCES = _Shared.FEEDS || {};
var FEEDS = CAT_SOURCES;

/* Distinct publisher accent classes (CSP-safe: zero inline style=) */
var SOURCE_TONES = {
  'РБК': 'rbc',
  'Коммерсантъ': 'kommersant',
  'Ведомости': 'vedomosti',
  'ТАСС': 'tass',
  'РИА Новости': 'ria',
  'ПРАЙМ': 'prime',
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

function safeImgUrl(raw) {
  if (!raw) return '#';
  try {
    var u = new URL(String(raw).trim());
    if (u.protocol === 'https:') return u.href;
    if (u.protocol === 'http:' && typeof window !== 'undefined' && window.location &&
        u.origin === window.location.origin &&
        (u.hostname === 'localhost' || u.hostname === '127.0.0.1')) {
      return u.href;
    }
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
  if (typeof _Shared.decodeHtmlEntities === 'function') return _Shared.decodeHtmlEntities(str);
  if (!str) return '';
  return String(str);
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

function safeParseDate(str, isoStr) {
  if (typeof _Shared.safeParseDate === 'function') return _Shared.safeParseDate(str, isoStr);
  return Date.now() - 1800000;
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
  if (typeof _Shared.makeId === 'function') return _Shared.makeId(link);
  return 'n0';
}

function hasRussianText(str) {
  if (typeof _Shared.hasRussianText === 'function') return _Shared.hasRussianText(str);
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
  var name = 'cloud-lightning';
  var text = 'Гроза / осадки';
  if (c === 0) { name = 'sun'; text = 'Ясно'; }
  else if (c <= 3) { name = 'cloud-sun'; text = 'Переменная облачность'; }
  else if (c <= 48) { name = 'cloud-fog'; text = 'Туман / дымка'; }
  else if (c <= 67) { name = 'cloud-rain'; text = 'Дождь'; }
  else if (c <= 77) { name = 'cloud-snow'; text = 'Снег'; }
  var ic = (typeof window !== 'undefined' && window.NewsIcons && typeof window.NewsIcons.svg === 'function')
    ? window.NewsIcons.svg(name)
    : name;
  return { name: name, ic: ic, text: text };
}

function isStandaloneMode() {
  return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
}

/* ═══ EDITORIAL AI CURATION (De-Clickbait, 3 Key Facts, Story Timeline) ═══ */
var UPPERCASE_BRAND_ALLOWLIST = {
  NASA: true, NVIDIA: true, OPENAI: true, STEAM: true, APPLE: true, GOOGLE: true,
  'РОСКОСМОС': true, 'СБЕРБАНК': true, 'АВТОВАЗ': true, 'ЯНДЕКС': true,
  'МИНФИН': true, 'ГОСДУМА': true, 'ЦЕНТРОБАНК': true,
  'РОСНЕФТЬ': true, 'ГАЗПРОМ': true
};

function splitSentences(str) {
  if (!str) return [];
  var norm = String(str).replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').trim();
  if (!norm) return [];
  // Protect common abbreviations and single-letter initials (zero lookbehind)
  var protectedStr = norm
    .replace(/(^|[\s(«"])(т\.\s*д\.|т\.\s*п\.|г\.|им\.|тыс\.|млн\.|млрд\.|руб\.|долл\.|коп\.|рис\.|чел\.|ст\.|ул\.|др\.|см\.|стр\.)(?=\s)/gi, function (_, pre, abbr) {
      return pre + abbr.replace(/\./g, '\u0001');
    })
    .replace(/(^|[\s(«"])([А-ЯЁA-Z])\.(?=\s+[А-ЯЁA-Zа-яёa-z])/g, '$1$2\u0001');
  var marked = protectedStr.replace(/([.!?]+)\s+/g, '$1\u0000').replace(/\n+/g, '\u0000');
  var parts = marked.split('\u0000');
  var out = [];
  for (var i = 0; i < parts.length; i++) {
    var s = parts[i].replace(/\u0001/g, '.').trim();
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
  var bodyCombined = (desc + '\n' + full).trim();

  var rawSentences = splitSentences(bodyCombined).filter(function(s) {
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

  // Pick fact1 from the first unique sentence in desc/fullText; fall back to title only if none exists
  var fact1 = uniqueSentences.length > 0 ? uniqueSentences.shift() : title;

  var fact2 = '';
  var fact2Idx = -1;
  var numPattern = /(?:^|[^a-zа-яё0-9])(?:\d+[\d\s.,]*%|\d+[\d\s.,]*\s*(?:млн|млрд|трлн|тыс(?:\.|яч[аи]?)?|руб(?:\.|л(?:ь|я|ей))?|долл(?:ар(?:а|ов)?)?|\$|€|₽|лет|года|год|человек|процент(?:а|ов|ы)?|км|тонн|million|billion|percent))(?=[^a-zа-яё0-9]|$)/i;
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
  var rawWords = (it.titleRu || it.title || '').toLowerCase().match(/[a-zа-яё0-9]{4,}/g) || [];
  var stops = _Shared.STOPWORDS;
  var titleWords = [];
  for (var tw = 0; tw < rawWords.length; tw++) {
    var rw = rawWords[tw];
    if (stops && (stops.has(rw) || stops.has(rw.slice(0, 6)))) continue;
    titleWords.push(rw);
  }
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
