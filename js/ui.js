/**
 * NEWS AI v4.8.0 — UI Rendering, Digest, Incremental Feed, Modals, Briefing & HiDPI Chart
 * Strict CSP: zero inline style=/on*= attributes; all dynamic strings escaped via escHtml().
 */
'use strict';

var PAGE_SIZE = 20;

function uiIcon(name, cls) {
  return (typeof window !== 'undefined' && window.NewsIcons && typeof window.NewsIcons.svg === 'function')
    ? window.NewsIcons.svg(name, cls)
    : '';
}

function showToast(msg) {
  var el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(function() { el.classList.remove('show'); }, 2200);
}

function showSkeletons() {
  var feed = document.getElementById('news-feed');
  if (!feed) return;
  var s = '';
  for (var i = 0; i < 6; i++) {
    s += '<div class="skel"><div class="skel-line skel-w-32"></div><div class="skel-line skel-w-88"></div><div class="skel-line skel-w-65"></div><div class="skel-line skel-w-100"></div></div>';
  }
  feed.innerHTML = s;
  var moreWrap = document.getElementById('load-more-wrap');
  if (moreWrap) moreWrap.classList.add('is-hidden');
}

function updateCount(text) {
  var el = document.getElementById('feed-status');
  if (!el) return;
  el.textContent = text;
  var m = String(text || '').match(/(\d+)/);
  if (m) el.setAttribute('data-num', m[1]);
  else el.removeAttribute('data-num');
}

function updateReadControlsUI() {
  var hint = document.getElementById('read-count-hint');
  if (hint) hint.textContent = 'Прочитано: ' + state.readIds.length;
  var toggle = document.getElementById('btn-toggle-hide-read');
  if (toggle) toggle.setAttribute('aria-checked', state.hideRead ? 'true' : 'false');
  var dedupToggle = document.getElementById('btn-toggle-dedup-digest');
  if (dedupToggle) dedupToggle.setAttribute('aria-checked', state.dedupDigest ? 'true' : 'false');
}

function renderWatchlistChips() {
  var box = document.getElementById('watchlist-chips');
  if (!box) return;
  var list = Array.isArray(state.watchlist) ? state.watchlist : [];
  if (!list.length) {
    box.innerHTML = '<span class="setting-hint">Темы не добавлены</span>';
    return;
  }
  var html = '';
  for (var i = 0; i < list.length; i++) {
    var term = list[i];
    html += '<button type="button" class="watchlist-chip" data-watch-remove="' + escHtml(term) + '" aria-label="Удалить тему ' + escHtml(term) + '">' + uiIcon('star', 'ui-ic-sm ui-ic-fill') + ' ' + escHtml(term) + ' ' + uiIcon('x', 'ui-ic-sm') + '</button>';
  }
  box.innerHTML = html;
}

function renderBlocklistChips() {
  var box = document.getElementById('blocklist-chips');
  if (!box) return;
  var list = Array.isArray(state.blocklist) ? state.blocklist : [];
  if (!list.length) {
    box.innerHTML = '<span class="setting-hint">Минус-слова не добавлены</span>';
    return;
  }
  var html = '';
  for (var i = 0; i < list.length; i++) {
    var term = list[i];
    html += '<button type="button" class="blocklist-chip" data-block-remove="' + escHtml(term) + '" aria-label="Удалить минус-слово ' + escHtml(term) + '">' + uiIcon('x', 'ui-ic-sm') + ' ' + escHtml(term) + '</button>';
  }
  box.innerHTML = html;
}

function applyTabOrder() {
  var grid = document.getElementById('tabs-grid');
  if (!grid || !Array.isArray(state.tabOrder)) return;
  for (var i = 0; i < state.tabOrder.length; i++) {
    var cat = state.tabOrder[i];
    var btn = grid.querySelector('.tab[data-cat="' + cat + '"]');
    if (btn) grid.appendChild(btn);
  }
}

function isDefaultTabOrder(order) {
  var def = Array.isArray(CATEGORIES) ? CATEGORIES : ['ALL', 'WORLD', 'TECH', 'ECONOMY', 'SCIENCE', 'GAMES', 'AI', 'SPACE'];
  if (!Array.isArray(order) || order.length !== def.length) return true;
  for (var i = 0; i < def.length; i++) {
    if (order[i] !== def[i]) return false;
  }
  return true;
}

function renderTabOrderSettings() {
  var box = document.getElementById('tab-order-list');
  if (!box) return;
  var order = Array.isArray(state.tabOrder) ? state.tabOrder : CATEGORIES;
  var html = '';
  for (var i = 0; i < order.length; i++) {
    var cat = order[i];
    var label = (typeof CAT_LABELS !== 'undefined' && CAT_LABELS[cat]) ? CAT_LABELS[cat] : cat;
    html += '<div class="tab-order-item">' +
      '<span class="tab-order-name">' + (i + 1) + '. ' + escHtml(label) + '</span>' +
      '<div class="tab-order-btns">' +
        '<button type="button" class="tab-move-btn" data-tab-move="' + escHtml(cat) + '" data-delta="-1"' + (i === 0 ? ' disabled' : '') + ' aria-label="Поднять рубрику ' + escHtml(label) + '">' + uiIcon('arrow-up') + '</button>' +
        '<button type="button" class="tab-move-btn" data-tab-move="' + escHtml(cat) + '" data-delta="1"' + (i === order.length - 1 ? ' disabled' : '') + ' aria-label="Опустить рубрику ' + escHtml(label) + '">' + uiIcon('arrow-down') + '</button>' +
      '</div>' +
    '</div>';
  }
  box.innerHTML = html;
  var resetBtn = document.getElementById('btn-reset-tab-order');
  if (resetBtn) resetBtn.classList.toggle('is-hidden', isDefaultTabOrder(order));
}

function updateOfflinePackUI() {
  var el = document.getElementById('offline-pack-status');
  if (!el || typeof getOfflinePackStats !== 'function') return;
  var stats = getOfflinePackStats();
  if (stats.itemCount > 0) {
    var tsHint = (stats.meta && stats.meta.ts) ? (' · ' + formatShortTime(stats.meta.ts)) : '';
    el.textContent = 'Скачано: ' + stats.itemCount + ' ' + noun(stats.itemCount, 'статья', 'статьи', 'статей') +
      ' (' + stats.catsCount + ' ' + noun(stats.catsCount, 'рубрика', 'рубрики', 'рубрик') + ')' + tsHint;
  } else {
    el.textContent = 'Офлайн-пакет пуст (0 в кэше)';
  }
}

