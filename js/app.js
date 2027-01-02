/**
 * NEWS AI v4.8.0 — Application State, Split JSON Loader, Offline Pack, Briefing & Event Wiring
 * Modules: js/icons.js -> js/shared-core.js -> js/core.js -> js/storage.js -> js/ranking.js -> js/ui.js -> js/app.js
 */
'use strict';

function fetchWithTimeout(url, ms) {
  var timeoutMs = ms || 6000;
  if (typeof AbortController === 'undefined') {
    return fetch(url);
  }
  var ctrl = new AbortController();
  var timer = setTimeout(function() {
    try { ctrl.abort(); } catch (e) {}
  }, timeoutMs);
  return fetch(url, { signal: ctrl.signal }).then(function(r) {
    clearTimeout(timer);
    return r;
  }, function(err) {
    clearTimeout(timer);
    throw err;
  });
}

var parsedFs = parseFloat(safeStorageGet('news_fs') || '1');
var savedThemeInit = safeStorageGet('news_theme') || 'dark';
if (!Object.prototype.hasOwnProperty.call(THEME_COLORS, savedThemeInit)) savedThemeInit = 'dark';
var savedDigestPref = safeStorageGet('news_digest_open');

var state = {
  cat: 'ALL',
  sort: 'hot',
  query: '',
  items: [],
  visibleItems: [],
  renderLimit: PAGE_SIZE,
  digestOpen: savedDigestPref === null ? true : savedDigestPref === '1',
  dedupDigest: loadDedupDigest(),
  lastDigestIds: [],
  bookmarks: loadBookmarks(),
  readIds: loadReadIds(),
  hideRead: safeStorageGet('news_hide_read') === '1',
  mutedSources: loadMutedSources(),
  watchlist: loadWatchlist(),
  blocklist: loadBlocklist(),
  tabOrder: loadTabOrder(),
  transCache: loadTransCache(),
  tabScrolls: {},
  scrollRafId: null,
  theme: savedThemeInit,
  fontScale: (!isNaN(parsedFs) && parsedFs >= 0.85 && parsedFs <= 1.35) ? parsedFs : 1,
  deferredPrompt: null,
  userInteractions: 0,
  currency: null,
  ratesHistory: null,
  ratesLoading: false,
  selectedCur: 'usd',
  weather: null,
  weatherUpdatedAt: 0,
  weatherCoords: { lat: 55.76, lon: 37.62, city: 'Москва' },
  weatherTimer: null,
  readerItemId: null,
  readerLang: 'ru',
  readerContextIds: [],
  readerContextIdx: -1,
  pendingReadRerender: false,
  briefingSlides: [],
  briefingIdx: 0,
  offlinePackBusy: false,
  offlinePackSeq: 0,
  pendingSwReload: false,
  globalSearchActive: false,
  globalSearchItems: [],
  globalSearchLoading: false,
  loading: false,
  loadSeq: 0,
  snapshotTs: 0,
  isOffline: (typeof navigator !== 'undefined' && navigator.onLine === false),
  focusedCardIdx: -1,
  waitingWorker: null,
  lastFocusedEl: null
};

var MAX_READ_IDS = 400;
var STALE_SNAPSHOT_MS = 6 * 3600 * 1000;
var WEATHER_REFRESH_MS = 15 * 60 * 1000;
var transSaveTimer = null;

function getCurrentScrollKey() {
  return state.globalSearchActive ? 'global' : (state.cat + ':' + state.sort);
}

function saveCurrentTabScroll() {
  if (typeof window === 'undefined') return;
  state.tabScrolls[getCurrentScrollKey()] = window.pageYOffset || document.documentElement.scrollTop || 0;
}

function restoreTabScroll(key) {
  if (typeof window === 'undefined') return;
  if (state.scrollRafId) {
    cancelAnimationFrame(state.scrollRafId);
    state.scrollRafId = null;
  }
  state.scrollRafId = requestAnimationFrame(function() {
    state.scrollRafId = null;
    var savedY = state.tabScrolls[key];
    window.scrollTo({ top: typeof savedY === 'number' ? savedY : 0, behavior: 'instant' });
  });
}

function isLocalhostHost() {
  if (typeof window === 'undefined' || !window.location) return false;
  var h = window.location.hostname;
  return h === 'localhost' || h === '127.0.0.1';
}

/* ═══ MULTI-TIER TRANSLATION ENGINE ═══ */
function saveTransCache(key, val) {
  if (!key || !val) return;
  state.transCache[key] = val;
  var keys = Object.keys(state.transCache);
  if (keys.length > 300) {
    for (var i = 0; i < keys.length - 240; i++) delete state.transCache[keys[i]];
  }
  clearTimeout(transSaveTimer);
  transSaveTimer = setTimeout(function() {
    safeStorageSet('news_tr', JSON.stringify(state.transCache));
  }, 400);
}

function translateChunk(text) {
  if (!text || !text.trim()) return Promise.resolve(text);
  if (state.transCache[text] && hasRussianText(state.transCache[text])) {
    return Promise.resolve(state.transCache[text]);
  }
  var gtxUrl = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=ru&dt=t&q=' + encodeURIComponent(text);
  return fetchWithTimeout(gtxUrl, 6000)
    .then(function(r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    })
    .then(function(d) {
      if (d && d[0]) {
        var tr = d[0].map(function(x) { return x[0]; }).join('');
        if (hasRussianText(tr)) { saveTransCache(text, tr); return tr; }
      }
      throw new Error('GTX empty');
    })
    .catch(function() {
      var mmUrl = 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(text.slice(0, 450)) + '&langpair=en|ru';
      return fetchWithTimeout(mmUrl, 6000)
        .then(function(r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        })
        .then(function(d) {
          if (d && d.responseData && d.responseData.translatedText) {
            var tr = d.responseData.translatedText;
            if (hasRussianText(tr) && !/MYMEMORY WARNING/i.test(tr)) { saveTransCache(text, tr); return tr; }
          }
          return text;
        })
        .catch(function() { return text; });
    });
}

function translate(text) {
  if (!text || !text.trim()) return Promise.resolve(text);
  if (hasRussianText(text) && !/[a-zA-Z]{5,}/.test(text)) return Promise.resolve(text);
  if (state.transCache[text] && hasRussianText(state.transCache[text])) {
    return Promise.resolve(state.transCache[text]);
  }
  if (text.length > 380) {
    var parts = splitSentences(text);
    var chunks = [];
    var curr = '';
    for (var i = 0; i < parts.length; i++) {
      if ((curr + ' ' + parts[i]).length > 320) {
        if (curr) chunks.push(curr);
        curr = parts[i];
      } else {
        curr = curr ? (curr + ' ' + parts[i]) : parts[i];
      }
    }
    if (curr) chunks.push(curr);
    return Promise.all(chunks.map(translateChunk)).then(function(resParts) {
      var combined = resParts.join(' ');
      if (hasRussianText(combined)) saveTransCache(text, combined);
      return combined;
    });
  }
  return translateChunk(text);
}

function autoTranslateItems(items, reqSeq) {
  if (!items || !items.length) return;
  var seq = typeof reqSeq === 'number' ? reqSeq : state.loadSeq;
  var enItems = items.filter(function(it) {
    var isForeign = (it.lang === 'en' || !hasRussianText(it.title));
    return isForeign && !hasRussianText(it.titleRu);
  });
  if (!enItems.length) return;

  function processBatch(startIdx) {
    if (seq !== state.loadSeq || startIdx >= enItems.length) return;
    var batch = enItems.slice(startIdx, startIdx + 3);
    Promise.all(batch.map(function(it) {
      return Promise.all([
        translate(it.title),
        translate(it.desc),
        it.fullText ? translate(it.fullText) : Promise.resolve(null)
      ]).then(function(results) {
        if (seq !== state.loadSeq) return;
        if (hasRussianText(results[0])) it.titleRu = results[0];
        if (hasRussianText(results[1])) it.descRu = results[1];
        if (results[2] && hasRussianText(results[2])) it.fullTextRu = results[2];
        else if (it.descRu) it.fullTextRu = it.fullTextRu || it.descRu;

        var card = document.getElementById(safeIdAttr(it.id));
        if (card) {
          var tEl = card.querySelector('.card-title');
          var dEl = card.querySelector('.card-desc');
          var bEl = card.querySelector('.badge-lang, .badge-translated');
          if (tEl && it.titleRu) {
            var cb = detectAndCleanClickbait(it.titleRu, it.descRu || it.desc);
            tEl.textContent = cb.cleanTitle;
          }
          if (dEl && it.descRu) dEl.textContent = it.descRu;
          if (bEl) { bEl.className = 'badge badge-translated'; bEl.textContent = 'RU Перевод'; }
        }
      });
    })).then(function() {
      if (seq !== state.loadSeq) return;
      setTimeout(function() { processBatch(startIdx + 3); }, 150);
    });
  }
  processBatch(0);
}

/* ═══ READ TRACKING, SOURCE MUTING, WATCHLIST, BLOCKLIST & TAB ORDER ═══ */
function isRead(id) {
  return Boolean(id && state.readIds.indexOf(id) >= 0);
}

function markAsRead(id, skipRender, deferRender) {
  if (!id || typeof id !== 'string' || id.length > 24) return;
  var idx = state.readIds.indexOf(id);
  if (idx >= 0) state.readIds.splice(idx, 1);
  state.readIds.unshift(id);
  if (state.readIds.length > MAX_READ_IDS) state.readIds.length = MAX_READ_IDS;
  safeStorageSet('news_read', JSON.stringify(state.readIds));
  updateReadControlsUI();

  if (skipRender) return;
  if (state.hideRead && state.sort !== 'bookmarks') {
    if (deferRender) setTimeout(renderFeed, 60);
    else renderFeed();
  } else {
    applyReadCardVisual(id);
  }
}

function toggleHideRead() {
  vibe(12);
  state.hideRead = !state.hideRead;
  safeStorageSet('news_hide_read', state.hideRead ? '1' : '0');
  updateReadControlsUI();
  renderFeed();
  showToast(state.hideRead ? 'Прочитанные новости скрыты' : 'Показаны все новости');
}

function clearReadHistory() {
  vibe(14);
  state.readIds = [];
  safeStorageSet('news_read', '[]');
  updateReadControlsUI();
  renderFeed();
  showToast('История прочитанного очищена');
}

function isMutedSource(src) {
  return Boolean(src && state.mutedSources.indexOf(src) >= 0);
}

function getAllKnownSources() {
  var list = [];
  var seen = Object.create(null);
  for (var cat in FEEDS) {
    if (!Object.prototype.hasOwnProperty.call(FEEDS, cat)) continue;
    var arr = FEEDS[cat];
    for (var i = 0; i < arr.length; i++) {
      var name = arr[i].name;
      if (name && !seen[name]) { seen[name] = true; list.push(name); }
    }
  }
  for (var j = 0; j < state.items.length; j++) {
    var s = state.items[j].src;
    if (s && !seen[s]) { seen[s] = true; list.push(s); }
  }
  return list;
}

