/**
 * NEWS AI v4.6 — Safe Versioned Storage & Bookmarks Export/Import
 * Guards every localStorage/sessionStorage call, recovers from corrupted JSON, evicts feed caches on QuotaExceededError.
 */
'use strict';

function safeStorageGet(key) {
  try { return localStorage.getItem(key); }
  catch (e) { return null; }
}

function safeSessionGet(key) {
  try { return sessionStorage.getItem(key); }
  catch (e) { return null; }
}

function safeStorageSet(key, valStr) {
  try {
    localStorage.setItem(key, valStr);
  } catch (e) {
    try {
      var cats = typeof CATEGORIES !== 'undefined' ? CATEGORIES : ['ALL', 'WORLD', 'TECH', 'ECONOMY', 'SCIENCE', 'GAMES', 'AI', 'SPACE'];
      for (var i = 0; i < cats.length; i++) localStorage.removeItem('fc_' + cats[i]);
      localStorage.setItem(key, valStr);
    } catch (e2) {}
  }
}

function loadBookmarks() {
  var raw = safeJSON(safeStorageGet('news_bm'), []);
  if (!Array.isArray(raw)) return [];
  var out = [];
  var seen = Object.create(null);
  for (var i = 0; i < raw.length && out.length < 200; i++) {
    var it = sanitizeBookmarkEntry(raw[i]);
    if (it && !seen[it.id]) {
      seen[it.id] = true;
      out.push(it);
    }
  }
  return out;
}

function loadTransCache() {
  var raw = safeJSON(safeStorageGet('news_tr'), {});
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  var out = Object.create(null);
  var keys = Object.keys(raw);
  var start = keys.length > 300 ? keys.length - 300 : 0;
  for (var i = start; i < keys.length; i++) {
    var k = keys[i];
    if (typeof raw[k] === 'string' && raw[k].length > 0 && raw[k].length <= 2000) {
      out[k] = raw[k];
    }
  }
  return out;
}

function loadReadIds() {
  var raw = safeJSON(safeStorageGet('news_read'), []);
  if (!Array.isArray(raw)) return [];
  var out = [];
  var seen = Object.create(null);
  for (var i = 0; i < raw.length && out.length < 400; i++) {
    var v = raw[i];
    if (typeof v === 'string' && v.length > 0 && v.length <= 24 && !seen[v]) {
      seen[v] = true;
      out.push(v);
    }
  }
  return out;
}

function loadMutedSources() {
  var raw = safeJSON(safeStorageGet('news_muted'), []);
  if (!Array.isArray(raw)) return [];
  var out = [];
  var seen = Object.create(null);
  for (var i = 0; i < raw.length && out.length < 40; i++) {
    var v = raw[i];
    if (typeof v === 'string' && v.length > 0 && v.length <= 60 && !seen[v]) {
      seen[v] = true;
      out.push(v);
    }
  }
  return out;
}

function loadWatchlist() {
  var raw = safeJSON(safeStorageGet('news_watchlist'), []);
  if (!Array.isArray(raw)) return [];
  var out = [];
  var seen = Object.create(null);
  for (var i = 0; i < raw.length && out.length < 10; i++) {
    if (typeof raw[i] !== 'string') continue;
    var cleaned = raw[i].replace(/[\r\n\t<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!cleaned) continue;
    var key = cleaned.toLowerCase();
    if (!seen[key]) {
      seen[key] = true;
      out.push(cleaned);
    }
  }
  return out;
}

function loadDedupDigest() {
  return safeStorageGet('news_dedup_digest') === '1';
}

var FEED_CACHE_SCHEMA = '4.6.0';

function loadFeedCache(key) {
  var cached = safeJSON(safeStorageGet(key), null);
  if (!cached || typeof cached !== 'object' || !Array.isArray(cached.items)) return null;
  if (cached.v !== FEED_CACHE_SCHEMA) return null;
  var validItems = cached.items.filter(isValidNewsItem);
  if (!validItems.length) return null;
  return {
    items: validItems,
    ts: typeof cached.ts === 'number' ? cached.ts : 0,
    snapshotTs: typeof cached.snapshotTs === 'number' ? cached.snapshotTs : 0
  };
}

function sanitizeBookmarkEntry(raw) {
  if (!isValidNewsItem(raw)) return null;
  var cleanLink = safeUrl(raw.link);
  var out = {
    id: String(raw.id).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24),
    title: String(raw.title).slice(0, 300),
    link: cleanLink,
    desc: typeof raw.desc === 'string' ? raw.desc.slice(0, 400) : '',
    src: typeof raw.src === 'string' ? raw.src.slice(0, 60) : 'Источник',
    lang: raw.lang === 'en' ? 'en' : 'ru',
    w: (typeof raw.w === 'number' && isFinite(raw.w) && raw.w >= 0.1 && raw.w <= 5) ? raw.w : 1.0,
    date: (typeof raw.date === 'number' && isFinite(raw.date) && raw.date > 0) ? raw.date : Date.now()
  };
  if (!out.id) return null;
  if (typeof raw.titleRu === 'string' && raw.titleRu) out.titleRu = raw.titleRu.slice(0, 300);
  if (typeof raw.descRu === 'string' && raw.descRu) out.descRu = raw.descRu.slice(0, 400);
  if (typeof raw.fullText === 'string' && raw.fullText) out.fullText = raw.fullText.slice(0, 1200);
  if (typeof raw.fullTextRu === 'string' && raw.fullTextRu) out.fullTextRu = raw.fullTextRu.slice(0, 1200);
  if (typeof raw.img === 'string') {
    var safeImg = safeUrl(raw.img);
    if (safeImg !== '#') out.img = safeImg;
  }
  return out;
}

function buildBookmarksExportPayload(bookmarks) {
  var list = Array.isArray(bookmarks) ? bookmarks : [];
  return JSON.stringify({
    app: 'news-ai',
    version: '4.6',
    exportedAt: new Date().toISOString(),
    bookmarks: list.slice(0, 200)
  }, null, 2);
}

function parseBookmarksImport(jsonStr) {
  var parsed = safeJSON(jsonStr, null);
  var arr = null;
  if (Array.isArray(parsed)) arr = parsed;
  else if (parsed && typeof parsed === 'object' && Array.isArray(parsed.bookmarks)) arr = parsed.bookmarks;
  if (!arr) return { ok: false, items: [], error: 'Неверный формат JSON' };

  var clean = [];
  var seen = Object.create(null);
  for (var i = 0; i < arr.length && clean.length < 200; i++) {
    var item = sanitizeBookmarkEntry(arr[i]);
    if (item && !seen[item.id]) {
      seen[item.id] = true;
      clean.push(item);
    }
  }
  return { ok: true, items: clean, error: null };
}