function updateSearchAllButton() {
  var bar = document.getElementById('search-all-bar');
  var btn = document.getElementById('btn-search-all');
  if (!btn) return;
  var show = (state.query.trim().length >= 2 || state.globalSearchActive) && state.sort !== 'bookmarks';
  if (bar) bar.classList.toggle('is-hidden', !show);
  btn.classList.toggle('is-hidden', !show);
  if (!show) return;
  if (state.globalSearchLoading) {
    btn.innerHTML = uiIcon('loader', 'ui-ic-spin') + ' Поиск по 8 рубрикам…';
    btn.disabled = true;
  } else if (state.globalSearchActive) {
    var catName = (typeof CAT_LABELS !== 'undefined' && CAT_LABELS[state.cat]) ? CAT_LABELS[state.cat] : state.cat;
    btn.innerHTML = uiIcon('undo') + ' Вернуться в рубрику «' + escHtml(catName) + '»';
    btn.disabled = false;
  } else {
    btn.innerHTML = uiIcon('search') + ' Искать во всех 8 рубриках';
    btn.disabled = false;
  }
}

function applyReadCardVisual(id) {
  var card = document.getElementById(safeIdAttr(id));
  if (card && !card.classList.contains('is-read')) {
    card.classList.add('is-read');
    var srcBox = card.querySelector('.card-source');
    if (srcBox && !srcBox.querySelector('.badge-read')) {
      var b = document.createElement('span');
      b.className = 'badge badge-read';
      b.innerHTML = uiIcon('check', 'ui-ic-sm') + ' Прочитано';
      srcBox.appendChild(b);
    }
  }
}

function renderSourceChips() {
  var box = document.getElementById('source-chips');
  if (!box) return;
  var sources = getAllKnownSources();
  var html = '';
  for (var i = 0; i < sources.length; i++) {
    var name = sources[i];
    var muted = isMutedSource(name);
    var ariaLbl = (muted ? 'Показать источник ' : 'Скрыть источник ') + name;
    html += '<button type="button" class="source-chip' + (muted ? ' muted' : '') + '" data-src="' + escHtml(name) + '" aria-pressed="' + (muted ? 'true' : 'false') + '" aria-label="' + escHtml(ariaLbl) + '">' +
      (muted ? uiIcon('x', 'ui-ic-sm') : uiIcon('check', 'ui-ic-sm')) + ' ' + escHtml(name) +
    '</button>';
  }
  box.innerHTML = html;
  var resetBtn = document.getElementById('btn-reset-sources');
  if (resetBtn) resetBtn.classList.toggle('is-hidden', state.mutedSources.length === 0);
}

function updateNetStatusBanner() {
  var banner = document.getElementById('net-status-banner');
  var txt = document.getElementById('net-status-text');
  if (!banner || !txt) return;

  var offline = state.isOffline || (typeof navigator !== 'undefined' && navigator.onLine === false);
  var stale = state.snapshotTs > 0 && (Date.now() - state.snapshotTs > STALE_SNAPSHOT_MS);

  if (offline) {
    var timeStr = state.snapshotTs ? ' · снапшот от ' + formatShortTime(state.snapshotTs) : ' · сохранённый кэш';
    txt.innerHTML = uiIcon('wifi-off') + ' Офлайн-режим' + escHtml(timeStr);
    banner.classList.remove('is-hidden');
  } else if (stale) {
    var exactTime = formatShortTime(state.snapshotTs);
    var rel = relTime(state.snapshotTs);
    var timeSuffix = exactTime ? (' (' + exactTime + ')') : '';
    if (rel === 'вчера') {
      txt.innerHTML = uiIcon('clock') + ' Кэш обновлён вчера' + escHtml(timeSuffix);
    } else if (/\d+\s*(?:мин|ч|дн)$/.test(rel)) {
      txt.innerHTML = uiIcon('clock') + ' Кэш обновлён ' + escHtml(rel) + ' назад' + escHtml(timeSuffix);
    } else {
      txt.innerHTML = uiIcon('clock') + ' Кэш от ' + escHtml(exactTime || rel);
    }
    banner.classList.remove('is-hidden');
  } else {
    banner.classList.add('is-hidden');
  }
}

function showSwUpdateBanner(worker) {
  if (!worker) return;
  state.waitingWorker = worker;
  var banner = document.getElementById('sw-update-banner');
  if (banner) banner.classList.remove('is-hidden');
}

function applySwUpdate() {
  if (state.waitingWorker) {
    state.waitingWorker.postMessage('SKIP_WAITING');
  } else {
    window.location.reload();
  }
}

/* ═══ COLLAPSIBLE «ТОП-5 ЗА ДЕНЬ» DIGEST ═══ */
function renderTopDigest(rankedItems) {
  var wrap = document.getElementById('top-digest');
  var listEl = document.getElementById('digest-list');
  var btn = document.getElementById('btn-digest-toggle');
  if (!wrap || !listEl || !btn) {
    if (typeof state !== 'undefined') state.lastDigestIds = [];
    return [];
  }

  var show = state.sort === 'hot' && !state.query.trim() && !state.globalSearchActive && Array.isArray(rankedItems) && rankedItems.length >= 5;
  if (!show) {
    wrap.classList.add('is-hidden');
    state.lastDigestIds = [];
    return [];
  }

  var titleEl = wrap.querySelector('.digest-title');
  if (titleEl) {
    var catTitle = (typeof CAT_LABELS !== 'undefined' && CAT_LABELS[state.cat]) ? CAT_LABELS[state.cat] : state.cat;
    titleEl.innerHTML = uiIcon('award') + ' ' + escHtml(state.cat === 'ALL' ? 'Топ-5 за день' : ('Топ-5: ' + catTitle));
  }

  var now = Date.now();
  var dayMs = 86400000;
  var threeDaysMs = 3 * dayMs;
  var picks = [];
  var pickedIds = Object.create(null);
  var usedSources = Object.create(null);

  function addPick(cand, enforceUniqueSrc) {
    if (!cand || pickedIds[cand.id]) return;
    if (enforceUniqueSrc && usedSources[cand.src]) return;
    pickedIds[cand.id] = true;
    usedSources[cand.src] = true;
    picks.push(cand);
  }

  // Pass 1: 24h window, max 1 article per publisher
  for (var i = 0; i < rankedItems.length && picks.length < 5; i++) {
    if (now - (rankedItems[i].date || 0) <= dayMs) addPick(rankedItems[i], true);
  }
  // Pass 2: 72h backfill (unused sources first, then remaining)
  for (var j = 0; j < rankedItems.length && picks.length < 5; j++) {
    if (now - (rankedItems[j].date || 0) <= threeDaysMs) addPick(rankedItems[j], true);
  }
  for (var k = 0; k < rankedItems.length && picks.length < 5; k++) {
    if (now - (rankedItems[k].date || 0) <= threeDaysMs) addPick(rankedItems[k], false);
  }
  // Pass 3: remaining items (unused sources first, then any)
  for (var m = 0; m < rankedItems.length && picks.length < 5; m++) {
    addPick(rankedItems[m], true);
  }
  for (var n = 0; n < rankedItems.length && picks.length < 5; n++) {
    addPick(rankedItems[n], false);
  }

  state.lastDigestIds = picks.map(function(x) { return x.id; });

  var html = '';
  for (var p = 0; p < picks.length; p++) {
    var it = picks[p];
    var isForeign = (it.lang === 'en' || !hasRussianText(it.title));
    var translated = isForeign && hasRussianText(it.titleRu);
    var rawTitle = translated ? it.titleRu : it.title;
    var cb = detectAndCleanClickbait(rawTitle, it.descRu || it.desc);
    var toneCls = getSourceToneClass(it.src);
    html += '<button type="button" class="digest-item" data-digest-id="' + escHtml(it.id) + '">' +
      '<span class="digest-num">' + (p + 1) + '</span>' +
      '<span class="digest-text">' +
        '<span class="digest-item-title">' + escHtml(cb.cleanTitle) + '</span>' +
        '<span class="digest-item-meta"><span class="badge badge-source ' + toneCls + '">' + escHtml(it.src) + '</span> · ' + escHtml(relTime(it.date)) + '</span>' +
      '</span>' +
    '</button>';
  }
  listEl.innerHTML = html;
  wrap.classList.remove('is-hidden');
  wrap.classList.toggle('is-collapsed', !state.digestOpen);
  btn.setAttribute('aria-expanded', state.digestOpen ? 'true' : 'false');
  var arrow = btn.querySelector('.digest-chevron');
  if (arrow) arrow.innerHTML = state.digestOpen ? ('Скрыть ' + uiIcon('chevron-up', 'ui-ic-sm')) : ('Показать ' + uiIcon('chevron-down', 'ui-ic-sm'));
  return state.lastDigestIds;
}