function toggleMuteSource(src) {
  if (!src || typeof src !== 'string') return;
  vibe(10);
  var idx = state.mutedSources.indexOf(src);
  if (idx >= 0) state.mutedSources.splice(idx, 1);
  else if (state.mutedSources.length < 40) state.mutedSources.push(src);
  safeStorageSet('news_muted', JSON.stringify(state.mutedSources));
  renderSourceChips();
  renderFeed();
}

function resetMutedSources() {
  vibe(12);
  state.mutedSources = [];
  safeStorageSet('news_muted', '[]');
  renderSourceChips();
  renderFeed();
  showToast('Все источники показаны');
}

function resetFeedFilters() {
  vibe(12);
  if (state.hideRead) {
    state.hideRead = false;
    safeStorageSet('news_hide_read', '0');
    updateReadControlsUI();
  }
  if (state.mutedSources.length > 0) {
    state.mutedSources = [];
    safeStorageSet('news_muted', '[]');
    renderSourceChips();
  }
  if (state.blocklist.length > 0) {
    state.blocklist = [];
    safeStorageSet('news_blocklist', '[]');
    renderBlocklistChips();
  }
  renderFeed();
  showToast('Фильтры ленты сброшены');
}

function toggleDedupDigest() {
  vibe(12);
  state.dedupDigest = !state.dedupDigest;
  safeStorageSet('news_dedup_digest', state.dedupDigest ? '1' : '0');
  updateReadControlsUI();
  renderFeed();
  showToast(state.dedupDigest ? 'Топ-5 скрыт из основной ленты' : 'Топ-5 отображается и в ленте');
}

