/**
 * NEWS AI v4.6 — Application State, Split JSON Loader, Translation & Event Wiring
 * Modules: js/core.js -> js/storage.js -> js/ranking.js -> js/ui.js -> js/app.js
 */
'use strict';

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
  transCache: loadTransCache(),
  tabScrolls: {},
  theme: savedThemeInit,
  fontScale: (!isNaN(parsedFs) && parsedFs >= 0.85 && parsedFs <= 1.35) ? parsedFs : 1,
  deferredPrompt: null,
  currency: null,
  ratesHistory: null,
  ratesLoading: false,
  selectedCur: 'usd',
  weather: null,
  readerItemId: null,
  readerLang: 'ru',
  readerContextIds: [],
  readerContextIdx: -1,
  pendingReadRerender: false,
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
var transSaveTimer = null;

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
  return fetch(gtxUrl)
    .then(function(r) { return r.json(); })
    .then(function(d) {
      if (d && d[0]) {
        var tr = d[0].map(function(x) { return x[0]; }).join('');
        if (hasRussianText(tr)) { saveTransCache(text, tr); return tr; }
      }
      throw new Error('GTX empty');
    })
    .catch(function() {
      var mmUrl = 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(text.slice(0, 450)) + '&langpair=en|ru';
      return fetch(mmUrl)
        .then(function(r) { return r.json(); })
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
          if (tEl && it.titleRu) tEl.textContent = it.titleRu;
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

/* ═══ READ TRACKING & SOURCE MUTING ═══ */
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
  safeStorageSet('news_watchlist', JSON.stringify(state.watchlist));
  renderWatchlistChips();
  renderFeed();
  showToast('Тема добавлена: ★ ' + cleaned);
  return true;
}

function removeWatchlistTerm(term) {
  var lower = String(term || '').trim().toLowerCase();
  if (!lower) return;
  vibe(10);
  var next = state.watchlist.filter(function(t) { return t.toLowerCase() !== lower; });
  state.watchlist = next;
  safeStorageSet('news_watchlist', JSON.stringify(state.watchlist));
  renderWatchlistChips();
  renderFeed();
}

/* ═══ SPLIT JSON FEED LOADER (data/meta.json + data/<CAT>.json with latest.json fallback) ═══ */
function syncWidgetsFallback() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  var stale = !state.snapshotTs || (Date.now() - state.snapshotTs > 2 * 3600 * 1000);
  if (!state.currency || stale) loadCurrency();
  if (!state.weather || stale) loadWeather(false);
}

function fetchSnapshotMeta(qSuffix) {
  return fetch('./data/meta.json' + qSuffix)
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
  requestAnimationFrame(function() {
    var savedY = state.tabScrolls[cat];
    window.scrollTo({ top: typeof savedY === 'number' ? savedY : 0, behavior: 'instant' });
  });
  autoTranslateItems(state.items, reqSeq);
}

function loadFeed(cat, force) {
  var prevCat = state.cat;
  cat = (cat && Object.prototype.hasOwnProperty.call(FEEDS, cat)) ? cat : (state.cat || 'ALL');
  vibe(10);

  if (prevCat && typeof window !== 'undefined') {
    state.tabScrolls[prevCat] = window.pageYOffset || document.documentElement.scrollTop || 0;
  }
  if (force) delete state.tabScrolls[cat];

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
      showToast('Офлайн-режим: показан сохранённый кэш');
    } else {
      updateNetStatusBanner();
      var feedEl = document.getElementById('news-feed');
      if (feedEl) {
        feedEl.innerHTML = '<div class="empty"><div class="empty-icon">📡</div><div class="empty-title">Нет подключения к сети</div><p class="empty-sub">Сохранённый кэш для этой рубрики отсутствует</p><button type="button" class="btn-primary" data-action="retry">Повторить</button></div>';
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

  // Fetch tiny meta.json once (if no currency/weather yet or forced) + lean per-category JSON in parallel
  var needMeta = (!state.currency || !state.weather || force);
  var metaPromise = needMeta ? fetchSnapshotMeta(qSuffix) : Promise.resolve(null);
  var catPromise = fetch('./data/' + cat + '.json' + qSuffix)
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
      // Seamless fallback to legacy combined data/latest.json
      fetch('./data/latest.json' + qSuffix)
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
            state.isOffline = true;
            updateNetStatusBanner();
            var feed = document.getElementById('news-feed');
            if (feed) {
              feed.innerHTML = '<div class="empty"><div class="empty-icon">📡</div><div class="empty-title">Не удалось загрузить ленту</div><p class="empty-sub">Проверьте подключение к сети</p><button type="button" class="btn-primary" data-action="retry">Повторить</button></div>';
            }
            updateCount('Офлайн');
          }
          state.loading = false;
          if (rb) rb.classList.remove('spinning');
          if (needMeta) syncWidgetsFallback();
        });
    });
}