/* ═══ MAIN FEED RENDER (Progressive 20+20+20, Incremental Append) ═══ */
function renderCardHtml(it, idx, isTop) {
  var bm = isBookmarked(it.id);
  var read = isRead(it.id);
  var isForeign = (it.lang === 'en' || !hasRussianText(it.title));
  var translated = isForeign && hasRussianText(it.titleRu);
  var rawTitle = (translated ? it.titleRu : it.title);
  var displayDesc = (translated && hasRussianText(it.descRu) ? it.descRu : (it.descRu || it.desc));

  var cb = detectAndCleanClickbait(rawTitle, displayDesc);
  var displayTitle = cb.cleanTitle;
  var cleanBadge = cb.isClickbait ? '<span class="badge badge-clean" title="Оригинал: ' + escHtml(cb.origTitle) + '">' + uiIcon('sparkles', 'ui-ic-sm') + ' Без кликбейта</span>' : '';
  var watchBadge = (typeof matchesWatchlist === 'function' && matchesWatchlist(it)) ? '<span class="badge badge-watch">' + uiIcon('star', 'ui-ic-sm ui-ic-fill') + ' Ваша тема</span>' : '';
  var catBadge = (state.globalSearchActive && it._cat)
    ? '<span class="badge badge-cat">' + escHtml((typeof CAT_LABELS !== 'undefined' && CAT_LABELS[it._cat]) ? CAT_LABELS[it._cat] : it._cat) + '</span>'
    : '';

  var hrefUrl = escHtml(safeUrl(it.link));
  var rawImg = it.img ? (typeof safeImgUrl === 'function' ? safeImgUrl(it.img) : safeUrl(it.img)) : '';
  var imgUrl = (rawImg && rawImg !== '#') ? escHtml(rawImg) : '';
  var hasCluster = it.clusterCount && it.clusterCount > 1;
  var alsoText = (Array.isArray(it.alsoSources) && it.alsoSources.length) ? 'Сюжет: также в ' + escHtml(it.alsoSources.join(', ')) : '';
  var toneCls = getSourceToneClass(it.src);
  var cardCls = 'news-card' + (isTop ? ' top-card' : '') + (read ? ' is-read' : '') + (idx === state.focusedCardIdx ? ' kb-focus' : '');

  return '<article class="' + cardCls + '" id="' + safeIdAttr(it.id) + '" data-card-id="' + escHtml(it.id) + '">' +
    '<div>' +
      '<div class="card-meta">' +
        '<div class="card-source">' +
          '<span class="badge badge-source ' + toneCls + '">' + escHtml(it.src) + '</span>' +
          catBadge +
          watchBadge +
          (hasCluster ? '<span class="badge badge-cluster">' + uiIcon('flame', 'ui-ic-sm') + ' Сюжет · ' + Number(it.clusterCount) + ' ист.</span>' : '') +
          (isForeign ? (translated ? '<span class="badge badge-translated">RU Перевод</span>' : '<span class="badge badge-lang">EN</span>') : '') +
          (read ? '<span class="badge badge-read">' + uiIcon('check', 'ui-ic-sm') + ' Прочитано</span>' : '') +
          cleanBadge +
        '</div>' +
        '<span class="card-time">' + escHtml(relTime(it.date)) + '</span>' +
      '</div>' +
      '<div class="card-body">' +
        '<div class="card-text">' +
          '<a href="' + hrefUrl + '" target="_blank" rel="noopener noreferrer" class="card-title" data-action="reader" data-id="' + escHtml(it.id) + '" data-read-id="' + escHtml(it.id) + '">' + escHtml(displayTitle) + '</a>' +
          (displayDesc ? '<p class="card-desc">' + escHtml(displayDesc) + '</p>' : '') +
          (alsoText ? '<div class="card-also">' + alsoText + '</div>' : '') +
        '</div>' +
        (imgUrl ? '<img src="' + imgUrl + '" alt="" class="card-img" loading="lazy" referrerpolicy="no-referrer" data-action="reader" data-id="' + escHtml(it.id) + '">' : '') +
      '</div>' +
    '</div>' +
    '<div class="card-actions">' +
      '<div class="actions-left">' +
        '<button type="button" class="act" data-action="reader" data-id="' + escHtml(it.id) + '" aria-label="Быстрая сводка статьи">' + uiIcon('book-open') + ' Сводка</button>' +
        '<button type="button" class="act' + (bm ? ' active' : '') + '" data-action="bookmark" data-id="' + escHtml(it.id) + '" aria-pressed="' + (bm ? 'true' : 'false') + '">' + uiIcon('bookmark', bm ? 'ui-ic-fill' : '') + (bm ? ' Сохранено' : ' В закладки') + '</button>' +
        '<button type="button" class="act" data-action="share" data-id="' + escHtml(it.id) + '" aria-label="Поделиться ссылкой">' + uiIcon('share') + '</button>' +
      '</div>' +
      '<a href="' + hrefUrl + '" target="_blank" rel="noopener noreferrer" class="card-link" data-read-id="' + escHtml(it.id) + '">Источник ' + uiIcon('external-link', 'ui-ic-sm') + '</a>' +
    '</div>' +
  '</article>';
}

function updateLoadMoreUI(total, sliceEnd) {
  var moreWrap = document.getElementById('load-more-wrap');
  var moreBtn = document.getElementById('btn-load-more');
  if (!moreWrap || !moreBtn) return;
  var remaining = total - sliceEnd;
  if (remaining > 0) {
    var nextChunk = Math.min(PAGE_SIZE, remaining);
    moreBtn.textContent = 'Показать ещё ' + nextChunk + ' (осталось ' + remaining + ')';
    moreWrap.classList.remove('is-hidden');
  } else {
    moreWrap.classList.add('is-hidden');
  }
}