function addWatchlistTerm(term) {
  var cleaned = String(term || '').replace(/[\r\n\t<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!cleaned) return false;
  if (state.watchlist.length >= 10) {
    showToast('Максимум 10 тем');
    return false;
  }
  var lower = cleaned.toLowerCase();
  for (var i = 0; i < state.watchlist.length; i++) {
    if (state.watchlist[i].toLowerCase() === lower) {
      showToast('Тема уже добавлена');
      return false;
    }
  }
  vibe(10);
  state.watchlist.push(cleaned);
  var saved = safeStorageSet('news_watchlist', JSON.stringify(state.watchlist));
  renderWatchlistChips();
  renderFeed();
  showToast(saved ? ('Тема добавлена: ' + cleaned) : 'Недостаточно памяти для сохранения');
  return true;
}

function removeWatchlistTerm(term) {
  var lower = String(term || '').trim().toLowerCase();
  if (!lower) return;
  vibe(10);
  state.watchlist = state.watchlist.filter(function(t) { return t.toLowerCase() !== lower; });
  safeStorageSet('news_watchlist', JSON.stringify(state.watchlist));
  renderWatchlistChips();
  renderFeed();
}

function addBlocklistTerm(term) {
  var cleaned = String(term || '').replace(/[\r\n\t<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!cleaned) return false;
  if (state.blocklist.length >= 15) {
    showToast('Максимум 15 минус-слов');
    return false;
  }
  var lower = cleaned.toLowerCase();
  for (var i = 0; i < state.blocklist.length; i++) {
    if (state.blocklist[i].toLowerCase() === lower) {
      showToast('Минус-слово уже добавлено');
      return false;
    }
  }
  vibe(10);
  state.blocklist.push(cleaned);
  var saved = safeStorageSet('news_blocklist', JSON.stringify(state.blocklist));
  renderBlocklistChips();
  renderFeed();
  showToast(saved ? ('Скрыта тема: ' + cleaned) : 'Недостаточно памяти для сохранения');
  return true;
}

function removeBlocklistTerm(term) {
  var lower = String(term || '').trim().toLowerCase();
  if (!lower) return;
  vibe(10);
  state.blocklist = state.blocklist.filter(function(t) { return t.toLowerCase() !== lower; });
  safeStorageSet('news_blocklist', JSON.stringify(state.blocklist));
  renderBlocklistChips();
  renderFeed();
}

function moveTabOrder(cat, delta) {
  if (!Array.isArray(state.tabOrder)) return false;
  var idx = state.tabOrder.indexOf(cat);
  if (idx < 0) return false;
  var nextIdx = idx + Number(delta || 0);
  if (nextIdx < 0 || nextIdx >= state.tabOrder.length) return false;
  vibe(10);
  var copy = state.tabOrder.slice();
  var tmp = copy[idx];
  copy[idx] = copy[nextIdx];
  copy[nextIdx] = tmp;
  state.tabOrder = copy;
  safeStorageSet('news_tab_order', JSON.stringify(state.tabOrder));
  applyTabOrder();
  renderTabOrderSettings();
  return true;
}

function resetTabOrder() {
  vibe(12);
  state.tabOrder = (typeof CATEGORIES !== 'undefined' && Array.isArray(CATEGORIES))
    ? CATEGORIES.slice()
    : ['ALL', 'WORLD', 'TECH', 'ECONOMY', 'SCIENCE', 'GAMES', 'AI', 'SPACE'];
  safeStorageSet('news_tab_order', JSON.stringify(state.tabOrder));
  applyTabOrder();
  renderTabOrderSettings();
  showToast('Порядок рубрик сброшен');
}

/* ═══ ONE-TAP OFFLINE PACK DOWNLOAD & DELETE ═══ */
function getOfflinePackStats() {
  var cats = Array.isArray(CATEGORIES) ? CATEGORIES : ['ALL', 'WORLD', 'TECH', 'ECONOMY', 'SCIENCE', 'GAMES', 'AI', 'SPACE'];
  var catsCount = 0;
  var itemCount = 0;
  for (var i = 0; i < cats.length; i++) {
    var cached = loadFeedCache('fc_' + cats[i]);
    if (cached && Array.isArray(cached.items) && cached.items.length > 0) {
      catsCount++;
      itemCount += cached.items.length;
    }
  }
  return { catsCount: catsCount, itemCount: itemCount, meta: loadOfflinePackMeta() };
}

function putJsonInCacheStorage(pathStr, payloadObj) {
  if (typeof caches === 'undefined' || !caches.open || typeof Request === 'undefined' || typeof Response === 'undefined') {
    return Promise.resolve();
  }
  var cacheName = 'news-ai-v' + FEED_CACHE_SCHEMA;
  return caches.open(cacheName).then(function(cache) {
    var req = new Request(pathStr);
    var res = new Response(JSON.stringify(payloadObj), {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    });
    return cache.put(req, res);
  }).catch(function() {});
}

function downloadOfflinePack() {
  if (state.offlinePackBusy) return Promise.resolve(false);
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    showToast('Нет подключения к сети');
    return Promise.resolve(false);
  }
  vibe(14);
  state.offlinePackBusy = true;
  var reqSeq = ++state.offlinePackSeq;
  var btnDl = document.getElementById('btn-offline-pack-download');
  function resetOfflineBtn() {
    if (reqSeq !== state.offlinePackSeq) return;
    state.offlinePackBusy = false;
    if (btnDl) {
      btnDl.disabled = false;
      btnDl.innerHTML = uiIcon('download') + ' Скачать все рубрики';
    }
    updateOfflinePackUI();
  }
  if (btnDl) {
    btnDl.disabled = true;
    btnDl.innerHTML = uiIcon('loader', 'ui-ic-spin') + ' Загрузка…';
  }
  var cats = Array.isArray(CATEGORIES) ? CATEGORIES : ['ALL', 'WORLD', 'TECH', 'ECONOMY', 'SCIENCE', 'GAMES', 'AI', 'SPACE'];
  var qSuffix = '?t=' + Date.now();

  var metaReq = fetchWithTimeout('./data/meta.json' + qSuffix, 7000)
    .then(function(r) { return r.ok ? r.json() : null; })
    .catch(function() { return null; });

  var catReqs = cats.map(function(cat) {
    return fetchWithTimeout('./data/' + cat + '.json' + qSuffix, 7000)
      .then(function(r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function(d) { return { cat: cat, data: d }; })
      .catch(function() { return { cat: cat, data: null }; });
  });

  return Promise.all([metaReq].concat(catReqs)).then(function(results) {
    if (reqSeq !== state.offlinePackSeq) return { cancelled: true, okCats: 0, totalItems: 0, cacheWrites: [] };
    var meta = results[0];
    var catResults = results.slice(1);
    var totalItems = 0;
    var okCats = 0;
    var cacheWrites = [];

    if (meta) {
      if (meta.rates) applySnapshotRates(meta.rates);
      if (meta.weather && !state.weather) applyWeatherObject(meta.weather);
      if (typeof meta.ts === 'number') state.snapshotTs = meta.ts;
      cacheWrites.push(putJsonInCacheStorage('./data/meta.json', meta));
    }

    for (var i = 0; i < catResults.length; i++) {
      var entry = catResults[i];
      if (entry.data && Array.isArray(entry.data.items) && entry.data.items.length > 0) {
        var snapTs = (typeof entry.data.ts === 'number') ? entry.data.ts : (state.snapshotTs || Date.now());
        safeStorageSet('fc_' + entry.cat, JSON.stringify({
          v: FEED_CACHE_SCHEMA,
          items: entry.data.items,
          ts: Date.now(),
          snapshotTs: snapTs
        }));
        cacheWrites.push(putJsonInCacheStorage('./data/' + entry.cat + '.json', entry.data));
        okCats++;
        totalItems += entry.data.items.length;
      }
    }

    if (okCats === 0 && isLocalhostHost()) {
      return fetchWithTimeout('./data/sample.json' + qSuffix, 5000)
        .then(function(r) { return r.ok ? r.json() : null; })
        .then(function(sample) {
          if (reqSeq !== state.offlinePackSeq) return { cancelled: true, okCats: 0, totalItems: 0, cacheWrites: [] };
          if (sample && sample.data) {
            var sTs = typeof sample.ts === 'number' ? sample.ts : Date.now();
            for (var cIdx = 0; cIdx < cats.length; cIdx++) {
              var sCat = cats[cIdx];
              var sItems = Array.isArray(sample.data[sCat]) ? sample.data[sCat] : [];
              if (sItems.length > 0) {
                safeStorageSet('fc_' + sCat, JSON.stringify({ v: FEED_CACHE_SCHEMA, items: sItems, ts: Date.now(), snapshotTs: sTs }));
                okCats++;
                totalItems += sItems.length;
              }
            }
          }
          return { okCats: okCats, totalItems: totalItems, cacheWrites: cacheWrites };
        })
        .catch(function() { return { okCats: okCats, totalItems: totalItems, cacheWrites: cacheWrites }; });
    }
    return { okCats: okCats, totalItems: totalItems, cacheWrites: cacheWrites };
  }).then(function(summary) {
    if (summary.cancelled || reqSeq !== state.offlinePackSeq) {
      resetOfflineBtn();
      return false;
    }
    return Promise.all(summary.cacheWrites).then(function() {
      if (reqSeq !== state.offlinePackSeq) {
        resetOfflineBtn();
        return false;
      }
      if (summary.okCats > 0) {
        safeStorageSet('news_offline_pack_meta', JSON.stringify({
          ts: Date.now(),
          count: summary.totalItems,
          cats: summary.okCats
        }));
        showToast('Офлайн-пакет скачан: ' + summary.totalItems + ' статей');
      } else {
        showToast('Не удалось скачать рубрики');
      }
      resetOfflineBtn();
      return summary.okCats > 0;
    });
  }).catch(function() {
    resetOfflineBtn();
    if (reqSeq !== state.offlinePackSeq) return false;
    showToast('Ошибка загрузки офлайн-пакета');
    return false;
  });
}

function clearOfflinePack() {
  ++state.offlinePackSeq;
  state.offlinePackBusy = false;
  var btnDl = document.getElementById('btn-offline-pack-download');
  if (btnDl) {
    btnDl.disabled = false;
    btnDl.innerHTML = uiIcon('download') + ' Скачать все рубрики';
  }
  vibe(14);
  var cats = Array.isArray(CATEGORIES) ? CATEGORIES : ['ALL', 'WORLD', 'TECH', 'ECONOMY', 'SCIENCE', 'GAMES', 'AI', 'SPACE'];
  for (var i = 0; i < cats.length; i++) {
    safeStorageRemove('fc_' + cats[i]);
  }
  safeStorageRemove('news_offline_pack_meta');

  var tasks = [];
  if (typeof caches !== 'undefined' && caches.keys) {
    tasks.push(
      caches.keys().then(function(names) {
        return Promise.all(
          names.filter(function(n) { return n.indexOf('news-ai-') === 0; }).map(function(n) {
            return caches.open(n).then(function(cache) {
              return cache.keys().then(function(reqs) {
                return Promise.all(
                  reqs.filter(function(req) {
                    try {
                      var u = new URL(req.url);
                      return /\/data\/[^/]+\.json$/i.test(u.pathname) || u.hostname === 'api.open-meteo.com';
                    } catch (e) { return false; }
                  }).map(function(req) { return cache.delete(req); })
                );
              });
            });
          })
        );
      }).catch(function() {})
    );
  }

  if (typeof navigator !== 'undefined' && navigator.serviceWorker && navigator.serviceWorker.controller) {
    tasks.push(new Promise(function(resolve) {
      try {
        if (typeof MessageChannel !== 'undefined') {
          var mc = new MessageChannel();
          var done = false;
          var timer = setTimeout(function() { if (!done) { done = true; resolve(); } }, 500);
          mc.port1.onmessage = function() {
            if (!done) { done = true; clearTimeout(timer); resolve(); }
          };
          navigator.serviceWorker.controller.postMessage('CLEAR_OFFLINE_DATA', [mc.port2]);
        } else {
          navigator.serviceWorker.controller.postMessage('CLEAR_OFFLINE_DATA');
          resolve();
        }
      } catch (e) {
        resolve();
      }
    }));
  }

  return Promise.all(tasks).then(function() {
    if (state.isOffline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      state.snapshotTs = 0;
    }
    updateNetStatusBanner();
    updateOfflinePackUI();
    showToast('Офлайн-статьи удалены');
    return true;
  });
}

/* ═══ SMART BRIEFING (8-CATEGORY 60s DIGEST) ═══ */
function openBriefingModal() {
  vibe(14);
  var order = Array.isArray(state.tabOrder) && state.tabOrder.length
    ? state.tabOrder
    : (Array.isArray(CATEGORIES) ? CATEGORIES : ['ALL', 'WORLD', 'TECH', 'ECONOMY', 'SCIENCE', 'GAMES', 'AI', 'SPACE']);
  var qSuffix = '?t=' + Math.floor(Date.now() / 300000);

  function pickBestForCat(cat, list) {
    if (!Array.isArray(list) || !list.length) return null;
    var filtered = list.filter(function(it) {
      return isValidNewsItem(it) &&
        !isMutedSource(it.src) &&
        !(typeof matchesBlocklist === 'function' && matchesBlocklist(it));
    });
    if (!filtered.length) return null;
    var ranked = typeof rankAndDiversify === 'function' ? rankAndDiversify(filtered, cat) : filtered;
    return ranked[0] || null;
  }

  Promise.all(order.map(function(cat) {
    var cached = loadFeedCache('fc_' + cat);
    if (cached && cached.items && cached.items.length > 0) {
      return Promise.resolve({ cat: cat, items: cached.items });
    }
    if (cat === state.cat && Array.isArray(state.items) && state.items.length > 0) {
      return Promise.resolve({ cat: cat, items: state.items });
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return Promise.resolve({ cat: cat, items: [] });
    }
    return fetchWithTimeout('./data/' + cat + '.json' + qSuffix, 6000)
      .then(function(r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function(d) {
        var items = (d && Array.isArray(d.items)) ? d.items : [];
        if (items.length > 0) {
          var snapTs = (typeof d.ts === 'number') ? d.ts : (state.snapshotTs || Date.now());
          safeStorageSet('fc_' + cat, JSON.stringify({ v: FEED_CACHE_SCHEMA, items: items, ts: Date.now(), snapshotTs: snapTs }));
        }
        return { cat: cat, items: items };
      })
      .catch(function() {
        return { cat: cat, items: [] };
      });
  })).then(function(results) {
    var slides = [];
    var usedIds = Object.create(null);
    for (var i = 0; i < results.length; i++) {
      var res = results[i];
      var best = pickBestForCat(res.cat, res.items);
      if (best) {
        // Avoid identical article across ALL and another category if a runner-up exists
        if (usedIds[best.id] && res.items.length > 1) {
          var altList = res.items.filter(function(x) { return !usedIds[x.id]; });
          var alt = pickBestForCat(res.cat, altList);
          if (alt) best = alt;
        }
        usedIds[best.id] = true;
        slides.push({ cat: res.cat, item: best });
      }
    }
    state.briefingSlides = slides;
    state.briefingIdx = 0;
    renderBriefingModal();
    openModal('briefing-modal');
  });
}

function navigateBriefing(delta) {
  var slides = Array.isArray(state.briefingSlides) ? state.briefingSlides : [];
  if (!slides.length) return;
  var nextIdx = (state.briefingIdx || 0) + delta;
  if (nextIdx < 0 || nextIdx >= slides.length) return;
  vibe(10);
  state.briefingIdx = nextIdx;
  renderBriefingModal();
}

/* ═══ SPLIT JSON FEED LOADER (data/meta.json + data/<CAT>.json with latest.json & localhost sample.json fallback) ═══ */
function syncWidgetsFallback() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  var stale = !state.snapshotTs || (Date.now() - state.snapshotTs > 2 * 3600 * 1000);
  if (!state.currency || stale) loadCurrency();
  if (!state.weather || stale) loadWeather(false);
}

function fetchSnapshotMeta(qSuffix) {
  return fetchWithTimeout('./data/meta.json' + qSuffix, 6000)
    .then(function(r) {
      if (!r.ok) throw new Error('meta HTTP ' + r.status);
      return r.json();
    })
    .then(function(meta) {
      if (meta && meta.rates) applySnapshotRates(meta.rates);
      if (meta && meta.weather && !state.weather) applyWeatherObject(meta.weather);
      if (meta && typeof meta.ts === 'number') state.snapshotTs = meta.ts;
      return meta;
    })
    .catch(function() { return null; });
}

function applyLoadedItems(cat, items, snapTs, reqSeq, rb) {
  if (reqSeq !== state.loadSeq) return;
  state.snapshotTs = snapTs || Date.now();
  state.isOffline = false;
  state.items = items.filter(isValidNewsItem);
  state.loading = false;
  if (rb) rb.classList.remove('spinning');
  updateNetStatusBanner();
  renderSourceChips();
  renderFeed();
  restoreTabScroll(cat + ':' + state.sort);
  autoTranslateItems(state.items, reqSeq);
}

function handleFeedFailure(cat, key, reqSeq, rb, needMeta) {
  if (reqSeq !== state.loadSeq) return;
  var stale = loadFeedCache(key);
  if (stale) {
    state.items = stale.items;
    state.snapshotTs = stale.snapshotTs || stale.ts || 0;
    state.isOffline = true;
    updateNetStatusBanner();
    renderSourceChips();
    renderFeed();
    showToast('Офлайн-режим: показан сохранённый кэш');
  } else {
    state.items = [];
    state.isOffline = true;
    updateNetStatusBanner();
    var feed = document.getElementById('news-feed');
    if (feed) {
      feed.innerHTML = '<div class="empty"><div class="empty-icon">' + uiIcon('wifi-off', 'ui-ic-lg') + '</div><div class="empty-title">Не удалось загрузить ленту</div><p class="empty-sub">Проверьте подключение к сети</p><button type="button" class="btn-primary" data-action="retry">Повторить</button></div>';
    }
    updateCount('Офлайн');
  }
  state.loading = false;
  if (rb) rb.classList.remove('spinning');
  if (needMeta) syncWidgetsFallback();
}

function loadFeed(cat, force, skipSaveScroll) {
  var prevScrollKey = getCurrentScrollKey();
  var prevCat = state.cat;
  cat = (cat && Object.prototype.hasOwnProperty.call(FEEDS, cat)) ? cat : (state.cat || 'ALL');
  vibe(10);

  if (!skipSaveScroll && typeof window !== 'undefined') {
    state.tabScrolls[prevScrollKey] = window.pageYOffset || document.documentElement.scrollTop || 0;
  }
  if (force) {
    delete state.tabScrolls[cat + ':hot'];
    delete state.tabScrolls[cat + ':latest'];
  }
  if (cat !== prevCat) {
    state.items = [];
  }

  state.cat = cat;
  state.globalSearchActive = false;
  state.globalSearchItems = [];
  state.globalSearchLoading = false;
  state.renderLimit = PAGE_SIZE;
  state.focusedCardIdx = -1;

  var tabs = document.querySelectorAll('.tab');
  for (var i = 0; i < tabs.length; i++) {
    var isActiveTab = (tabs[i].getAttribute('data-cat') === cat);
    tabs[i].classList.toggle('active', isActiveTab);
    tabs[i].setAttribute('aria-pressed', isActiveTab ? 'true' : 'false');
  }

  var reqSeq = ++state.loadSeq;
  state.loading = true;
  var rb = document.getElementById('btn-refresh');
  if (rb) rb.classList.add('spinning');

  var key = 'fc_' + cat;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    var offlineCached = loadFeedCache(key);
    state.loading = false;
    state.isOffline = true;
    if (rb) rb.classList.remove('spinning');
    if (offlineCached) {
      state.items = offlineCached.items;
      state.snapshotTs = offlineCached.snapshotTs || offlineCached.ts || 0;
      updateNetStatusBanner();
      renderSourceChips();
      renderFeed();
      restoreTabScroll(cat + ':' + state.sort);
      showToast('Офлайн-режим: показан сохранённый кэш');
    } else {
      state.items = [];
      updateNetStatusBanner();
      var feedEl = document.getElementById('news-feed');
      if (feedEl) {
        feedEl.innerHTML = '<div class="empty"><div class="empty-icon">' + uiIcon('wifi-off', 'ui-ic-lg') + '</div><div class="empty-title">Нет подключения к сети</div><p class="empty-sub">Сохранённый кэш для этой рубрики отсутствует</p><button type="button" class="btn-primary" data-action="retry">Повторить</button></div>';
      }
      updateCount('Офлайн');
    }
    return;
  }

  if (!force) {
    var cached = loadFeedCache(key);
    if (cached && Date.now() - cached.ts < 480000) {
      applyLoadedItems(cat, cached.items, cached.snapshotTs || cached.ts, reqSeq, rb);
      if (!state.currency || !state.weather) {
        fetchSnapshotMeta('?t=' + Math.floor(Date.now() / 300000)).then(syncWidgetsFallback);
      }
      return;
    }
  }

  showSkeletons();
  var qSuffix = '?t=' + (force ? Date.now() : Math.floor(Date.now() / 300000));

  var needMeta = (!state.currency || !state.weather || force);
  var metaPromise = needMeta ? fetchSnapshotMeta(qSuffix) : Promise.resolve(null);
  var catPromise = fetchWithTimeout('./data/' + cat + '.json' + qSuffix, 7000)
    .then(function(r) {
      if (!r.ok) throw new Error('cat HTTP ' + r.status);
      return r.json();
    });

  Promise.all([catPromise, metaPromise])
    .then(function(res) {
      var d = res[0];
      if (!d || !Array.isArray(d.items) || !d.items.length) throw new Error('Empty split category');
      var snapTs = (typeof d.ts === 'number') ? d.ts : (state.snapshotTs || Date.now());
      safeStorageSet(key, JSON.stringify({ v: FEED_CACHE_SCHEMA, items: d.items, ts: Date.now(), snapshotTs: snapTs }));
      applyLoadedItems(cat, d.items, snapTs, reqSeq, rb);
      if (needMeta) syncWidgetsFallback();
    })
    .catch(function() {
      // Seamless fallback to combined data/latest.json
      fetchWithTimeout('./data/latest.json' + qSuffix, 7000)
        .then(function(r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        })
        .then(function(d) {
          if (d.rates) applySnapshotRates(d.rates);
          if (d.weather && !state.weather) applyWeatherObject(d.weather);
          var snapTs = (d && typeof d.ts === 'number') ? d.ts : Date.now();
          if (d && typeof d.ts === 'number') state.snapshotTs = d.ts;
          if (needMeta) syncWidgetsFallback();
          if (d && d.data) {
            for (var k in d.data) {
              if (Object.prototype.hasOwnProperty.call(d.data, k) && Array.isArray(d.data[k])) {
                safeStorageSet('fc_' + k, JSON.stringify({ v: FEED_CACHE_SCHEMA, items: d.data[k], ts: Date.now(), snapshotTs: snapTs }));
              }
            }
          }
          if (reqSeq !== state.loadSeq) return;
          if (d && d.data && Array.isArray(d.data[cat]) && d.data[cat].length > 0) {
            applyLoadedItems(cat, d.data[cat], snapTs, reqSeq, rb);
            return;
          }
          throw new Error('Empty snapshot category');
        })
        .catch(function() {
          if (isLocalhostHost()) {
            fetchWithTimeout('./data/sample.json' + qSuffix, 5000)
              .then(function(r) {
                if (!r.ok) throw new Error('sample HTTP ' + r.status);
                return r.json();
              })
              .then(function(sample) {
                if (reqSeq !== state.loadSeq) return;
                if (sample.rates) applySnapshotRates(sample.rates);
                if (sample.weather && !state.weather) applyWeatherObject(sample.weather);
                var sTs = (sample && typeof sample.ts === 'number') ? sample.ts : Date.now();
                if (sample && sample.data && Array.isArray(sample.data[cat]) && sample.data[cat].length > 0) {
                  applyLoadedItems(cat, sample.data[cat], sTs, reqSeq, rb);
                  return;
                }
                throw new Error('Empty sample category');
              })
              .catch(function() {
                handleFeedFailure(cat, key, reqSeq, rb, needMeta);
              });
          } else {
            handleFeedFailure(cat, key, reqSeq, rb, needMeta);
          }
        });
    });
}

function searchAllCategories() {
  vibe(12);
  if (state.globalSearchActive) {
    saveCurrentTabScroll();
    state.globalSearchActive = false;
    state.globalSearchItems = [];
    state.renderLimit = PAGE_SIZE;
    updateSearchAllButton();
    renderFeed();
    restoreTabScroll(state.cat + ':' + state.sort);
    return;
  }
  if (state.globalSearchLoading) return;
  saveCurrentTabScroll();
  var reqSeq = ++state.loadSeq;
  state.globalSearchLoading = true;
  updateSearchAllButton();

  var qSuffix = '?t=' + Math.floor(Date.now() / 300000);
  var cats = Array.isArray(CATEGORIES) ? CATEGORIES : ['ALL', 'WORLD', 'TECH', 'ECONOMY', 'SCIENCE', 'GAMES', 'AI', 'SPACE'];

  Promise.all(cats.map(function(cat) {
    var key = 'fc_' + cat;
    var cached = loadFeedCache(key);
    if (cached && Date.now() - cached.ts < 480000) {
      return Promise.resolve({ cat: cat, items: cached.items });
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return Promise.resolve({ cat: cat, items: cached ? cached.items : [] });
    }
    return fetchWithTimeout('./data/' + cat + '.json' + qSuffix, 6000)
      .then(function(r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function(d) {
        var list = (d && Array.isArray(d.items)) ? d.items : [];
        if (list.length) {
          var snapTs = (typeof d.ts === 'number') ? d.ts : (state.snapshotTs || Date.now());
          safeStorageSet(key, JSON.stringify({ v: FEED_CACHE_SCHEMA, items: list, ts: Date.now(), snapshotTs: snapTs }));
        }
        return { cat: cat, items: list };
      })
      .catch(function() {
        var stale = loadFeedCache(key);
        return { cat: cat, items: stale ? stale.items : [] };
      });
  })).then(function(results) {
    if (reqSeq !== state.loadSeq || !state.query.trim() || state.sort === 'bookmarks') {
      state.globalSearchLoading = false;
      updateSearchAllButton();
      return;
    }
    var merged = [];
    var seenIds = Object.create(null);
    var seenLinks = Object.create(null);
    for (var i = 0; i < results.length; i++) {
      var cat = results[i].cat;
      var items = results[i].items || [];
      for (var j = 0; j < items.length; j++) {
        var raw = items[j];
        if (!isValidNewsItem(raw)) continue;
        if (seenIds[raw.id] || (raw.link && seenLinks[raw.link])) continue;
        seenIds[raw.id] = true;
        if (raw.link) seenLinks[raw.link] = true;
        var clone = Object.assign({}, raw);
        clone._cat = cat;
        merged.push(clone);
      }
    }
    state.globalSearchItems = merged;
    state.globalSearchActive = true;
    state.globalSearchLoading = false;
    state.renderLimit = PAGE_SIZE;
    updateSearchAllButton();
    renderFeed();
    restoreTabScroll('global');
  }).catch(function() {
    state.globalSearchLoading = false;
    updateSearchAllButton();
    if (reqSeq !== state.loadSeq || !state.query.trim() || state.sort === 'bookmarks') return;
    showToast('Не удалось выполнить поиск по рубрикам');
  });
}

/* ═══ ITEM LOOKUP, BOOKMARKS, EXPORT/IMPORT & SHARE ═══ */
function findItem(id) {
  for (var i = 0; i < state.items.length; i++) {
    if (state.items[i].id === id) return state.items[i];
  }
  for (var k = 0; k < state.globalSearchItems.length; k++) {
    if (state.globalSearchItems[k].id === id) return state.globalSearchItems[k];
  }
  for (var j = 0; j < state.bookmarks.length; j++) {
    if (state.bookmarks[j].id === id) return state.bookmarks[j];
  }
  if (Array.isArray(state.briefingSlides)) {
    for (var b = 0; b < state.briefingSlides.length; b++) {
      if (state.briefingSlides[b].item && state.briefingSlides[b].item.id === id) {
        return state.briefingSlides[b].item;
      }
    }
  }
  return null;
}

function isBookmarked(id) {
  for (var i = 0; i < state.bookmarks.length; i++) {
    if (state.bookmarks[i].id === id) return true;
  }
  return false;
}

function toggleBm(id) {
  vibe(18);
  var it = findItem(id);
  if (!it) return;
  var idx = -1;
  for (var i = 0; i < state.bookmarks.length; i++) {
    if (state.bookmarks[i].id === id) { idx = i; break; }
  }
  var nowBm = false;
  if (idx >= 0) {
    state.bookmarks.splice(idx, 1);
  } else {
    var cleanBm = (typeof sanitizeBookmarkEntry === 'function' ? sanitizeBookmarkEntry(it) : null) || it;
    state.bookmarks.unshift(cleanBm);
    if (state.bookmarks.length > 200) state.bookmarks.length = 200;
    nowBm = true;
  }
  var saved = safeStorageSet('news_bm', JSON.stringify(state.bookmarks));
  if (!saved && nowBm) {
    showToast('Недостаточно памяти для сохранения закладки');
  } else {
    showToast(nowBm ? 'Сохранено в закладки' : 'Удалено из закладок');
  }
  if (state.sort === 'bookmarks') {
    renderFeed();
  } else {
    var bmBtn = document.querySelector('#' + safeIdAttr(id) + ' [data-action="bookmark"]');
    if (bmBtn) {
      bmBtn.classList.toggle('active', nowBm);
      bmBtn.setAttribute('aria-pressed', nowBm ? 'true' : 'false');
      bmBtn.innerHTML = uiIcon('bookmark', nowBm ? 'ui-ic-fill' : '') + (nowBm ? ' Сохранено' : ' В закладки');
    }
  }
  if (state.readerItemId === id) {
    var rBmBtn = document.querySelector('#reader-actions [data-reader-action="bookmark"]');
    if (rBmBtn) {
      rBmBtn.classList.toggle('active', nowBm);
      rBmBtn.setAttribute('aria-pressed', nowBm ? 'true' : 'false');
      rBmBtn.innerHTML = uiIcon('bookmark', nowBm ? 'ui-ic-fill' : '') + (nowBm ? ' Сохранено' : ' В закладки');
    }
  }
  var bmModal = document.getElementById('briefing-modal');
  if (bmModal && bmModal.classList.contains('open')) renderBriefingModal();
}

function exportBookmarksFile() {
  vibe(12);
  if (!state.bookmarks.length) {
    showToast('Закладок пока нет');
    return;
  }
  try {
    var payload = buildBookmarksExportPayload(state.bookmarks);
    var blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'news-ai-bookmarks.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
    showToast('Экспортировано: ' + state.bookmarks.length);
  } catch (e) {
    showToast('Ошибка экспорта закладок');
  }
}

function importBookmarksFromText(jsonText) {
  var res = parseBookmarksImport(jsonText);
  if (!res.ok) {
    showToast(res.error || 'Неверный файл');
    return 0;
  }
  var existingIds = Object.create(null);
  for (var i = 0; i < state.bookmarks.length; i++) existingIds[state.bookmarks[i].id] = true;
  var added = 0;
  for (var j = 0; j < res.items.length && state.bookmarks.length < 200; j++) {
    if (!existingIds[res.items[j].id]) {
      existingIds[res.items[j].id] = true;
      state.bookmarks.push(res.items[j]);
      added++;
    }
  }
  var saved = safeStorageSet('news_bm', JSON.stringify(state.bookmarks));
  renderFeed();
  if (!saved) showToast('Недостаточно памяти для импорта закладок');
  else showToast(added > 0 ? ('Импортировано: ' + added) : 'Новых закладок не найдено');
  return added;
}

function share(title, url) {
  vibe(12);
  var cleanUrl = safeUrl(url);
  if (cleanUrl === '#') {
    showToast('Ссылка недоступна');
    return;
  }
  if (navigator.share) {
    navigator.share({ title: title, url: cleanUrl }).catch(function() {});
  } else if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(title + ' — ' + cleanUrl)
      .then(function() { showToast('Ссылка скопирована'); })
      .catch(function() { showToast('Не удалось скопировать'); });
  } else {
    showToast('Копирование недоступно');
  }
}

/* ═══ CURRENCY & WEATHER ═══ */
function sanitizeRateEntry(entry) {
  if (!entry || typeof entry !== 'object') return null;
  var val = Number(entry.value);
  if (!Number.isFinite(val)) return null;
  var prev = Number(entry.prev);
  return { value: val, prev: Number.isFinite(prev) ? prev : val };
}

function isValidNumericSeries(arr, expectedLen) {
  if (!Array.isArray(arr) || arr.length !== expectedLen) return false;
  for (var i = 0; i < arr.length; i++) {
    if (typeof arr[i] !== 'number' || !Number.isFinite(arr[i])) return false;
  }
  return true;
}

function applySnapshotRates(ratesObj) {
  if (!ratesObj || typeof ratesObj !== 'object') return;
  if (ratesObj.current) {
    var usd = sanitizeRateEntry(ratesObj.current.USD);
    var eur = sanitizeRateEntry(ratesObj.current.EUR);
    var cny = sanitizeRateEntry(ratesObj.current.CNY);
    if (usd && eur) {
      state.currency = { USD: usd, EUR: eur, CNY: cny };
      updateCurrencyPill(usd.value, eur.value);
    }
  }
  var h7 = ratesObj.history7d;
  if (h7 && typeof h7 === 'object' && Array.isArray(h7.dates) && h7.dates.length >= 2) {
    var len = h7.dates.length;
    if (isValidNumericSeries(h7.usd, len)) {
      state.ratesHistory = {
        dates: h7.dates.map(function(d) { return String(d || '').slice(0, 12); }),
        usd: h7.usd.slice(),
        eur: isValidNumericSeries(h7.eur, len) ? h7.eur.slice() : null,
        cny: isValidNumericSeries(h7.cny, len) ? h7.cny.slice() : null
      };
    }
  }
}

function updateCurrencyPill(usdVal, eurVal) {
  var pill = document.getElementById('currency-pill');
  var u = Number(usdVal);
  var e = Number(eurVal);
  if (pill && Number.isFinite(u) && Number.isFinite(e)) {
    pill.innerHTML = '<span class="cur cur-usd">$ ' + u.toFixed(1) + '</span>' +
                     '<span class="cur cur-eur">€ ' + e.toFixed(1) + '</span>';
  }
}

function loadCurrency() {
  fetchWithTimeout('https://www.cbr-xml-daily.ru/daily_json.js', 6000)
    .then(function(r) {
      if (!r.ok) throw new Error('CBR HTTP ' + r.status);
      return r.json();
    })
    .then(function(d) {
      if (d && d.Valute && d.Valute.USD && d.Valute.EUR) {
        state.currency = {
          USD: { value: +(d.Valute.USD.Value / (d.Valute.USD.Nominal || 1)).toFixed(2), prev: +(d.Valute.USD.Previous / (d.Valute.USD.Nominal || 1)).toFixed(2) },
          EUR: { value: +(d.Valute.EUR.Value / (d.Valute.EUR.Nominal || 1)).toFixed(2), prev: +(d.Valute.EUR.Previous / (d.Valute.EUR.Nominal || 1)).toFixed(2) },
          CNY: d.Valute.CNY ? { value: +(d.Valute.CNY.Value / (d.Valute.CNY.Nominal || 1)).toFixed(2), prev: +(d.Valute.CNY.Previous / (d.Valute.CNY.Nominal || 1)).toFixed(2) } : null
        };
        updateCurrencyPill(state.currency.USD.value, state.currency.EUR.value);
      }
    }).catch(function() {});
}

function formatCbrDateLabel(rawDate) {
  var dateStr = String(rawDate || '').slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return dateStr.slice(8, 10) + '.' + dateStr.slice(5, 7);
  }
  return new Date(rawDate).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
}