function searchAllCategories() {
  vibe(12);
  if (state.globalSearchActive) {
    state.globalSearchActive = false;
    state.globalSearchItems = [];
    state.renderLimit = PAGE_SIZE;
    updateSearchAllButton();
    renderFeed();
    return;
  }
  if (state.globalSearchLoading) return;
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
    return fetch('./data/' + cat + '.json' + qSuffix)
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
    if (reqSeq !== state.loadSeq || !state.query.trim() || state.sort === 'bookmarks') return;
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
  }).catch(function() {
    if (reqSeq !== state.loadSeq || !state.query.trim() || state.sort === 'bookmarks') return;
    state.globalSearchLoading = false;
    updateSearchAllButton();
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
    showToast('Удалено из закладок');
  } else {
    state.bookmarks.unshift(it);
    if (state.bookmarks.length > 200) state.bookmarks.length = 200;
    nowBm = true;
    showToast('Сохранено в закладки ⭐');
  }
  safeStorageSet('news_bm', JSON.stringify(state.bookmarks));
  if (state.sort === 'bookmarks') {
    renderFeed();
  } else {
    var bmBtn = document.querySelector('#' + safeIdAttr(id) + ' [data-action="bookmark"]');
    if (bmBtn) {
      bmBtn.classList.toggle('active', nowBm);
      bmBtn.setAttribute('aria-pressed', nowBm ? 'true' : 'false');
      bmBtn.textContent = nowBm ? '⭐ Сохранено' : '☆ В закладки';
    }
  }
  if (state.readerItemId === id) renderReaderModal(it);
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
  safeStorageSet('news_bm', JSON.stringify(state.bookmarks));
  renderFeed();
  showToast(added > 0 ? ('Импортировано: ' + added) : 'Новых закладок не найдено');
  return added;
}