function appendMoreFeedCards() {
  var feed = document.getElementById('news-feed');
  if (!feed || !Array.isArray(state.visibleItems) || !state.visibleItems.length) return;
  var total = state.visibleItems.length;
  var prevEnd = Math.min(total, Math.max(PAGE_SIZE, state.renderLimit || PAGE_SIZE));
  state.renderLimit = prevEnd + PAGE_SIZE;
  var nextEnd = Math.min(total, state.renderLimit);
  if (nextEnd <= prevEnd) {
    updateLoadMoreUI(total, nextEnd);
    return;
  }
  var appendHtml = '';
  for (var i = prevEnd; i < nextEnd; i++) {
    appendHtml += renderCardHtml(state.visibleItems[i], i, false);
  }
  feed.insertAdjacentHTML('beforeend', appendHtml);
  updateLoadMoreUI(total, nextEnd);
}

function renderFeed() {
  var feed = document.getElementById('news-feed');
  var moreWrap = document.getElementById('load-more-wrap');
  if (!feed) return;

  updateSearchAllButton();

  var isBookmarksMode = (state.sort === 'bookmarks');
  if (state.loading && !isBookmarksMode && !state.globalSearchActive && !state.items.length) return;
  var sourceArray = isBookmarksMode
    ? state.bookmarks.slice()
    : (state.globalSearchActive ? state.globalSearchItems.slice() : state.items.slice());
  var preFilterCount = sourceArray.length;

  if (!isBookmarksMode) {
    if (state.mutedSources.length > 0) {
      sourceArray = sourceArray.filter(function(it) { return !isMutedSource(it.src); });
    }
    if (Array.isArray(state.blocklist) && state.blocklist.length > 0 && typeof matchesBlocklist === 'function') {
      sourceArray = sourceArray.filter(function(it) { return !matchesBlocklist(it); });
    }
    if (state.hideRead) {
      sourceArray = sourceArray.filter(function(it) { return !isRead(it.id); });
    }
  }

  if (state.query.trim()) {
    var q = state.query.trim().toLowerCase();
    sourceArray = sourceArray.filter(function(it) {
      return (it.titleRu || '').toLowerCase().indexOf(q) >= 0 ||
             (it.title || '').toLowerCase().indexOf(q) >= 0 ||
             (it.descRu || '').toLowerCase().indexOf(q) >= 0 ||
             (it.desc || '').toLowerCase().indexOf(q) >= 0 ||
             (it.src || '').toLowerCase().indexOf(q) >= 0;
    });
  }

  if (!sourceArray.length) {
    state.visibleItems = [];
    state.focusedCardIdx = -1;
    renderTopDigest([]);
    if (moreWrap) moreWrap.classList.add('is-hidden');
    if (isBookmarksMode && !state.query.trim()) {
      feed.innerHTML = '<div class="empty"><div class="empty-icon">' + uiIcon('bookmark', 'ui-ic-lg') + '</div><div class="empty-title">Закладок пока нет</div><p class="empty-sub">Сохраняйте важные статьи кнопкой «В закладки»</p></div>';
      updateCount('0 закладок');
    } else if (!isBookmarksMode && !state.query.trim() && preFilterCount > 0 && (state.hideRead || state.mutedSources.length > 0 || (state.blocklist && state.blocklist.length > 0))) {
      var filterReason = (state.hideRead && state.mutedSources.length === 0 && (!state.blocklist || state.blocklist.length === 0))
        ? 'Все новости в рубрике уже прочитаны'
        : 'Все новости скрыты активными фильтрами';
      feed.innerHTML = '<div class="empty"><div class="empty-icon">' + uiIcon('check-circle', 'ui-ic-lg') + '</div><div class="empty-title">' + filterReason + '</div><p class="empty-sub">Вы можете сбросить фильтры и вернуть полную ленту</p><div class="empty-actions"><button type="button" class="btn-primary" data-action="reset-filters">Показать все</button></div></div>';
      updateCount('0 из ' + preFilterCount);
    } else {
      feed.innerHTML = '<div class="empty"><div class="empty-icon">' + uiIcon('search', 'ui-ic-lg') + '</div><div class="empty-title">Ничего не найдено</div><p class="empty-sub">Попробуйте изменить поисковый запрос</p></div>';
      updateCount('0');
    }
    return;
  }

  if (state.sort === 'hot') {
    sourceArray = rankAndDiversify(sourceArray, state.globalSearchActive ? 'ALL' : state.cat);
  } else if (state.sort === 'latest') {
    sourceArray.sort(function(a, b) { return b.date - a.date; });
  }

  var digestIds = renderTopDigest(sourceArray);
  var feedItems = sourceArray;
  if (state.dedupDigest && digestIds.length > 0 && state.sort === 'hot' && !state.query.trim() && !state.globalSearchActive) {
    var deduped = sourceArray.filter(function(it) { return digestIds.indexOf(it.id) < 0; });
    if (deduped.length > 0) feedItems = deduped;
  }

  state.visibleItems = feedItems;

  var total = feedItems.length;
  var limit = Math.max(PAGE_SIZE, state.renderLimit || PAGE_SIZE);
  var sliceEnd = Math.min(total, limit);
  if (state.focusedCardIdx >= sliceEnd) state.focusedCardIdx = -1;

  if (isBookmarksMode) {
    updateCount(total + ' ' + noun(total, 'закладка', 'закладки', 'закладок'));
  } else {
    updateCount(total + ' ' + noun(total, 'новость', 'новости', 'новостей'));
  }

  var html = '';
  for (var i = 0; i < sliceEnd; i++) {
    var top = (state.sort === 'hot' && i === 0 && !state.query.trim() && !state.globalSearchActive);
    html += renderCardHtml(feedItems[i], i, top);
  }
  feed.innerHTML = html;
  updateLoadMoreUI(total, sliceEnd);
}

/* ═══ READER MODAL ═══ */
function openReaderModal(id, contextIds) {
  var it = findItem(id);
  if (!it) return;
  vibe(12);

  if (Array.isArray(contextIds) && contextIds.length > 0) {
    state.readerContextIds = contextIds.slice();
  } else {
    var vis = Array.isArray(state.visibleItems) ? state.visibleItems.map(function(x) { return x.id; }) : [];
    state.readerContextIds = vis.indexOf(id) >= 0 ? vis : [id];
  }
  state.readerContextIdx = state.readerContextIds.indexOf(id);

  if (state.hideRead && state.sort !== 'bookmarks') {
    markAsRead(id, true);
    applyReadCardVisual(id);
    state.pendingReadRerender = true;
  } else {
    markAsRead(id);
  }

  state.readerItemId = id;
  state.readerLang = 'ru';
  renderReaderModal(it);
  openModal('reader-modal');

  var modalBox = document.querySelector('#reader-modal .modal-reader');
  if (modalBox) modalBox.scrollTop = 0;

  var isForeign = (it.lang === 'en' || !hasRussianText(it.title));
  if (isForeign && !hasRussianText(it.fullTextRu)) {
    var rawText = it.fullText || it.desc || '';
    Promise.all([
      hasRussianText(it.titleRu) ? Promise.resolve(it.titleRu) : translate(it.title),
      translate(rawText)
    ]).then(function(res) {
      if (hasRussianText(res[0])) it.titleRu = res[0];
      if (hasRussianText(res[1])) it.fullTextRu = res[1];
      if (state.readerItemId === it.id && state.readerLang === 'ru') {
        updateReaderTranslatedFields(it);
      }
    });
  }
}