function openRatesModal() {
  vibe(14);
  openModal('rates-modal');
  renderRatesModal();

  if (!state.ratesHistory && !state.ratesLoading) {
    state.ratesLoading = true;
    var dates = [], usd = [], eur = [], cny = [];
    var u = 'https://www.cbr-xml-daily.ru/daily_json.js';
    function fetchNext(i) {
      if (i >= 7) {
        state.ratesLoading = false;
        if (dates.length >= 2) state.ratesHistory = { dates: dates, usd: usd, eur: eur, cny: cny };
        renderRatesModal();
        return;
      }
      fetchWithTimeout(u, 6000)
        .then(function(r) {
          if (!r.ok) throw new Error('CBR HTTP ' + r.status);
          return r.json();
        })
        .then(function(d) {
          if (!d || !d.Valute || !d.Valute.USD) { fetchNext(7); return; }
          if (i === 0 && !state.currency && d.Valute.EUR) {
            state.currency = {
              USD: { value: +(d.Valute.USD.Value / (d.Valute.USD.Nominal || 1)).toFixed(2), prev: +(d.Valute.USD.Previous / (d.Valute.USD.Nominal || 1)).toFixed(2) },
              EUR: { value: +(d.Valute.EUR.Value / (d.Valute.EUR.Nominal || 1)).toFixed(2), prev: +(d.Valute.EUR.Previous / (d.Valute.EUR.Nominal || 1)).toFixed(2) },
              CNY: d.Valute.CNY ? { value: +(d.Valute.CNY.Value / (d.Valute.CNY.Nominal || 1)).toFixed(2), prev: +(d.Valute.CNY.Previous / (d.Valute.CNY.Nominal || 1)).toFixed(2) } : null
            };
          }
          dates.unshift(formatCbrDateLabel(d.Date));
          usd.unshift(+(d.Valute.USD.Value / (d.Valute.USD.Nominal || 1)).toFixed(2));
          if (d.Valute.EUR) eur.unshift(+(d.Valute.EUR.Value / (d.Valute.EUR.Nominal || 1)).toFixed(2));
          if (d.Valute.CNY) cny.unshift(+(d.Valute.CNY.Value / (d.Valute.CNY.Nominal || 1)).toFixed(2));
          if (!d.PreviousURL) { fetchNext(7); return; }
          var prevCandidate = String(d.PreviousURL);
          if (prevCandidate.indexOf('//') === 0) prevCandidate = 'https:' + prevCandidate;
          try {
            var parsedPrev = new URL(prevCandidate);
            if (parsedPrev.protocol !== 'https:' || parsedPrev.hostname !== 'www.cbr-xml-daily.ru') { fetchNext(7); return; }
            u = parsedPrev.href;
          } catch (errUrl) { fetchNext(7); return; }
          fetchNext(i + 1);
        }).catch(function() {
          state.ratesLoading = false;
          if (dates.length >= 2) state.ratesHistory = { dates: dates, usd: usd, eur: eur, cny: cny };
          renderRatesModal();
        });
    }
    fetchNext(0);
  }
}

