/**
 * NEWS AI v4.8.0 — Safe Versioned Storage, Offline Pack Meta, Blocklist, Tab Order & Bookmarks
 * Guards every localStorage/sessionStorage call, recovers from corrupted JSON,
 * evicts feed caches and trims news_tr on QuotaExceededError.
 */
'use strict';

var FEED_CACHE_SCHEMA = '4.8.0';

function safeStorageGet(key) {
  try { return localStorage.getItem(key); }
  catch (e) { return null; }
}

function safeSessionGet(key) {
  try { return sessionStorage.getItem(key); }
  catch (e) { return null; }
}

function safeStorageRemove(key) {
  try { localStorage.removeItem(key); }
  catch (e) {}
}

function safeStorageSet(key, valStr) {
  try {
    localStorage.setItem(key, valStr);
    return true;
  } catch (e) {
    try {
      var cats = typeof CATEGORIES !== 'undefined' ? CATEGORIES : ['ALL', 'WORLD', 'TECH', 'ECONOMY', 'SCIENCE', 'GAMES', 'AI', 'SPACE'];
      for (var i = 0; i < cats.length; i++) {
        if (('fc_' + cats[i]) !== key) {
          localStorage.removeItem('fc_' + cats[i]);
        }
      }
      // Trim news_tr on QuotaExceededError before retrying
      if (key !== 'news_tr') {
        var trRaw = safeJSON(localStorage.getItem('news_tr'), null);
        if (trRaw && typeof trRaw === 'object' && !Array.isArray(trRaw)) {
          var trKeys = Object.keys(trRaw);
          if (trKeys.length > 60) {
            var trimmed = Object.create(null);
            for (var ti = trKeys.length - 60; ti < trKeys.length; ti++) {
              trimmed[trKeys[ti]] = trRaw[trKeys[ti]];
            }
            localStorage.setItem('news_tr', JSON.stringify(trimmed));
          } else {
            localStorage.removeItem('news_tr');
          }
        }
      }
      localStorage.setItem(key, valStr);
      return true;
    } catch (e2) {
      return false;
    }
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

function sanitizeTermList(raw, maxItems) {
  if (!Array.isArray(raw)) return [];
  var out = [];
  var seen = Object.create(null);
  for (var i = 0; i < raw.length && out.length < maxItems; i++) {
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

function loadWatchlist() {
  return sanitizeTermList(safeJSON(safeStorageGet('news_watchlist'), []), 10);
}

function loadBlocklist() {
  return sanitizeTermList(safeJSON(safeStorageGet('news_blocklist'), []), 15);
}

function loadTabOrder() {
  var defaultOrder = (typeof CATEGORIES !== 'undefined' && Array.isArray(CATEGORIES))
    ? CATEGORIES.slice()
    : ['ALL', 'WORLD', 'TECH', 'ECONOMY', 'SCIENCE', 'GAMES', 'AI', 'SPACE'];
  var raw = safeJSON(safeStorageGet('news_tab_order'), null);
  if (!Array.isArray(raw) || raw.length !== defaultOrder.length) return defaultOrder;
  var allowed = Object.create(null);
  for (var i = 0; i < defaultOrder.length; i++) allowed[defaultOrder[i]] = true;
  var seen = Object.create(null);
  var out = [];
  for (var j = 0; j < raw.length; j++) {
    var c = raw[j];
    if (typeof c !== 'string' || !allowed[c] || seen[c]) return defaultOrder;
    seen[c] = true;
    out.push(c);
  }
  return out.length === defaultOrder.length ? out : defaultOrder;
}

function loadOfflinePackMeta() {
  var raw = safeJSON(safeStorageGet('news_offline_pack_meta'), null);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  var ts = (typeof raw.ts === 'number' && isFinite(raw.ts) && raw.ts > 0) ? raw.ts : 0;
  var count = (typeof raw.count === 'number' && isFinite(raw.count) && raw.count >= 0) ? Math.floor(raw.count) : 0;
  var cats = (typeof raw.cats === 'number' && isFinite(raw.cats) && raw.cats >= 0) ? Math.floor(raw.cats) : 0;
  if (!ts) return null;
  return { ts: ts, count: count, cats: cats };
}

function loadDedupDigest() {
  var raw = safeStorageGet('news_dedup_digest');
  return raw === null ? true : raw === '1';
}

function loadFeedCache(key) {
  var cached = safeJSON(safeStorageGet(key), null);
  if (!cached || typeof cached !== 'object' || !Array.isArray(cached.items)) return null;
  if (cached.v !== FEED_CACHE_SCHEMA) return null;
  var validItems = [];
  for (var i = 0; i < cached.items.length; i++) {
    var it = cached.items[i];
    if (!isValidNewsItem(it)) continue;
    var norm = Object.assign({}, it, {
      desc: typeof it.desc === 'string' ? it.desc : '',
      src: (typeof it.src === 'string' && it.src) ? it.src : 'Источник',
      date: (typeof it.date === 'number' && isFinite(it.date)) ? it.date : Date.now(),
      w: (typeof it.w === 'number' && isFinite(it.w)) ? it.w : 1.0
    });
    if (norm.img) {
      var safeI = typeof safeImgUrl === 'function' ? safeImgUrl(norm.img) : safeUrl(norm.img);
      if (safeI !== '#') norm.img = safeI;
      else delete norm.img;
    }
    validItems.push(norm);
  }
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
  if (raw.vpnHint) out.vpnHint = true;
  if (typeof raw.clusterCount === 'number' && isFinite(raw.clusterCount) && raw.clusterCount >= 1 && raw.clusterCount <= 20) {
    out.clusterCount = Math.floor(raw.clusterCount);
  }
  if (Array.isArray(raw.alsoSources) && raw.alsoSources.length > 0) {
    var cleanAlso = [];
    for (var a = 0; a < raw.alsoSources.length && cleanAlso.length < 5; a++) {
      if (typeof raw.alsoSources[a] === 'string' && raw.alsoSources[a].trim()) {
        cleanAlso.push(raw.alsoSources[a].trim().slice(0, 60));
      }
    }
    if (cleanAlso.length > 0) out.alsoSources = cleanAlso;
  }
  if (Array.isArray(raw.clusterItems) && raw.clusterItems.length > 0) {
    var cleanCi = [];
    for (var c = 0; c < raw.clusterItems.length && cleanCi.length < 4; c++) {
      var ci = raw.clusterItems[c];
      if (!ci || typeof ci !== 'object') continue;
      var ciSrc = (typeof ci.src === 'string' && ci.src.trim()) ? ci.src.trim().slice(0, 60) : out.src;
      var ciTitle = (typeof ci.title === 'string' && ci.title.trim()) ? ci.title.trim().slice(0, 300) : '';
      if (!ciTitle) continue;
      var ciDate = (typeof ci.date === 'number' && isFinite(ci.date) && ci.date > 0) ? ci.date : out.date;
      cleanCi.push({
        src: ciSrc,
        title: ciTitle,
        date: ciDate,
        link: safeUrl(ci.link)
      });
    }
    if (cleanCi.length > 0) out.clusterItems = cleanCi;
  }
  if (typeof raw.img === 'string') {
    var safeImg = typeof safeImgUrl === 'function' ? safeImgUrl(raw.img) : safeUrl(raw.img);
    if (safeImg !== '#') out.img = safeImg;
  }
  return out;
}

function buildBookmarksExportPayload(bookmarks) {
  var list = Array.isArray(bookmarks) ? bookmarks : [];
  return JSON.stringify({
    app: 'news-ai',
    version: '4.8',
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