function navigateReader(delta) {
  if (!Array.isArray(state.readerContextIds) || !state.readerContextIds.length) return;
  var nextIdx = state.readerContextIdx + delta;
  if (nextIdx < 0 || nextIdx >= state.readerContextIds.length) return;
  var nextId = state.readerContextIds[nextIdx];
  if (!nextId) return;
  openReaderModal(nextId, state.readerContextIds);
}

function renderReaderTldr(tldrEl, it, lang) {
  if (!tldrEl) return;
  var facts = extractThreeFacts(it, lang);
  if (facts.length > 0) {
    var tldrHtml = '<div class="tldr-box">' +
      '<div class="tldr-head"><span class="tldr-badge">' + uiIcon('zap', 'ui-ic-sm') + ' 3 главных факта</span><span class="tldr-time">Чтение за 15 секунд</span></div>' +
      '<div class="tldr-items">';
    for (var f = 0; f < facts.length; f++) {
      tldrHtml += '<div class="tldr-item"><span class="tldr-num">' + facts[f].num + '</span>' +
        '<div class="tldr-content"><div class="tldr-label">' + escHtml(facts[f].label) + '</div><div class="tldr-text">' + escHtml(facts[f].text) + '</div></div></div>';
    }
    tldrHtml += '</div></div>';
    tldrEl.innerHTML = tldrHtml;
    tldrEl.classList.remove('is-hidden');
  } else {
    tldrEl.innerHTML = '';
    tldrEl.classList.add('is-hidden');
  }
}

function updateReaderTranslatedFields(it) {
  var titleEl = document.getElementById('reader-title');
  var tldrEl = document.getElementById('reader-tldr');
  var bodyEl = document.getElementById('reader-body');
  if (!titleEl || !bodyEl) return;

  var titleTxt = hasRussianText(it.titleRu) ? it.titleRu : it.title;
  var bodyTxt = hasRussianText(it.fullTextRu)
    ? it.fullTextRu
    : (hasRussianText(it.descRu) ? it.descRu : (it.fullText || it.desc || ''));
  var cb = detectAndCleanClickbait(titleTxt, bodyTxt);

  titleEl.textContent = cb.cleanTitle;
  renderReaderTldr(tldrEl, it, state.readerLang);
  bodyEl.textContent = bodyTxt;
}