function selectCur(cur) {
  if (!cur) return;
  state.selectedCur = cur;
  vibe(10);
  renderRatesModal();
}

function applyWeatherObject(wObj, fromLive) {
  if (!wObj || typeof wObj !== 'object') return;
  var clean = {
    city: typeof wObj.city === 'string' && wObj.city.trim() ? wObj.city.trim().slice(0, 60) : 'Москва',
    temp: safeFiniteNumber(wObj.temp, 0),
    feelsLike: safeFiniteNumber(wObj.feelsLike, safeFiniteNumber(wObj.temp, 0)),
    wind: Math.max(0, safeFiniteNumber(wObj.wind, 0)),
    code: Math.max(0, safeFiniteNumber(wObj.code, 0))
  };
  state.weather = clean;
  if (fromLive) {
    state.weatherUpdatedAt = Date.now();
  } else if (typeof wObj.updatedAt === 'number' && isFinite(wObj.updatedAt) && wObj.updatedAt > 0) {
    state.weatherUpdatedAt = wObj.updatedAt;
  } else if (!state.weatherUpdatedAt) {
    state.weatherUpdatedAt = Date.now();
  }
  var info = weatherIconAndDesc(clean.code);
  var pill = document.getElementById('weather-pill');
  if (pill) pill.innerHTML = uiIcon(info.name) + ' ' + escHtml((clean.temp > 0 ? '+' : '') + clean.temp + '°');
}

function updateBriefingWidgetsSummary() {
  var sumEl = document.getElementById('briefing-widgets-summary');
  var bm = document.getElementById('briefing-modal');
  if (!sumEl || !bm || !bm.classList.contains('open')) return;
  var parts = [];
  if (state.currency && state.currency.USD && state.currency.EUR) {
    parts.push(escHtml('$ ' + Number(state.currency.USD.value).toFixed(1) + ' · € ' + Number(state.currency.EUR.value).toFixed(1)));
  }
  if (state.weather) {
    var wInfo = weatherIconAndDesc(state.weather.code);
    parts.push(uiIcon(wInfo.name, 'ui-ic-sm') + ' ' + escHtml((state.weather.temp > 0 ? '+' : '') + state.weather.temp + '° ' + (state.weather.city || 'Москва')));
  }
  sumEl.innerHTML = parts.length ? parts.join('  |  ') : 'Главные события по всем рубрикам';
}

