/**
 * NEWS AI v4.8 — Unified Serverless Data Pipeline (fetch-feeds.js)
 * Features:
 *  - Shared core (js/shared-core.js) with 53-bit cyrb53 IDs & anti-magnet stopwords
 *  - Accurate RFC-2822 & ISO-8601 date parser + live-wire RSS order
 *  - Multi-URL publisher fallbacks + last-known-good retention
 *  - media:content / media:thumbnail / yandex:enclosure HTTPS-only image extraction
 *  - Semantic Story Clustering (minSize<=3 strict guard + reputation/freshness leader + max date)
 *  - Adaptive per-source quota (>=4/source) & pre-ranking before max-2 diversity cap
 *  - Chunked EN->RU translation fallback (<=420 chars) + dual-key prevTransMap (id + canonicalUrl)
 *  - Compact JSON serialization (fullText/fullTextRu <=780, EN dual-lang fullText <=650, v4.8)
 *  - Bundled 7-day CBR currency history + Open-Meteo default weather
 */

const Parser = require('rss-parser');
const fs = require('fs');
const path = require('path');
const {
  FEEDS,
  STOPWORDS,
  SHORT_KEY_TOKENS,
  makeId,
  decodeHtmlEntities: decodeEntities,
  safeParseDate,
  canonicalizeUrl,
  hasRussianText: hasCyrillic,
  normalizeEntities
} = require('./js/shared-core.js');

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

const MAX_ITEMS_PER_CATEGORY = 60;
const SOURCE_QUOTA = 4;
const TRANSLATE_CONCURRENCY = 4;
const TRANSLATE_DELAY_MS = 120;
const FEED_VERSION = (() => {
  try {
    const raw = fs.readFileSync(path.join(__dirname, 'VERSION'), 'utf8').trim();
    const parts = raw.split('.');
    return parts.length >= 2 ? `${parts[0]}.${parts[1]}` : (raw || '4.8');
  } catch {
    return '4.8';
  }
})();

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function trimClean(text, maxLen) {
  if (!text) return '';
  const str = String(text).trim();
  if (!maxLen || str.length <= maxLen) return str;
  const cut = str.slice(0, maxLen - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > maxLen * 0.72 ? cut.slice(0, lastSpace) : cut).trim() + '…';
}