function renderReaderModal(it) {
  var metaEl = document.getElementById('reader-meta');
  var titleEl = document.getElementById('reader-title');
  var tldrEl = document.getElementById('reader-tldr');
  var perspEl = document.getElementById('reader-perspectives');
  var tlEl = document.getElementById('reader-timeline');
  var bodyEl = document.getElementById('reader-body');
  var vpnEl = document.getElementById('reader-vpn-note');
  var actEl = document.getElementById('reader-actions');
  if (!titleEl || !bodyEl) return;

  var bm = isBookmarked(it.id);
  var isForeign = (it.lang === 'en' || !hasRussianText(it.title));
  var isViewRu = (state.readerLang === 'ru');
  var titleTxt = '';
  var bodyTxt = '';

  if (isForeign && !isViewRu) {
    titleTxt = it.title;
    bodyTxt = it.fullText || it.desc || 'Full text available at original source.';
  } else {
    titleTxt = hasRussianText(it.titleRu) ? it.titleRu : it.title;
    if (hasRussianText(it.fullTextRu)) bodyTxt = it.fullTextRu;
    else if (hasRussianText(it.descRu)) bodyTxt = it.descRu;
    else if (isForeign) bodyTxt = 'Выполняется перевод сводки на русский язык…\n\n' + (it.fullText || it.desc || '');
    else bodyTxt = it.fullText || it.desc || 'Подробный текст доступен по ссылке в источнике.';
  }

  var hasRuTitle = hasRussianText(it.titleRu);
  var cb = detectAndCleanClickbait(titleTxt, bodyTxt);
  var cleanBadge = cb.isClickbait ? '<span class="badge badge-clean" title="Оригинал: ' + escHtml(cb.origTitle) + '">' + uiIcon('sparkles', 'ui-ic-sm') + ' Без кликбейта</span>' : '';
  var watchBadge = (typeof matchesWatchlist === 'function' && matchesWatchlist(it)) ? '<span class="badge badge-watch">' + uiIcon('star', 'ui-ic-sm ui-ic-fill') + ' Ваша тема</span>' : '';
  var toneCls = getSourceToneClass(it.src);

  if (metaEl) {
    metaEl.innerHTML = '<span class="badge badge-source ' + toneCls + '">' + escHtml(it.src) + '</span>' +
      watchBadge +
      (isForeign ? '<span class="badge ' + (isViewRu && hasRuTitle ? 'badge-translated' : 'badge-lang') + '">' + (isViewRu && hasRuTitle ? 'RU Перевод' : (isViewRu ? 'EN' : 'EN Оригинал')) + '</span>' : '') +
      cleanBadge +
      '<span class="card-time">' + escHtml(relTime(it.date)) + '</span>';
  }

  var prevBtn = document.getElementById('reader-prev');
  var nextBtn = document.getElementById('reader-next');
  var counterEl = document.getElementById('reader-counter');
  var ctxLen = Array.isArray(state.readerContextIds) ? state.readerContextIds.length : 0;
  var ctxIdx = state.readerContextIdx;
  if (counterEl) {
    counterEl.textContent = (ctxLen > 0 && ctxIdx >= 0) ? ((ctxIdx + 1) + ' / ' + ctxLen) : '1 / 1';
  }
  if (prevBtn) prevBtn.disabled = !(ctxLen > 0 && ctxIdx > 0);
  if (nextBtn) nextBtn.disabled = !(ctxLen > 0 && ctxIdx >= 0 && ctxIdx < ctxLen - 1);

  titleEl.textContent = cb.cleanTitle;
  renderReaderTldr(tldrEl, it, state.readerLang);

  var activePool = state.globalSearchActive
    ? state.globalSearchItems
    : (state.sort === 'bookmarks' ? state.bookmarks : state.items);
  var timeline = buildStoryTimeline(it, activePool);

  var perspShown = false;
  if (perspEl) {
    var perspList = (Array.isArray(it.clusterItems) && it.clusterItems.length >= 2)
      ? it.clusterItems
      : (timeline.length >= 2 ? timeline : []);
    if (perspList.length >= 2) {
      perspShown = true;
      var pHtml = '<div class="perspectives-box">' +
        '<div class="perspectives-head"><span class="perspectives-badge">' + uiIcon('scale', 'ui-ic-sm') + ' Как об этом пишут разные СМИ</span><span class="perspectives-count">' + perspList.length + ' ист.</span></div>' +
        '<div class="perspectives-grid">';
      for (var pi = 0; pi < Math.min(4, perspList.length); pi++) {
        var pItem = perspList[pi];
        var pSrc = pItem.src || it.src;
        var pTone = getSourceToneClass(pSrc);
        var pTitle = pItem.title || it.titleRu || it.title;
        var pLink = safeUrl(pItem.link);
        var pTime = pItem.date ? relTime(pItem.date) : (pItem.time || '');
        pHtml += '<div class="perspective-card">' +
          '<div class="perspective-meta"><span class="badge badge-source ' + pTone + '">' + escHtml(pSrc) + '</span>' +
          (pTime ? '<span class="perspective-time">' + escHtml(pTime) + '</span>' : '') +
          '</div>' +
          (pLink !== '#'
            ? '<a href="' + escHtml(pLink) + '" target="_blank" rel="noopener noreferrer" class="perspective-title">' + escHtml(pTitle) + ' ' + uiIcon('external-link', 'ui-ic-sm') + '</a>'
            : '<div class="perspective-title">' + escHtml(pTitle) + '</div>') +
        '</div>';
      }
      pHtml += '</div></div>';
      perspEl.innerHTML = pHtml;
      perspEl.classList.remove('is-hidden');
    } else {
      perspEl.innerHTML = '';
      perspEl.classList.add('is-hidden');
    }
  }

  if (tlEl) {
    // Avoid duplicating the exact same clusterItems list back-to-back with #reader-perspectives
    var hasDistinctTimeline = timeline.length > 0 && !perspShown;
    if (perspShown && timeline.length > 0 && Array.isArray(it.clusterItems) && it.clusterItems.length >= 2) {
      var pKeySet = Object.create(null);
      for (var pk = 0; pk < it.clusterItems.length; pk++) {
        pKeySet[(it.clusterItems[pk].link || '') + '|' + (it.clusterItems[pk].src || '')] = true;
      }
      for (var tk = 0; tk < timeline.length; tk++) {
        if (!pKeySet[(timeline[tk].link || '') + '|' + (timeline[tk].src || '')]) {
          hasDistinctTimeline = true;
          break;
        }
      }
    }
    if (hasDistinctTimeline) {
      var tlHtml = '<div class="timeline-box">' +
        '<div class="timeline-head"><span class="timeline-badge">' + uiIcon('clock', 'ui-ic-sm') + ' Хроника сюжета</span><span class="timeline-count">' + timeline.length + ' ' + noun(timeline.length, 'этап', 'этапа', 'этапов') + ' развития</span></div>' +
        '<div class="timeline-items">';
      for (var t = 0; t < timeline.length; t++) {
        var tlLink = timeline[t].link && timeline[t].link !== '#' ? escHtml(safeUrl(timeline[t].link)) : '';
        var tlTitleHtml = tlLink
          ? '<a href="' + tlLink + '" target="_blank" rel="noopener noreferrer" class="timeline-link">' + escHtml(timeline[t].title) + ' ' + uiIcon('external-link', 'ui-ic-sm') + '</a>'
          : escHtml(timeline[t].title);
        tlHtml += '<div class="timeline-item"><div class="timeline-marker' + (timeline[t].isCurrent ? ' active' : '') + '"></div>' +
          '<div class="timeline-body"><div class="timeline-meta"><span class="timeline-src">' + escHtml(timeline[t].src) + '</span> · <span class="timeline-time">' + escHtml(timeline[t].time) + '</span></div>' +
          '<div class="timeline-title">' + tlTitleHtml + '</div></div></div>';
      }
      tlHtml += '</div></div>';
      tlEl.innerHTML = tlHtml;
      tlEl.classList.remove('is-hidden');
    } else {
      tlEl.innerHTML = '';
      tlEl.classList.add('is-hidden');
    }
  }

  bodyEl.textContent = bodyTxt;
  if (vpnEl) vpnEl.classList.toggle('is-hidden', !it.vpnHint);

  if (actEl) {
    var hrefUrl = escHtml(safeUrl(it.link));
    var langToggleBtn = isForeign ?
      '<button type="button" class="act act-lang" data-reader-action="toggle-lang" data-id="' + escHtml(it.id) + '">' +
        (isViewRu ? 'EN Оригинал' : 'RU Перевод') +
      '</button>' : '';

    actEl.innerHTML =
      '<div class="actions-left">' +
        '<button type="button" class="act' + (bm ? ' active' : '') + '" data-reader-action="bookmark" data-id="' + escHtml(it.id) + '" aria-pressed="' + (bm ? 'true' : 'false') + '">' + uiIcon('bookmark', bm ? 'ui-ic-fill' : '') + (bm ? ' Сохранено' : ' В закладки') + '</button>' +
        langToggleBtn +
        '<button type="button" class="act" data-reader-action="share" data-id="' + escHtml(it.id) + '">' + uiIcon('share') + ' Поделиться</button>' +
      '</div>' +
      '<a href="' + hrefUrl + '" target="_blank" rel="noopener noreferrer" class="btn-primary">Читать оригинал ' + uiIcon('external-link', 'ui-ic-sm') + '</a>';
  }
}