function loadWeather(useGeo) {
  function fetchByCoords(lat, lon, cityLabel) {
    var u = 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon + '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m';
    fetchWithTimeout(u, 6000)
      .then(function(r) {
        if (!r.ok) throw new Error('Weather HTTP ' + r.status);
        return r.json();
      })
      .then(function(d) {
        if (d && d.current) {
          applyWeatherObject({
            city: cityLabel || 'Ваша локация',
            temp: Math.round(d.current.temperature_2m),
            feelsLike: Math.round(d.current.apparent_temperature),
            wind: Math.round(d.current.wind_speed_10m),
            code: d.current.weather_code
          }, true);
          renderWeatherModal();
          updateBriefingWidgetsSummary();
        }
      }).catch(function() {});
  }
  if (useGeo && navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      function(p) {
        var lat = Math.round(p.coords.latitude * 100) / 100;
        var lon = Math.round(p.coords.longitude * 100) / 100;
        state.weatherCoords = { lat: lat, lon: lon, city: 'По геопозиции' };
        fetchByCoords(lat, lon, 'По геопозиции');
        showToast('Погода обновлена по геопозиции');
      },
      function() {
        state.weatherCoords = { lat: 55.76, lon: 37.62, city: 'Москва' };
        fetchByCoords(55.76, 37.62, 'Москва');
        showToast('Показана погода в Москве');
      },
      { timeout: 3500 }
    );
  } else {
    var coords = state.weatherCoords || { lat: 55.76, lon: 37.62, city: 'Москва' };
    fetchByCoords(coords.lat, coords.lon, coords.city || 'Москва');
  }
}

function initWeatherAutoRefresh() {
  if (state.weatherTimer) return;
  function maybeRefreshWeather() {
    if (document.hidden || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
    if (!state.weatherUpdatedAt || (Date.now() - state.weatherUpdatedAt >= WEATHER_REFRESH_MS)) {
      loadWeather(false);
    }
  }
  state.weatherTimer = setInterval(maybeRefreshWeather, WEATHER_REFRESH_MS);
  document.addEventListener('visibilitychange', maybeRefreshWeather);
  window.addEventListener('online', maybeRefreshWeather);
}

function openWeatherModal() {
  vibe(12);
  renderWeatherModal();
  openModal('weather-modal');
  if (!state.weatherUpdatedAt || (Date.now() - state.weatherUpdatedAt >= WEATHER_REFRESH_MS)) {
    loadWeather(false);
  }
}

/* ═══ THEME, FONT, SORT & SHORTCUTS ═══ */
function setTheme(t) {
  if (!Object.prototype.hasOwnProperty.call(THEME_COLORS, t)) t = 'dark';
  vibe(10);
  state.theme = t;
  document.documentElement.setAttribute('data-theme', t);
  safeStorageSet('news_theme', t);
  var metaTc = document.getElementById('meta-theme-color');
  if (metaTc) metaTc.setAttribute('content', THEME_COLORS[t]);

  var btns = document.querySelectorAll('.theme-chip');
  for (var i = 0; i < btns.length; i++) {
    btns[i].classList.toggle('active', btns[i].getAttribute('data-theme') === t);
  }
  var rm = document.getElementById('rates-modal');
  if (rm && rm.classList.contains('open')) drawChart(state.ratesHistory, state.selectedCur);
}

function adjustFontScale(delta) {
  vibe(10);
  var base = isNaN(state.fontScale) ? 1 : state.fontScale;
  var s = Math.round(Math.min(1.35, Math.max(0.85, base + delta)) * 100) / 100;
  state.fontScale = s;
  document.documentElement.style.setProperty('--font-scale', String(s));
  safeStorageSet('news_fs', String(s));
  var lbl = document.getElementById('font-scale-label');
  if (lbl) lbl.textContent = Math.round(s * 100) + '%';
}

function setSortMode(sortKey, skipSaveAndRestore) {
  if (sortKey !== 'hot' && sortKey !== 'latest' && sortKey !== 'bookmarks') return;
  if (!skipSaveAndRestore) saveCurrentTabScroll();
  state.sort = sortKey;
  state.renderLimit = PAGE_SIZE;
  var ctrl = document.getElementById('seg-control');
  if (ctrl) {
    var segs = ctrl.querySelectorAll('.seg');
    var idx = sortKey === 'hot' ? 0 : (sortKey === 'latest' ? 1 : 2);
    for (var i = 0; i < segs.length; i++) {
      var active = (i === idx);
      segs[i].classList.toggle('active', active);
      segs[i].setAttribute('aria-selected', active ? 'true' : 'false');
    }
    ctrl.setAttribute('data-active-idx', String(idx));
  }
  if (!skipSaveAndRestore) {
    if (sortKey !== 'bookmarks' && state.items.length === 0 && !state.loading) {
      loadFeed(state.cat, false, true);
      return;
    }
    renderFeed();
    restoreTabScroll(getCurrentScrollKey());
  }
}

function applyHashRoute(isInit) {
  var h = (window.location.hash || '').replace('#', '').toLowerCase();
  if (h === 'bookmarks') {
    setSortMode('bookmarks');
    if (isInit) {
      fetchSnapshotMeta('?t=' + Math.floor(Date.now() / 300000)).then(syncWidgetsFallback);
      return true;
    }
    return true;
  }
  if (h === 'hot' || h === 'latest') {
    setSortMode(h);
    return false;
  }
  if (h === 'all' || h === 'ai' || h === 'space' || h === 'science' || h === 'tech' || h === 'economy' || h === 'games' || h === 'world') {
    loadFeed(h.toUpperCase(), false);
    return true;
  }
  return false;
}

/* ═══ PULL-TO-REFRESH, PWA INSTALL & KEYBOARD NAV ═══ */
function initPullToRefresh() {
  var ptr = document.getElementById('ptr-indicator');
  var ptrText = document.getElementById('ptr-text');
  if (!ptr) return;
  var startY = 0;
  var pulling = false;

  function isBlockedTarget(e) {
    return hasOpenModal() || Boolean(e && e.target && e.target.closest && e.target.closest('.modal-overlay'));
  }

  window.addEventListener('touchstart', function(e) {
    if (isBlockedTarget(e)) { pulling = false; return; }
    if (window.scrollY <= 2 && e.touches && e.touches.length === 1) {
      startY = e.touches[0].clientY;
      pulling = true;
    } else pulling = false;
  }, { passive: true });

  window.addEventListener('touchmove', function(e) {
    if (isBlockedTarget(e)) { pulling = false; ptr.classList.remove('visible'); return; }
    if (!pulling || !e.touches || !e.touches[0]) return;
    var dy = e.touches[0].clientY - startY;
    if (dy > 55 && window.scrollY <= 2) {
      ptr.classList.add('visible');
      if (ptrText) ptrText.textContent = dy > 95 ? 'Отпустите для обновления…' : 'Потяните для обновления…';
    }
  }, { passive: true });

  window.addEventListener('touchend', function(e) {
    if (isBlockedTarget(e)) { pulling = false; ptr.classList.remove('visible'); return; }
    if (!pulling) return;
    pulling = false;
    var endY = (e.changedTouches && e.changedTouches[0]) ? e.changedTouches[0].clientY : startY;
    if (endY - startY > 90 && window.scrollY <= 5) {
      if (ptrText) ptrText.textContent = 'Обновление…';
      loadFeed(state.cat, true);
      setTimeout(function() { ptr.classList.remove('visible'); }, 700);
    } else ptr.classList.remove('visible');
  }, { passive: true });
}

function maybeShowPwaBanner() {
  var b = document.getElementById('pwa-install-banner');
  if (!b || !state.deferredPrompt) return;
  if (window.innerWidth >= 768 || safeSessionGet('pwa_d') || isStandaloneMode()) return;
  if ((window.scrollY || 0) > 260 || (state.userInteractions || 0) >= 2) {
    b.classList.add('is-visible');
  }
}

window.addEventListener('beforeinstallprompt', function(e) {
  e.preventDefault();
  state.deferredPrompt = e;
  maybeShowPwaBanner();
});

function triggerPwaInstall() {
  vibe(20);
  if (isStandaloneMode()) { showToast('Приложение News AI уже установлено'); return; }
  if (state.deferredPrompt) {
    state.deferredPrompt.prompt();
    state.deferredPrompt.userChoice.then(function() {
      state.deferredPrompt = null;
      var b = document.getElementById('pwa-install-banner');
      if (b) b.classList.remove('is-visible');
    });
  } else {
    var isIos = /iphone|ipad|ipod/i.test(navigator.userAgent || '');
    showToast(isIos ? 'Нажмите «Поделиться» → «На экран Домой»' : 'В меню браузера выберите «Установить приложение»');
  }
}

function dismissPwaBanner() {
  var b = document.getElementById('pwa-install-banner');
  if (b) b.classList.remove('is-visible');
  try { sessionStorage.setItem('pwa_d', '1'); } catch (e) {}
}

function setFocusedCard(nextIdx) {
  if (!state.visibleItems || !state.visibleItems.length) return;
  var maxVisible = Math.min(state.visibleItems.length, Math.max(PAGE_SIZE, state.renderLimit || PAGE_SIZE));
  if (nextIdx < 0) nextIdx = 0;
  if (nextIdx >= maxVisible) nextIdx = maxVisible - 1;
  state.focusedCardIdx = nextIdx;

  var prev = document.querySelectorAll('.news-card.kb-focus');
  for (var i = 0; i < prev.length; i++) prev[i].classList.remove('kb-focus');
  var it = state.visibleItems[nextIdx];
  if (!it) return;
  var card = document.getElementById(safeIdAttr(it.id));
  if (card) {
    card.classList.add('kb-focus');
    if (card.scrollIntoView) card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
}

/* ═══ SERVICE WORKER REGISTRATION ═══ */
if ('serviceWorker' in navigator) {
  var refreshing = false;
  var lastSwUpdateCheck = 0;
  navigator.serviceWorker.addEventListener('controllerchange', function() {
    if (refreshing) return;
    if (typeof hasOpenModal === 'function' && hasOpenModal()) {
      state.pendingSwReload = true;
      if (typeof showToast === 'function') showToast('Обновление будет применено после закрытия окна');
      return;
    }
    refreshing = true;
    window.location.reload();
  });
  window.addEventListener('load', function() {
    navigator.serviceWorker.register('./sw.js').then(function(reg) {
      if (reg.waiting && navigator.serviceWorker.controller) showSwUpdateBanner(reg.waiting);
      reg.addEventListener('updatefound', function() {
        var newWorker = reg.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', function() {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) showSwUpdateBanner(newWorker);
        });
      });
      lastSwUpdateCheck = Date.now();
      reg.update();
      document.addEventListener('visibilitychange', function() {
        if (document.visibilityState === 'visible' && Date.now() - lastSwUpdateCheck >= 1800000) {
          lastSwUpdateCheck = Date.now();
          reg.update();
        }
      });
    }).catch(function() {});
  });
}