function cleanText(html, maxLen) {
  if (!html) return '';
  const stripped = String(html)
    .replace(/<(style|script|iframe|noscript)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<\/(p|div|br|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  const decoded = decodeEntities(stripped)
    .replace(/<(style|script|iframe|noscript)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[ \t\r]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim();
  return trimClean(decoded, maxLen);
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
    const safeImg = toSafeHttpsImage(decodeEntities(m[1]));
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
        const fullText = cleanText(rawBody, 780);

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

function chunkTextForTranslation(text, maxLen = 420) {
  const norm = String(text || '').replace(/\s+/g, ' ').trim();
  if (!norm) return [];
  if (norm.length <= maxLen) return [norm];

  // Split at sentence boundaries first, then fall back to space boundaries
  const rawParts = norm.replace(/([.!?]+)\s+/g, '$1\u0000').split('\u0000').map(s => s.trim()).filter(Boolean);

  const chunks = [];
  let current = '';

  const pushOversized = (segment) => {
    const words = segment.split(/\s+/);
    let buf = '';
    for (const w of words) {
      if (w.length > maxLen) {
        if (buf) { chunks.push(buf); buf = ''; }
        for (let i = 0; i < w.length; i += maxLen) {
          chunks.push(w.slice(i, i + maxLen));
        }
        continue;
      }
      if (!buf) {
        buf = w;
      } else if ((buf.length + 1 + w.length) <= maxLen) {
        buf += ' ' + w;
      } else {
        chunks.push(buf);
        buf = w;
      }
    }
    if (buf) chunks.push(buf);
  };

  for (const part of rawParts) {
    if (part.length > maxLen) {
      if (current) { chunks.push(current); current = ''; }
      pushOversized(part);
    } else if (!current) {
      current = part;
    } else if ((current.length + 1 + part.length) <= maxLen) {
      current += ' ' + part;
    } else {
      chunks.push(current);
      current = part;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function buildPrevTransMap(prevSnapshot) {
  const map = new Map();
  if (!prevSnapshot || !prevSnapshot.data) return map;
  for (const cat of Object.keys(prevSnapshot.data)) {
    for (const it of prevSnapshot.data[cat] || []) {
      if (!it || !hasCyrillic(it.titleRu)) continue;
      const entry = {
        titleRu: it.titleRu,
        descRu: it.descRu || null,
        fullTextRu: it.fullTextRu || null
      };
      if (it.id) map.set(it.id, entry);
      if (it.link) {
        const canon = canonicalizeUrl(it.link);
        if (canon !== '#') map.set(canon, entry);
      }
    }
  }
  return map;
}

function shouldUseCachedTranslation(it, cached) {
  if (!cached || !hasCyrillic(cached.titleRu)) return false;
  if (it.desc && !hasCyrillic(cached.descRu)) return false;
  const needFull = Boolean(it.fullText && it.fullText !== it.desc);
  if (needFull && !hasCyrillic(cached.fullTextRu)) return false;
  return true;
}

async function translateItemBatched(it, deps = {}) {
  const gtx = deps.gtx || translateGtx;
  const mm = deps.mm || translateMyMemory;
  const pause = deps.sleep || sleep;

  const title = (it.title || '').trim();
  const desc = (it.desc || '').trim();
  const hasDesc = Boolean(desc);
  const hasFull = Boolean(it.fullText && it.fullText.trim() && it.fullText.trim() !== desc);
  const full = hasFull ? it.fullText.trim().slice(0, 780) : '';

  // Single packed GTX request per article using numeric sentinel delimiters mapped explicitly by role
  let packed = title;
  if (hasDesc) packed += '\n[[[991]]]\n' + desc;
  if (hasFull) packed += '\n[[[992]]]\n' + full;

  const hasSentinelResidue = (s) => Boolean(s && /\[\[\[?\s*99[12]\s*\]\]\]?/.test(s));
  let tRu = null, dRu = null, fRu = null;

  if (packed.length <= 1400) {
    const res = await gtx(packed);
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
    tRu = await gtx(title);
    if (!hasCyrillic(tRu)) tRu = await mm(title);
  }
  if (hasDesc && !hasCyrillic(dRu)) {
    await pause(80);
    dRu = await gtx(desc);
    if (!hasCyrillic(dRu)) dRu = await mm(desc);
  }
  if (hasFull && !hasCyrillic(fRu)) {
    const chunks = chunkTextForTranslation(full, 420);
    const outChunks = [];
    for (let ci = 0; ci < chunks.length; ci++) {
      await pause(80);
      let partRu = await gtx(chunks[ci]);
      if (!hasCyrillic(partRu)) partRu = await mm(chunks[ci]);
      if (hasCyrillic(partRu)) outChunks.push(partRu.trim());
    }
    if (outChunks.length === chunks.length && outChunks.length > 0) {
      fRu = outChunks.join(' ');
    }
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
  if (!tokensA.length || !tokensB.length) return { inter: 0, jaccard: 0, overlap: 0, minSize: 0 };
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let inter = 0;
  for (const t of setA) if (setB.has(t)) inter++;
  const union = setA.size + setB.size - inter;
  const minSize = Math.min(setA.size, setB.size);
  return {
    inter,
    jaccard: union > 0 ? inter / union : 0,
    overlap: minSize > 0 ? inter / minSize : 0,
    minSize
  };
}

function computePreScore(c, now = Date.now()) {
  const hrs = Math.max(0.1, (now - (c.date || 0)) / 3600000);
  const clusterMul = (c.clusterCount && c.clusterCount > 1)
    ? (c.clusterCount === 2 ? 2.4 : (c.clusterCount === 3 ? 3.8 : 5.2))
    : 1.0;
  return ((c.w || 1) * clusterMul) / Math.pow(hrs + 1, 1.15);
}

function applyAdaptiveQuotas(clusters, maxItems = MAX_ITEMS_PER_CATEGORY, quota = SOURCE_QUOTA, now = Date.now()) {
  if (!Array.isArray(clusters) || clusters.length === 0) return [];
  const scored = clusters.map(c => ({ item: c, score: computePreScore(c, now) }));
  scored.sort((a, b) => b.score - a.score);

  const bySrc = new Map();
  for (const entry of scored) {
    const s = entry.item.src || 'unknown';
    if (!bySrc.has(s)) bySrc.set(s, []);
    bySrc.get(s).push(entry);
  }

  const pickedSet = new Set();
  const selected = [];
  // Round-robin reserve up to `quota` highest pre-scored items per distinct source
  for (let round = 0; round < quota && selected.length < maxItems; round++) {
    for (const srcList of bySrc.values()) {
      if (selected.length >= maxItems) break;
      if (round < srcList.length) {
        const entry = srcList[round];
        pickedSet.add(entry);
        selected.push(entry);
      }
    }
  }

  // Fill remaining slots up to maxItems by pre-score
  for (const entry of scored) {
    if (selected.length >= maxItems) break;
    if (!pickedSet.has(entry)) {
      pickedSet.add(entry);
      selected.push(entry);
    }
  }

  selected.sort((a, b) => b.score - a.score);
  return selected.map(e => e.item);
}

function clusterAndDiversify(items, now = Date.now()) {
  if (!Array.isArray(items) || items.length === 0) return [];

  // Higher-reputation / fresher items lead clusters regardless of FEEDS array order
  const ordered = items.slice().sort((a, b) => {
    const hrsA = Math.max(0, (now - (a.date || 0)) / 3600000);
    const hrsB = Math.max(0, (now - (b.date || 0)) / 3600000);
    const leadA = (a.w || 1) * 1.2 + Math.max(0, 1 - hrsA / 48);
    const leadB = (b.w || 1) * 1.2 + Math.max(0, 1 - hrsB / 48);
    return leadB - leadA;
  });

  const clusters = [];
  for (const it of ordered) {
    const tokens = tokenizeTitle(it.titleRu || it.title);
    let matched = null;
    for (const c of clusters) {
      if (c.src !== it.src && Math.abs(c.date - it.date) < 24 * 3600 * 1000) {
        const m = similarityMetrics(c._tokens, tokens);
        const minSize = m.minSize;
        const isMatch = minSize <= 2
          ? (m.inter >= 2 && m.jaccard >= 0.50)
          : (minSize === 3
            ? (m.inter >= 2 && m.overlap >= 0.65 && m.jaccard >= 0.32)
            : ((m.overlap >= 0.45 && m.inter >= 2) || m.jaccard >= 0.28 || m.inter >= 3));
        if (isMatch) {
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

      matched.date = Math.max(matched.date, it.date);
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

  const quotaSelected = applyAdaptiveQuotas(clusters, MAX_ITEMS_PER_CATEGORY, SOURCE_QUOTA, now);

  // Enforce diversity: max 2 consecutive articles from same publisher
  const diversified = [];
  const pool = quotaSelected.slice();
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
  const hasRuFull = it.lang === 'en' && hasCyrillic(it.fullTextRu);
  const fullLimit = hasRuFull ? 650 : 780;
  if (it.fullText && it.fullText !== it.desc) {
    out.fullText = trimClean(it.fullText, fullLimit);
  }
  if (it.img) out.img = it.img;
  if (it.vpnHint) out.vpnHint = true;
  if (it.titleRu) out.titleRu = it.titleRu;
  if (it.descRu) out.descRu = it.descRu;
  if (it.fullTextRu && it.fullTextRu !== it.descRu) {
    out.fullTextRu = trimClean(it.fullTextRu, 780);
  }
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
  let prevTransMap = new Map();
  const prevSourceItems = new Map();
  if (fs.existsSync(outFile)) {
    try {
      prevSnapshot = JSON.parse(fs.readFileSync(outFile, 'utf8'));
      prevTransMap = buildPrevTransMap(prevSnapshot);
      if (prevSnapshot && prevSnapshot.data) {
        for (const cat of Object.keys(prevSnapshot.data)) {
          for (const it of prevSnapshot.data[cat] || []) {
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
        const seenFallbackIds = new Set();
        const seenFallbackLinks = new Set();
        const dedupFallback = [];
        for (const it of prevSourceItems.get(srcDef.name)) {
          const link = canonicalizeUrl(it.link);
          const id = link !== '#' ? makeId(link) : it.id;
          if ((id && seenFallbackIds.has(id)) || (link !== '#' && seenFallbackLinks.has(link))) continue;
          if (id) seenFallbackIds.add(id);
          if (link !== '#') seenFallbackLinks.add(link);
          dedupFallback.push({ ...it, link, id });
          if (dedupFallback.length >= 15) break;
        }
        items = dedupFallback;
        failedSources.push(srcDef.name);
      } else if (items.length === 0) {
        failedSources.push(srcDef.name);
      }

      for (const it of items) {
        if (it.lang === 'en') {
          const cached = prevTransMap.get(it.id) || prevTransMap.get(canonicalizeUrl(it.link));
          if (shouldUseCachedTranslation(it, cached)) {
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
    version: FEED_VERSION,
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
      JSON.stringify({ version: FEED_VERSION, cat, ts: snapTs, items: output[cat] })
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
    version: FEED_VERSION,
    ts: snapTs,
    health,
    rates: finalRates,
    weather: finalWeather,
    data: slimOutput
  };

  const jsonStr = JSON.stringify(payload);
  fs.writeFileSync(outFile, jsonStr);
  console.log(`Successfully wrote v${FEED_VERSION} split snapshots + latest.json (${Math.round(jsonStr.length / 1024)} KB, ${totalClusters} clusters) to ${dataDir}`);
}

if (require.main === module) {
  main()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[FATAL] fetch-feeds failed:', err);
      process.exit(1);
    });
}

module.exports = {
  FEEDS,
  STOPWORDS,
  SHORT_KEY_TOKENS,
  MAX_ITEMS_PER_CATEGORY,
  SOURCE_QUOTA,
  makeId,
  decodeEntities,
  safeParseDate,
  canonicalizeUrl,
  hasCyrillic,
  normalizeEntities,
  trimClean,
  cleanText,
  extractImageUrl,
  tokenizeTitle,
  similarityMetrics,
  computePreScore,
  applyAdaptiveQuotas,
  clusterAndDiversify,
  compactItem,
  buildPrevTransMap,
  shouldUseCachedTranslation,
  chunkTextForTranslation,
  translateItemBatched,
  main
};