function share(title, url) {
  vibe(12);
  var cleanUrl = safeUrl(url);
  if (navigator.share) {
    navigator.share({ title: title, url: cleanUrl }).catch(function() {});
  } else if (navigator.clipboard) {
    navigator.clipboard.writeText(title + ' — ' + cleanUrl)
      .then(function() { showToast('Ссылка скопирована 📋'); })
      .catch(function() { showToast('Не удалось скопировать'); });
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

function applySnapshotRates(ratesObj) {
  if (!ratesObj) return;
  if (ratesObj.current) {
    var usd = sanitizeRateEntry(ratesObj.current.USD);
    var eur = sanitizeRateEntry(ratesObj.current.EUR);
    var cny = sanitizeRateEntry(ratesObj.current.CNY);
    if (usd && eur) {
      state.currency = { USD: usd, EUR: eur, CNY: cny };
      updateCurrencyPill(usd.value, eur.value);
    }
  }
  if (ratesObj.history7d && Array.isArray(ratesObj.history7d.dates) && ratesObj.history7d.dates.length >= 2) {
    state.ratesHistory = ratesObj.history7d;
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
  fetch('https://www.cbr-xml-daily.ru/daily_json.js')
    .then(function(r) { return r.json(); })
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
      fetch(u).then(function(r) { return r.json(); }).then(function(d) {
        if (i === 0 && !state.currency && d.Valute) {
          state.currency = {
            USD: { value: +(d.Valute.USD.Value / (d.Valute.USD.Nominal || 1)).toFixed(2), prev: +(d.Valute.USD.Previous / (d.Valute.USD.Nominal || 1)).toFixed(2) },
            EUR: { value: +(d.Valute.EUR.Value / (d.Valute.EUR.Nominal || 1)).toFixed(2), prev: +(d.Valute.EUR.Previous / (d.Valute.EUR.Nominal || 1)).toFixed(2) },
            CNY: d.Valute.CNY ? { value: +(d.Valute.CNY.Value / (d.Valute.CNY.Nominal || 1)).toFixed(2), prev: +(d.Valute.CNY.Previous / (d.Valute.CNY.Nominal || 1)).toFixed(2) } : null
          };
        }
        dates.unshift(new Date(d.Date).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' }));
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

function applyWeatherObject(wObj) {
  if (!wObj || typeof wObj !== 'object') return;
  var clean = {
    city: typeof wObj.city === 'string' && wObj.city.trim() ? wObj.city.trim().slice(0, 60) : 'Москва',
    temp: safeFiniteNumber(wObj.temp, 0),
    feelsLike: safeFiniteNumber(wObj.feelsLike, safeFiniteNumber(wObj.temp, 0)),
    wind: Math.max(0, safeFiniteNumber(wObj.wind, 0)),
    code: Math.max(0, safeFiniteNumber(wObj.code, 0))
  };
  state.weather = clean;
  var info = weatherIconAndDesc(clean.code);
  var pill = document.getElementById('weather-pill');
  if (pill) pill.textContent = info.ic + ' ' + (clean.temp > 0 ? '+' : '') + clean.temp + '°';
}

function loadWeather(useGeo) {
  function fetchByCoords(lat, lon, cityLabel) {
    var u = 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon + '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m';
    fetch(u).then(function(r) { return r.json(); }).then(function(d) {
      if (d && d.current) {
        applyWeatherObject({
          city: cityLabel || 'Ваша локация',
          temp: Math.round(d.current.temperature_2m),
          feelsLike: Math.round(d.current.apparent_temperature),
          wind: Math.round(d.current.wind_speed_10m),
          code: d.current.weather_code
        });
        renderWeatherModal();
      }
    }).catch(function() {});
  }
  if (useGeo && navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      function(p) { fetchByCoords(p.coords.latitude, p.coords.longitude, 'По геопозиции'); showToast('Погода обновлена по геопозиции 📍'); },
      function() { fetchByCoords(55.7558, 37.6173, 'Москва'); showToast('Показана погода в Москве'); },
      { timeout: 3500 }
    );
  } else {
    fetchByCoords(55.7558, 37.6173, 'Москва');
  }
}

function openWeatherModal() {
  vibe(12);
  renderWeatherModal();
  openModal('weather-modal');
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

function setSortMode(sortKey) {
  if (sortKey !== 'hot' && sortKey !== 'latest' && sortKey !== 'bookmarks') return;
  var prevSortKey = state.sort;
  if (prevSortKey && typeof window !== 'undefined') {
    state.tabScrolls['sort_' + prevSortKey] = window.pageYOffset || document.documentElement.scrollTop || 0;
  }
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
  renderFeed();
  if (typeof window !== 'undefined') {
    requestAnimationFrame(function() {
      var savedY = state.tabScrolls['sort_' + sortKey];
      window.scrollTo({ top: typeof savedY === 'number' ? savedY : 0, behavior: 'instant' });
    });
  }
}

function applyHashRoute(isInit) {
  var h = (window.location.hash || '').replace('#', '').toLowerCase();
  if (h === 'hot' || h === 'latest' || h === 'bookmarks') {
    setSortMode(h);
    return false;
  }
  if (h === 'ai' || h === 'space' || h === 'science' || h === 'tech' || h === 'economy' || h === 'games' || h === 'world') {
    loadFeed(h.toUpperCase(), false);
    return true;
  }
  if (isInit) return false;
  return false;
}

/* ═══ PULL-TO-REFRESH, PWA INSTALL & KEYBOARD NAV ═══ */
function initPullToRefresh() {
  var ptr = document.getElementById('ptr-indicator');
  var ptrText = document.getElementById('ptr-text');
  if (!ptr) return;
  var startY = 0;
  var pulling = false;

  window.addEventListener('touchstart', function(e) {
    if (window.scrollY <= 2 && e.touches && e.touches.length === 1) {
      startY = e.touches[0].clientY;
      pulling = true;
    } else pulling = false;
  }, { passive: true });

  window.addEventListener('touchmove', function(e) {
    if (!pulling || !e.touches || !e.touches[0]) return;
    var dy = e.touches[0].clientY - startY;
    if (dy > 55 && window.scrollY <= 2) {
      ptr.classList.add('visible');
      if (ptrText) ptrText.textContent = dy > 95 ? 'Отпустите для обновления…' : 'Потяните для обновления…';
    }
  }, { passive: true });

  window.addEventListener('touchend', function(e) {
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

window.addEventListener('beforeinstallprompt', function(e) {
  e.preventDefault();
  state.deferredPrompt = e;
  var b = document.getElementById('pwa-install-banner');
  if (b && window.innerWidth < 768 && !safeSessionGet('pwa_d') && !isStandaloneMode()) {
    b.classList.add('is-visible');
  }
});

function triggerPwaInstall() {
  vibe(20);
  if (isStandaloneMode()) { showToast('Приложение News AI уже установлено ✓'); return; }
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
    if (!refreshing) { refreshing = true; window.location.reload(); }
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
  updateReadControlsUI();
  renderSourceChips();
  renderWatchlistChips();
  updateNetStatusBanner();

  if (isStandaloneMode()) {
    var btnSetInst = document.getElementById('btn-settings-install');
    if (btnSetInst) btnSetInst.textContent = '✓ Установлено';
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
  if (btnBrand) btnBrand.addEventListener('click', function() { setSortMode('hot'); loadFeed('ALL', true); });
  var btnCurrency = document.getElementById('currency-pill');
  if (btnCurrency) btnCurrency.addEventListener('click', openRatesModal);
  var btnWeather = document.getElementById('weather-pill');
  if (btnWeather) btnWeather.addEventListener('click', openWeatherModal);
  var btnRefresh = document.getElementById('btn-refresh');
  if (btnRefresh) btnRefresh.addEventListener('click', function() { loadFeed(state.cat, true); });
  var btnSettings = document.getElementById('btn-settings');
  if (btnSettings) btnSettings.addEventListener('click', function() {
    vibe(12);
    updateReadControlsUI();
    renderSourceChips();
    renderWatchlistChips();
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
    if (arrow) arrow.textContent = state.digestOpen ? 'Скрыть ▲' : 'Показать ▼';
  });
  var digestList = document.getElementById('digest-list');
  if (digestList) digestList.addEventListener('click', function(e) {
    var btn = e.target.closest('[data-digest-id]');
    if (btn) openReaderModal(btn.getAttribute('data-digest-id'), state.lastDigestIds);
  });

  // Progressive Load More
  var btnLoadMore = document.getElementById('btn-load-more');
  if (btnLoadMore) btnLoadMore.addEventListener('click', function() {
    vibe(10);
    state.renderLimit = (state.renderLimit || PAGE_SIZE) + PAGE_SIZE;
    renderFeed();
  });

  // Category tabs
  var tabsGrid = document.getElementById('tabs-grid');
  if (tabsGrid) tabsGrid.addEventListener('click', function(e) {
    var tab = e.target.closest('.tab[data-cat]');
    if (!tab) return;
    state.globalSearchActive = false;
    state.globalSearchItems = [];
    if (state.sort === 'bookmarks') setSortMode('hot');
    loadFeed(tab.getAttribute('data-cat'), false);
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

  // Search bar & global search across 8 categories
  var si = document.getElementById('search-input');
  var sc = document.getElementById('search-clear');
  var kbdHint = document.getElementById('search-kbd');
  var btnSearchAll = document.getElementById('btn-search-all');
  var debounce;
  if (si) {
    si.addEventListener('input', function() {
      state.query = si.value;
      if (!state.query.trim()) {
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

  // Reader modal delegation, Prev/Next & touch swipe
  var readerPrev = document.getElementById('reader-prev');
  if (readerPrev) readerPrev.addEventListener('click', function() { navigateReader(-1); });
  var readerNext = document.getElementById('reader-next');
  if (readerNext) readerNext.addEventListener('click', function() { navigateReader(1); });

  var readerBox = document.querySelector('#reader-modal .modal-reader');
  if (readerBox) {
    var rTouchX = 0;
    var rTouchY = 0;
    readerBox.addEventListener('touchstart', function(e) {
      if (e.touches && e.touches.length === 1) {
        rTouchX = e.touches[0].clientX;
        rTouchY = e.touches[0].clientY;
      }
    }, { passive: true });
    readerBox.addEventListener('touchend', function(e) {
      if (!e.changedTouches || !e.changedTouches[0]) return;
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

  window.addEventListener('scroll', function() {
    if (!state.loading && state.cat && state.sort !== 'bookmarks') {
      state.tabScrolls[state.cat] = window.pageYOffset || document.documentElement.scrollTop || 0;
    }
  }, { passive: true });

  var ratesBody = document.getElementById('rates-body');
  if (ratesBody) {
    ratesBody.addEventListener('click', function(e) {
      var tr = e.target.closest('tr[data-cur]');
      if (tr) selectCur(tr.getAttribute('data-cur'));
    });
    ratesBody.addEventListener('keydown', function(e) {
      if (e.key === 'Enter' || e.key === ' ') {
        var tr = e.target.closest('tr[data-cur]');
        if (tr) { e.preventDefault(); selectCur(tr.getAttribute('data-cur')); }
      }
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
    var closeBtn = e.target.closest('[data-close-modal]');
    if (closeBtn) { closeModal(closeBtn.getAttribute('data-close-modal')); return; }
    if (e.target && e.target.classList && e.target.classList.contains('modal-overlay')) closeModal(e.target.id);
  });

  document.addEventListener('keydown', function(e) {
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
  if (!applyHashRoute(true)) loadFeed('ALL', false);
});