/* ═══ UNIFIED EVENT BINDING (Zero Inline Handlers) ═══ */
document.addEventListener('DOMContentLoaded', function() {
  setTheme(state.theme);
  adjustFontScale(0);
  applyTabOrder();
  updateReadControlsUI();
  renderSourceChips();
  renderWatchlistChips();
  renderBlocklistChips();
  renderTabOrderSettings();
  updateOfflinePackUI();
  updateNetStatusBanner();

  if (isStandaloneMode()) {
    var btnSetInst = document.getElementById('btn-settings-install');
    if (btnSetInst) btnSetInst.innerHTML = uiIcon('check') + ' Установлено';
  }

  document.addEventListener('error', function(e) {
    if (e.target && e.target.tagName === 'IMG' && e.target.classList.contains('card-img')) {
      e.target.classList.add('is-hidden');
    }
  }, true);

  window.addEventListener('offline', function() { state.isOffline = true; updateNetStatusBanner(); });
  window.addEventListener('online', function() { state.isOffline = false; updateNetStatusBanner(); loadFeed(state.cat, true); });

  var btnNetRetry = document.getElementById('btn-net-retry');
  if (btnNetRetry) btnNetRetry.addEventListener('click', function() { loadFeed(state.cat, true); });
  var btnSwUpdate = document.getElementById('btn-sw-update');
  if (btnSwUpdate) btnSwUpdate.addEventListener('click', applySwUpdate);
  var btnSwDismiss = document.getElementById('btn-sw-dismiss');
  if (btnSwDismiss) btnSwDismiss.addEventListener('click', function() {
    var b = document.getElementById('sw-update-banner');
    if (b) b.classList.add('is-hidden');
  });

  var btnBrand = document.getElementById('btn-brand');
  if (btnBrand) btnBrand.addEventListener('click', function() { setSortMode('hot', true); loadFeed('ALL', true); });
  var btnCurrency = document.getElementById('currency-pill');
  if (btnCurrency) btnCurrency.addEventListener('click', openRatesModal);
  var btnWeather = document.getElementById('weather-pill');
  if (btnWeather) btnWeather.addEventListener('click', openWeatherModal);
  var btnBriefing = document.getElementById('btn-briefing');
  if (btnBriefing) btnBriefing.addEventListener('click', openBriefingModal);
  var btnRefresh = document.getElementById('btn-refresh');
  if (btnRefresh) btnRefresh.addEventListener('click', function() { loadFeed(state.cat, true); });
  var btnSettings = document.getElementById('btn-settings');
  if (btnSettings) btnSettings.addEventListener('click', function() {
    vibe(12);
    updateReadControlsUI();
    renderSourceChips();
    renderWatchlistChips();
    renderBlocklistChips();
    renderTabOrderSettings();
    updateOfflinePackUI();
    openModal('settings-modal');
  });

  // Digest toggle & clicks
  var btnDigest = document.getElementById('btn-digest-toggle');
  if (btnDigest) btnDigest.addEventListener('click', function() {
    vibe(10);
    state.digestOpen = !state.digestOpen;
    safeStorageSet('news_digest_open', state.digestOpen ? '1' : '0');
    var wrap = document.getElementById('top-digest');
    if (wrap) wrap.classList.toggle('is-collapsed', !state.digestOpen);
    btnDigest.setAttribute('aria-expanded', state.digestOpen ? 'true' : 'false');
    var arrow = btnDigest.querySelector('.digest-chevron');
    if (arrow) arrow.innerHTML = state.digestOpen ? ('Скрыть ' + uiIcon('chevron-up', 'ui-ic-sm')) : ('Показать ' + uiIcon('chevron-down', 'ui-ic-sm'));
  });
  var digestList = document.getElementById('digest-list');
  if (digestList) digestList.addEventListener('click', function(e) {
    var btn = e.target.closest('[data-digest-id]');
    if (btn) openReaderModal(btn.getAttribute('data-digest-id'), state.lastDigestIds);
  });

  // Progressive Load More (incremental DOM append)
  var btnLoadMore = document.getElementById('btn-load-more');
  if (btnLoadMore) btnLoadMore.addEventListener('click', function() {
    vibe(10);
    appendMoreFeedCards();
  });

  // Category tabs (save scroll BEFORE changing sort/cat)
  var tabsGrid = document.getElementById('tabs-grid');
  if (tabsGrid) tabsGrid.addEventListener('click', function(e) {
    var tab = e.target.closest('.tab[data-cat]');
    if (!tab) return;
    saveCurrentTabScroll();
    state.globalSearchActive = false;
    state.globalSearchItems = [];
    if (state.sort === 'bookmarks') setSortMode('hot', true);
    loadFeed(tab.getAttribute('data-cat'), false, true);
  });

  // Segmented sort control
  var segCtrl = document.getElementById('seg-control');
  if (segCtrl) {
    segCtrl.addEventListener('click', function(e) {
      var seg = e.target.closest('.seg[data-sort]');
      if (seg) { vibe(10); setSortMode(seg.getAttribute('data-sort')); }
    });
    segCtrl.addEventListener('keydown', function(e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      var segs = Array.prototype.slice.call(segCtrl.querySelectorAll('.seg[data-sort]'));
      var curIdx = segs.indexOf(document.activeElement);
      if (curIdx < 0) return;
      e.preventDefault();
      var nextIdx = e.key === 'ArrowRight' ? (curIdx + 1) % segs.length : (curIdx - 1 + segs.length) % segs.length;
      setSortMode(segs[nextIdx].getAttribute('data-sort'));
      segs[nextIdx].focus();
    });
  }

  // Search bar, mobile focus collapse & global search across 8 categories
  var appHeader = document.getElementById('app-header');
  var si = document.getElementById('search-input');
  var sc = document.getElementById('search-clear');
  var kbdHint = document.getElementById('search-kbd');
  var btnSearchAll = document.getElementById('btn-search-all');
  var debounce;
  if (si) {
    si.addEventListener('focus', function() {
      if (appHeader) appHeader.classList.add('is-search-focus');
    });
    si.addEventListener('blur', function() {
      if (appHeader) appHeader.classList.remove('is-search-focus');
    });
    si.addEventListener('input', function() {
      state.query = si.value;
      if (!state.query.trim()) {
        ++state.loadSeq;
        state.globalSearchActive = false;
        state.globalSearchItems = [];
        state.globalSearchLoading = false;
      }
      state.renderLimit = PAGE_SIZE;
      if (sc) sc.classList.toggle('is-visible', Boolean(state.query));
      if (kbdHint) kbdHint.classList.toggle('is-hidden', Boolean(state.query));
      updateSearchAllButton();
      clearTimeout(debounce);
      debounce = setTimeout(renderFeed, 160);
    });
  }
  if (sc) sc.addEventListener('click', function() {
    if (si) si.value = '';
    ++state.loadSeq;
    state.query = '';
    state.globalSearchActive = false;
    state.globalSearchItems = [];
    state.globalSearchLoading = false;
    state.renderLimit = PAGE_SIZE;
    sc.classList.remove('is-visible');
    if (kbdHint) kbdHint.classList.remove('is-hidden');
    updateSearchAllButton();
    renderFeed();
  });
  if (btnSearchAll) btnSearchAll.addEventListener('click', searchAllCategories);

  // Feed card delegation
  var feed = document.getElementById('news-feed');
  if (feed) feed.addEventListener('click', function(e) {
    var btn = e.target.closest('[data-action]');
    if (btn) {
      var action = btn.getAttribute('data-action');
      var id = btn.getAttribute('data-id');
      if (action === 'reader' && btn.tagName === 'A') {
        if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
          e.preventDefault();
          openReaderModal(id);
        } else {
          markAsRead(id, false, true);
        }
        return;
      }
      e.preventDefault();
      if (action === 'bookmark') toggleBm(id);
      else if (action === 'reader') openReaderModal(id);
      else if (action === 'share') { var it = findItem(id); if (it) share(it.titleRu || it.title, it.link); }
      else if (action === 'retry') loadFeed(state.cat, true);
      else if (action === 'reset-filters') resetFeedFilters();
      return;
    }
    var readLink = e.target.closest('[data-read-id]');
    if (readLink) { markAsRead(readLink.getAttribute('data-read-id'), false, true); }
  });

  // Reader modal delegation, Prev/Next & safe touch swipe
  var readerPrev = document.getElementById('reader-prev');
  if (readerPrev) readerPrev.addEventListener('click', function() { navigateReader(-1); });
  var readerNext = document.getElementById('reader-next');
  if (readerNext) readerNext.addEventListener('click', function() { navigateReader(1); });

  var readerBox = document.querySelector('#reader-modal .modal-reader');
  if (readerBox) {
    var rTouchX = 0;
    var rTouchY = 0;
    var rMultiTouch = false;
    readerBox.addEventListener('touchstart', function(e) {
      if (e.touches && e.touches.length > 1) {
        rMultiTouch = true;
        return;
      }
      rMultiTouch = false;
      if (e.touches && e.touches.length === 1) {
        rTouchX = e.touches[0].clientX;
        rTouchY = e.touches[0].clientY;
      }
    }, { passive: true });
    readerBox.addEventListener('touchmove', function(e) {
      if (e.touches && e.touches.length > 1) rMultiTouch = true;
    }, { passive: true });
    readerBox.addEventListener('touchend', function(e) {
      if (rMultiTouch || (e.touches && e.touches.length > 0)) {
        rMultiTouch = false;
        return;
      }
      if (window.getSelection && String(window.getSelection() || '').length > 0) return;
      if (!e.changedTouches || e.changedTouches.length !== 1) return;
      var dx = e.changedTouches[0].clientX - rTouchX;
      var dy = e.changedTouches[0].clientY - rTouchY;
      if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        navigateReader(dx < 0 ? 1 : -1);
      }
    }, { passive: true });
  }

  var readerAct = document.getElementById('reader-actions');
  if (readerAct) readerAct.addEventListener('click', function(e) {
    var btn = e.target.closest('[data-reader-action]');
    if (!btn) return;
    var act = btn.getAttribute('data-reader-action');
    var id = btn.getAttribute('data-id');
    if (act === 'bookmark') toggleBm(id);
    else if (act === 'share') { var it = findItem(id); if (it) share(it.titleRu || it.title, it.link); }
    else if (act === 'toggle-lang') {
      var item = findItem(id);
      if (item) { state.readerLang = (state.readerLang === 'ru' ? 'en' : 'ru'); renderReaderModal(item); }
    }
  });

  // Briefing modal controls
  var briefingPrev = document.getElementById('briefing-prev');
  if (briefingPrev) briefingPrev.addEventListener('click', function() { navigateBriefing(-1); });
  var briefingNext = document.getElementById('briefing-next');
  if (briefingNext) briefingNext.addEventListener('click', function() { navigateBriefing(1); });
  var briefingAct = document.getElementById('briefing-actions');
  if (briefingAct) briefingAct.addEventListener('click', function(e) {
    var btn = e.target.closest('[data-briefing-action]');
    if (!btn) return;
    var act = btn.getAttribute('data-briefing-action');
    var id = btn.getAttribute('data-id');
    if (act === 'bookmark') {
      toggleBm(id);
    } else if (act === 'open-reader') {
      var ctxIds = state.briefingSlides.map(function(s) { return s.item.id; });
      closeModal('briefing-modal');
      openReaderModal(id, ctxIds);
    }
  });

  window.addEventListener('scroll', function() {
    if (!state.loading && state.cat && state.sort !== 'bookmarks') {
      saveCurrentTabScroll();
    }
    maybeShowPwaBanner();
  }, { passive: true });

  var ratesBody = document.getElementById('rates-body');
  if (ratesBody) {
    ratesBody.addEventListener('click', function(e) {
      var btn = e.target.closest('[data-cur]');
      if (btn) selectCur(btn.getAttribute('data-cur'));
    });
  }

  // Settings controls
  var themeChips = document.getElementById('theme-chips');
  if (themeChips) themeChips.addEventListener('click', function(e) {
    var chip = e.target.closest('.theme-chip[data-theme]');
    if (chip) setTheme(chip.getAttribute('data-theme'));
  });
  var btnFontDec = document.getElementById('btn-font-dec');
  if (btnFontDec) btnFontDec.addEventListener('click', function() { adjustFontScale(-0.1); });
  var btnFontInc = document.getElementById('btn-font-inc');
  if (btnFontInc) btnFontInc.addEventListener('click', function() { adjustFontScale(0.1); });
  var btnToggleHideRead = document.getElementById('btn-toggle-hide-read');
  if (btnToggleHideRead) btnToggleHideRead.addEventListener('click', toggleHideRead);
  var btnClearRead = document.getElementById('btn-clear-read');
  if (btnClearRead) btnClearRead.addEventListener('click', clearReadHistory);
  var btnToggleDedup = document.getElementById('btn-toggle-dedup-digest');
  if (btnToggleDedup) btnToggleDedup.addEventListener('click', toggleDedupDigest);
  var sourceChips = document.getElementById('source-chips');
  if (sourceChips) sourceChips.addEventListener('click', function(e) {
    var chip = e.target.closest('.source-chip[data-src]');
    if (chip) toggleMuteSource(chip.getAttribute('data-src'));
  });
  var btnResetSources = document.getElementById('btn-reset-sources');
  if (btnResetSources) btnResetSources.addEventListener('click', resetMutedSources);

  // Watchlist controls
  var watchInput = document.getElementById('watchlist-input');
  var btnWatchAdd = document.getElementById('btn-watchlist-add');
  if (btnWatchAdd && watchInput) {
    btnWatchAdd.addEventListener('click', function() {
      if (addWatchlistTerm(watchInput.value)) watchInput.value = '';
    });
    watchInput.addEventListener('keydown', function(e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (addWatchlistTerm(watchInput.value)) watchInput.value = '';
      }
    });
  }
  var watchChips = document.getElementById('watchlist-chips');
  if (watchChips) watchChips.addEventListener('click', function(e) {
    var chip = e.target.closest('[data-watch-remove]');
    if (chip) removeWatchlistTerm(chip.getAttribute('data-watch-remove'));
  });

  // Blocklist (Anti-Watchlist) controls
  var blockInput = document.getElementById('blocklist-input');
  var btnBlockAdd = document.getElementById('btn-blocklist-add');
  if (btnBlockAdd && blockInput) {
    btnBlockAdd.addEventListener('click', function() {
      if (addBlocklistTerm(blockInput.value)) blockInput.value = '';
    });
    blockInput.addEventListener('keydown', function(e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (addBlocklistTerm(blockInput.value)) blockInput.value = '';
      }
    });
  }
  var blockChips = document.getElementById('blocklist-chips');
  if (blockChips) blockChips.addEventListener('click', function(e) {
    var chip = e.target.closest('[data-block-remove]');
    if (chip) removeBlocklistTerm(chip.getAttribute('data-block-remove'));
  });

  // Custom Tab Order controls
  var tabOrderList = document.getElementById('tab-order-list');
  if (tabOrderList) tabOrderList.addEventListener('click', function(e) {
    var btn = e.target.closest('[data-tab-move]');
    if (!btn) return;
    moveTabOrder(btn.getAttribute('data-tab-move'), Number(btn.getAttribute('data-delta')));
  });
  var btnResetTabOrder = document.getElementById('btn-reset-tab-order');
  if (btnResetTabOrder) btnResetTabOrder.addEventListener('click', resetTabOrder);

  // Offline Pack controls
  var btnOfflineDl = document.getElementById('btn-offline-pack-download');
  if (btnOfflineDl) btnOfflineDl.addEventListener('click', downloadOfflinePack);
  var btnOfflineClr = document.getElementById('btn-offline-pack-clear');
  if (btnOfflineClr) btnOfflineClr.addEventListener('click', clearOfflinePack);

  // Bookmarks Export / Import
  var btnBmExport = document.getElementById('btn-bm-export');
  if (btnBmExport) btnBmExport.addEventListener('click', exportBookmarksFile);
  var btnBmImport = document.getElementById('btn-bm-import');
  var bmFile = document.getElementById('bm-import-file');
  if (btnBmImport && bmFile) {
    btnBmImport.addEventListener('click', function() { bmFile.click(); });
    bmFile.addEventListener('change', function() {
      var file = bmFile.files && bmFile.files[0];
      if (!file) return;
      if (file.size > 512000) { showToast('Файл слишком большой (макс. 500 КБ)'); bmFile.value = ''; return; }
      var reader = new FileReader();
      reader.onload = function() {
        importBookmarksFromText(String(reader.result || ''));
        bmFile.value = '';
      };
      reader.onerror = function() { showToast('Ошибка чтения файла'); bmFile.value = ''; };
      reader.readAsText(file, 'utf-8');
    });
  }

  var btnSetInst = document.getElementById('btn-settings-install');
  if (btnSetInst) btnSetInst.addEventListener('click', triggerPwaInstall);
  var btnWeatherGeo = document.getElementById('btn-weather-geo');
  if (btnWeatherGeo) btnWeatherGeo.addEventListener('click', function() { loadWeather(true); });
  var btnPwaInst = document.getElementById('btn-pwa-banner-install');
  if (btnPwaInst) btnPwaInst.addEventListener('click', triggerPwaInstall);
  var btnPwaClose = document.getElementById('btn-pwa-banner-close');
  if (btnPwaClose) btnPwaClose.addEventListener('click', dismissPwaBanner);

  document.addEventListener('click', function(e) {
    state.userInteractions++;
    maybeShowPwaBanner();
    var closeBtn = e.target.closest('[data-close-modal]');
    if (closeBtn) { closeModal(closeBtn.getAttribute('data-close-modal')); return; }
    if (e.target && e.target.classList && e.target.classList.contains('modal-overlay')) closeModal(e.target.id);
  });

  document.addEventListener('keydown', function(e) {
    state.userInteractions++;
    maybeShowPwaBanner();
    if (e.key === 'Escape') { closeAllModals(); return; }
    if (e.key === 'Tab' && hasOpenModal()) {
      var openModalEl = document.querySelector('.modal-overlay.open .modal');
      if (openModalEl) {
        var focusables = openModalEl.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])');
        if (focusables.length > 0) {
          var firstEl = focusables[0];
          var lastEl = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === firstEl) { e.preventDefault(); lastEl.focus(); }
          else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); firstEl.focus(); }
        }
      }
      return;
    }
    var tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || e.ctrlKey || e.metaKey || e.altKey) return;

    var readerModal = document.getElementById('reader-modal');
    if (readerModal && readerModal.classList.contains('open')) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); navigateReader(-1); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); navigateReader(1); return; }
      return;
    }

    var briefingModal = document.getElementById('briefing-modal');
    if (briefingModal && briefingModal.classList.contains('open')) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); navigateBriefing(-1); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); navigateBriefing(1); return; }
      return;
    }

    if (e.key === '/' && si && !hasOpenModal()) { e.preventDefault(); si.focus(); return; }
    if (hasOpenModal()) return;
    var k = e.key;
    if (k === 'r' || k === 'R' || k === 'к' || k === 'К') { e.preventDefault(); loadFeed(state.cat, true); }
    else if (k === 'j' || k === 'J' || k === 'о' || k === 'О') { e.preventDefault(); setFocusedCard(state.focusedCardIdx < 0 ? 0 : state.focusedCardIdx + 1); }
    else if (k === 'k' || k === 'K' || k === 'л' || k === 'Л') { e.preventDefault(); setFocusedCard(state.focusedCardIdx <= 0 ? 0 : state.focusedCardIdx - 1); }
    else if (k === 'o' || k === 'O' || k === 'щ' || k === 'Щ') {
      if (state.focusedCardIdx >= 0 && state.visibleItems[state.focusedCardIdx]) { e.preventDefault(); openReaderModal(state.visibleItems[state.focusedCardIdx].id); }
    } else if (k === 'Enter') {
      if (state.focusedCardIdx >= 0 && state.visibleItems[state.focusedCardIdx]) {
        var actTag = (document.activeElement && document.activeElement.tagName) ? document.activeElement.tagName.toUpperCase() : '';
        if (actTag === '' || actTag === 'BODY' || actTag === 'HTML') { e.preventDefault(); openReaderModal(state.visibleItems[state.focusedCardIdx].id); }
      }
    } else if (k === 'b' || k === 'B' || k === 'и' || k === 'И') {
      if (state.focusedCardIdx >= 0 && state.visibleItems[state.focusedCardIdx]) { e.preventDefault(); toggleBm(state.visibleItems[state.focusedCardIdx].id); }
    }
  });

  window.addEventListener('resize', function() {
    var rm = document.getElementById('rates-modal');
    if (rm && rm.classList.contains('open')) drawChart(state.ratesHistory, state.selectedCur);
  });

  window.addEventListener('hashchange', function() { applyHashRoute(false); });
  initAutoCompactHeader();
  initPullToRefresh();
  initWeatherAutoRefresh();
  if (!applyHashRoute(true)) loadFeed('ALL', false);
});