/* ═══ SMART BRIEFING MODAL (Дайджест за 60 секунд) ═══ */
function renderBriefingModal() {
  var bodyEl = document.getElementById('briefing-body');
  var actEl = document.getElementById('briefing-actions');
  var sumEl = document.getElementById('briefing-widgets-summary');
  var progEl = document.getElementById('briefing-progress');
  var counterEl = document.getElementById('briefing-counter');
  var prevBtn = document.getElementById('briefing-prev');
  var nextBtn = document.getElementById('briefing-next');
  if (!bodyEl) return;

  if (sumEl) {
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

  var slides = Array.isArray(state.briefingSlides) ? state.briefingSlides : [];
  if (!slides.length) {
    if (progEl) { progEl.max = 1; progEl.value = 0; }
    if (counterEl) counterEl.textContent = '0 / 0';
    if (prevBtn) prevBtn.disabled = true;
    if (nextBtn) nextBtn.disabled = true;
    bodyEl.innerHTML = '<div class="empty"><div class="empty-icon">' + uiIcon('zap', 'ui-ic-lg') + '</div><div class="empty-title">Нет статей для дайджеста</div><p class="empty-sub">Обновите ленту или скачайте офлайн-пакет</p></div>';
    if (actEl) actEl.innerHTML = '';
    return;
  }

  var idx = Math.max(0, Math.min(slides.length - 1, state.briefingIdx || 0));
  state.briefingIdx = idx;
  var slide = slides[idx];
  var it = slide.item;
  var catLabel = (typeof CAT_LABELS !== 'undefined' && CAT_LABELS[slide.cat]) ? CAT_LABELS[slide.cat] : slide.cat;

  if (progEl) {
    progEl.max = slides.length;
    progEl.value = idx + 1;
  }
  if (counterEl) counterEl.textContent = (idx + 1) + ' / ' + slides.length;
  if (prevBtn) prevBtn.disabled = (idx <= 0);
  if (nextBtn) nextBtn.disabled = (idx >= slides.length - 1);

  var isForeign = (it.lang === 'en' || !hasRussianText(it.title));
  var titleTxt = (isForeign && hasRussianText(it.titleRu)) ? it.titleRu : it.title;
  var descTxt = (isForeign && hasRussianText(it.descRu)) ? it.descRu : (it.descRu || it.desc || '');
  var cb = detectAndCleanClickbait(titleTxt, descTxt);
  var toneCls = getSourceToneClass(it.src);
  var facts = extractThreeFacts(it, 'ru');

  var factsHtml = '';
  if (facts.length > 0) {
    factsHtml = '<div class="tldr-box"><div class="tldr-items">';
    for (var f = 0; f < facts.length; f++) {
      factsHtml += '<div class="tldr-item"><span class="tldr-num">' + facts[f].num + '</span>' +
        '<div class="tldr-content"><div class="tldr-label">' + escHtml(facts[f].label) + '</div><div class="tldr-text">' + escHtml(facts[f].text) + '</div></div></div>';
    }
    factsHtml += '</div></div>';
  }

  var bHtml = '<div class="briefing-slide-meta">' +
    '<span class="badge badge-cat">' + escHtml(catLabel) + '</span>' +
    '<span class="badge badge-source ' + toneCls + '">' + escHtml(it.src) + '</span>' +
    '<span class="card-time">' + escHtml(relTime(it.date)) + '</span>' +
  '</div>' +
  '<h4 class="briefing-slide-title">' + escHtml(cb.cleanTitle) + '</h4>' +
  factsHtml +
  (descTxt ? '<p class="briefing-slide-desc">' + escHtml(descTxt) + '</p>' : '');

  bodyEl.innerHTML = bHtml;

  if (actEl) {
    var hrefUrl = escHtml(safeUrl(it.link));
    var bm = isBookmarked(it.id);
    actEl.innerHTML =
      '<div class="actions-left">' +
        '<button type="button" class="act" data-briefing-action="open-reader" data-id="' + escHtml(it.id) + '">' + uiIcon('book-open') + ' Подробнее</button>' +
        '<button type="button" class="act' + (bm ? ' active' : '') + '" data-briefing-action="bookmark" data-id="' + escHtml(it.id) + '" aria-pressed="' + (bm ? 'true' : 'false') + '">' + uiIcon('bookmark', bm ? 'ui-ic-fill' : '') + (bm ? ' Сохранено' : ' В закладки') + '</button>' +
      '</div>' +
      '<a href="' + hrefUrl + '" target="_blank" rel="noopener noreferrer" class="btn-primary">Источник ' + uiIcon('external-link', 'ui-ic-sm') + '</a>';
  }
}

/* ═══ RATES & WEATHER MODALS ═══ */
function renderRatesModal() {
  var body = document.getElementById('rates-body');
  var c = state.currency;
  if (body && c) {
    var rows = [
      { sym: '$', label: 'USD · Доллар США', data: c.USD, key: 'usd' },
      { sym: '€', label: 'EUR · Евро',        data: c.EUR, key: 'eur' },
      { sym: '¥', label: 'CNY · Юань',        data: c.CNY, key: 'cny' }
    ];
    var h = '';
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (!r.data) continue;
      var val = Number(r.data.value);
      if (!Number.isFinite(val)) continue;
      var prev = Number(r.data.prev);
      var diff = Number.isFinite(prev) ? (val - prev) : 0;
      var activeCls = (state.selectedCur === r.key) ? 'rate-row active' : 'rate-row';
      var diffCls = diff > 0 ? 'rate-diff-up' : (diff < 0 ? 'rate-diff-down' : 'rate-diff-flat');
      h += '<tr class="' + activeCls + '" data-cur="' + r.key + '">' +
        '<td><button type="button" class="rate-row-btn" data-cur="' + r.key + '" aria-pressed="' + (state.selectedCur === r.key ? 'true' : 'false') + '" aria-label="Показать график ' + r.label + '"><span class="cur-sym">' + r.sym + '</span>' + r.label + '</button></td>' +
        '<td><b>' + val.toFixed(2) + ' ₽</b></td>' +
        '<td class="rate-diff ' + diffCls + '">' + (diff > 0 ? '+' : '') + diff.toFixed(2) + '</td>' +
      '</tr>';
    }
    body.innerHTML = h;
  }
  var title = document.getElementById('chart-title');
  if (title) title.textContent = 'Динамика ' + state.selectedCur.toUpperCase() + ' / 7 дней (₽)';
  requestAnimationFrame(function() { drawChart(state.ratesHistory, state.selectedCur); });
}

function drawChart(h, cur) {
  var c = document.getElementById('sparkCanvas');
  if (!c) return;
  var vals = h ? h[cur || 'usd'] : null;
  var dpr = window.devicePixelRatio || 1;
  var W = c.clientWidth || 320;
  var H = c.clientHeight || 150;
  c.width = W * dpr;
  c.height = H * dpr;
  var ctx = c.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  var cs = getComputedStyle(document.documentElement);
  var borderCol = cs.getPropertyValue('--c-border').trim() || 'rgba(128,128,128,.15)';
  var accent = cs.getPropertyValue('--c-accent').trim() || '#38bdf8';
  var textCol = cs.getPropertyValue('--c-text3').trim() || '#64748b';
  var textColHigh = cs.getPropertyValue('--c-text').trim() || '#09090b';

  if (!h || !vals || vals.length < 2) {
    ctx.fillStyle = textCol;
    ctx.font = '600 12px -apple-system,sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Загрузка истории котировок…', W / 2, H / 2);
    return;
  }

  var padX = 28, padTop = 26, padBot = 24;
  var gW = W - padX * 2, gH = H - padTop - padBot;
  var rawMin = Math.min.apply(null, vals);
  var rawMax = Math.max.apply(null, vals);
  var spread = Math.max(rawMax - rawMin, 0.2);
  var mn = rawMin - spread * 0.18;
  var mx = rawMax + spread * 0.18;

  ctx.strokeStyle = borderCol;
  ctx.lineWidth = 1;
  for (var g = 0; g <= 3; g++) {
    var gy = padTop + (gH / 3) * g;
    ctx.beginPath(); ctx.moveTo(padX, gy); ctx.lineTo(W - padX, gy); ctx.stroke();
  }

  var step = gW / (vals.length - 1);
  var pts = [];
  for (var pi = 0; pi < vals.length; pi++) {
    pts.push({ x: padX + pi * step, y: padTop + gH - ((vals[pi] - mn) / (mx - mn)) * gH });
  }

  var grad = ctx.createLinearGradient(0, padTop, 0, H - padBot);
  grad.addColorStop(0, colorWithAlpha(accent, 0.24));
  grad.addColorStop(1, colorWithAlpha(accent, 0.0));
  ctx.beginPath();
  for (var fi = 0; fi < pts.length; fi++) {
    if (fi === 0) ctx.moveTo(pts[fi].x, pts[fi].y);
    else ctx.lineTo(pts[fi].x, pts[fi].y);
  }
  ctx.lineTo(pts[pts.length - 1].x, H - padBot);
  ctx.lineTo(pts[0].x, H - padBot);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.beginPath();
  for (var si = 0; si < pts.length; si++) {
    if (si === 0) ctx.moveTo(pts[si].x, pts[si].y);
    else ctx.lineTo(pts[si].x, pts[si].y);
  }
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  var compactLabels = (W < 310);
  for (var di = 0; di < pts.length; di++) {
    ctx.beginPath();
    ctx.arc(pts[di].x, pts[di].y, 3.8, 0, Math.PI * 2);
    ctx.fillStyle = accent;
    ctx.fill();

    if (!compactLabels || di === 0 || di === pts.length - 1 || di % 2 === 0) {
      ctx.fillStyle = textColHigh;
      ctx.font = 'bold 10px -apple-system,sans-serif';
      ctx.textAlign = di === 0 ? 'left' : (di === pts.length - 1 ? 'right' : 'center');
      var labelX = di === 0 ? pts[di].x - 4 : (di === pts.length - 1 ? pts[di].x + 4 : pts[di].x);
      var labelY = pts[di].y - 9;
      if (labelY < 13) labelY = pts[di].y + 15;
      ctx.fillText(vals[di].toFixed(2), labelX, labelY);
    }

    ctx.fillStyle = textCol;
    ctx.font = '600 10px -apple-system,sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(h.dates[di] || '', pts[di].x, H - 7);
  }
}

function renderWeatherModal() {
  var box = document.getElementById('weather-modal-body');
  if (!box) return;
  var rawW = state.weather || { city: 'Москва', temp: 4, feelsLike: 1, wind: 11, code: 2 };
  var temp = safeFiniteNumber(rawW.temp, 0);
  var feelsLike = safeFiniteNumber(rawW.feelsLike, temp);
  var wind = Math.max(0, safeFiniteNumber(rawW.wind, 0));
  var info = weatherIconAndDesc(safeFiniteNumber(rawW.code, 0));
  var sign = temp > 0 ? '+' : '';
  var fSign = feelsLike > 0 ? '+' : '';
  var updatedHtml = '';
  if (typeof state !== 'undefined' && state.weatherUpdatedAt > 0) {
    updatedHtml = '<div class="weather-updated">Обновлено в ' + escHtml(formatShortTime(state.weatherUpdatedAt)) + '</div>';
  }
  box.innerHTML =
    '<div class="weather-stat"><div class="weather-stat-val">' + uiIcon(info.name) + ' ' + sign + temp + '°C</div><div class="weather-stat-lbl">' + escHtml(rawW.city || 'Москва') + ' · ' + info.text + '</div></div>' +
    '<div class="weather-stat"><div class="weather-stat-val">' + fSign + feelsLike + '°C</div><div class="weather-stat-lbl">Ощущается как</div></div>' +
    '<div class="weather-stat weather-stat-wide"><div class="weather-stat-val">' + uiIcon('wind') + ' ' + wind + ' км/ч</div><div class="weather-stat-lbl">Скорость ветра</div></div>' +
    updatedHtml;
}

/* ═══ MODAL HELPERS & SMART SCROLL HEADER ═══ */
function hasOpenModal() {
  return Boolean(document.querySelector('.modal-overlay.open'));
}

function openModal(id) {
  var el = document.getElementById(id);
  if (!el) return;
  if (!hasOpenModal() && document.activeElement && document.activeElement !== document.body) {
    state.lastFocusedEl = document.activeElement;
  }
  el.classList.add('open');
  document.body.classList.add('modal-open');
  var closeBtn = el.querySelector('.modal-x');
  if (closeBtn && closeBtn.focus) closeBtn.focus();
}

function restoreModalFocus() {
  var prev = state.lastFocusedEl;
  state.lastFocusedEl = null;
  if (prev && typeof prev.focus === 'function' && document.contains(prev)) {
    prev.focus();
  }
}

function closeModal(id) {
  var el = document.getElementById(id);
  if (el) el.classList.remove('open');
  if (!hasOpenModal()) {
    document.body.classList.remove('modal-open');
    restoreModalFocus();
  }
  if (id === 'reader-modal') {
    state.readerItemId = null;
    if (state.pendingReadRerender) {
      state.pendingReadRerender = false;
      if (typeof renderFeed === 'function') renderFeed();
    }
  }
  if (!hasOpenModal() && state.pendingSwReload) {
    state.pendingSwReload = false;
    window.location.reload();
  }
}

function closeAllModals() {
  var readerEl = document.getElementById('reader-modal');
  var wasReaderOpen = Boolean(readerEl && readerEl.classList.contains('open'));
  var openEls = document.querySelectorAll('.modal-overlay.open');
  for (var i = 0; i < openEls.length; i++) openEls[i].classList.remove('open');
  document.body.classList.remove('modal-open');
  restoreModalFocus();
  if (wasReaderOpen) {
    state.readerItemId = null;
    if (state.pendingReadRerender) {
      state.pendingReadRerender = false;
      if (typeof renderFeed === 'function') renderFeed();
    }
  }
  if (!hasOpenModal() && state.pendingSwReload) {
    state.pendingSwReload = false;
    window.location.reload();
  }
}

function initAutoCompactHeader() {
  var header = document.getElementById('app-header');
  if (!header) return;
  var isCompact = false;
  var anchorY = window.pageYOffset || document.documentElement.scrollTop || 0;
  var lastDir = 0; // 1 = down, -1 = up
  var lastToggleTs = 0;
  var COOLDOWN_MS = 380;
  var DOWN_THRESHOLD = 42;
  var UP_THRESHOLD = 52;
  var ticking = false;

  function setCompact(next, y) {
    if (next === isCompact) return;
    isCompact = next;
    lastToggleTs = Date.now();
    anchorY = y;
    header.classList.toggle('is-compact', isCompact);
  }

  window.addEventListener('scroll', function() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function() {
      var now = Date.now();
      var y = window.pageYOffset || document.documentElement.scrollTop || 0;
      var si = document.getElementById('search-input');
      var searchFocused = Boolean(si && document.activeElement === si);

      // Always expand near top, while search input has active focus, or when a modal is open
      if (y < 36 || searchFocused || hasOpenModal()) {
        setCompact(false, y);
        anchorY = y;
        lastDir = 0;
        ticking = false;
        return;
      }

      // Lock out synthetic scroll-reflow events emitted during the CSS height transition
      if (now - lastToggleTs < COOLDOWN_MS) {
        anchorY = y;
        ticking = false;
        return;
      }

      var delta = y - anchorY;
      var dir = delta > 0 ? 1 : (delta < 0 ? -1 : 0);
      if (dir !== 0 && lastDir !== 0 && dir !== lastDir) {
        // Direction reversed: re-anchor cleanly so tiny wobbles never accumulate
        anchorY = y;
        lastDir = dir;
        ticking = false;
        return;
      }
      if (dir !== 0) lastDir = dir;

      if (!isCompact && y > 120 && delta >= DOWN_THRESHOLD) {
        setCompact(true, y);
      } else if (isCompact && delta <= -UP_THRESHOLD) {
        setCompact(false, y);
      }
      ticking = false;
    });
  }, { passive: true });
}
