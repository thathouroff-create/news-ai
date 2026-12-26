/**
 * NEWS AI v4.5 — UI Rendering, Digest, Progressive Feed, Modals & HiDPI Chart
 * Strict CSP: zero inline style=/on*= attributes; all dynamic strings escaped via escHtml().
 */
'use strict';

var PAGE_SIZE = 20;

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
  if (el) el.textContent = text;
}

function updateReadControlsUI() {
  var hint = document.getElementById('read-count-hint');
  if (hint) hint.textContent = 'Прочитано: ' + state.readIds.length;
  var toggle = document.getElementById('btn-toggle-hide-read');
  if (toggle) toggle.setAttribute('aria-checked', state.hideRead ? 'true' : 'false');
}

function renderSourceChips() {
  var box = document.getElementById('source-chips');
  if (!box) return;
  var sources = getAllKnownSources();
  var html = '';
  for (var i = 0; i < sources.length; i++) {
    var name = sources[i];
    var muted = isMutedSource(name);
    html += '<button type="button" class="source-chip' + (muted ? ' muted' : '') + '" data-src="' + escHtml(name) + '" aria-pressed="' + (muted ? 'true' : 'false') + '">' +
      (muted ? '✕ ' : '✓ ') + escHtml(name) +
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
    txt.textContent = '📡 Офлайн-режим' + timeStr;
    banner.classList.remove('is-hidden');
  } else if (stale) {
    var rel = relTime(state.snapshotTs);
    if (rel === 'вчера') {
      txt.textContent = '⏱ Кэш обновлён вчера';
    } else if (/\d+\s*(?:мин|ч|дн)$/.test(rel)) {
      txt.textContent = '⏱ Кэш обновлён ' + rel + ' назад';
    } else {
      txt.textContent = '⏱ Кэш от ' + rel;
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
  if (!wrap || !listEl || !btn) return;

  var show = state.sort === 'hot' && !state.query.trim() && Array.isArray(rankedItems) && rankedItems.length >= 5;
  if (!show) {
    wrap.classList.add('is-hidden');
    return;
  }

  var picks = [];
  var usedSources = Object.create(null);
  for (var i = 0; i < rankedItems.length && picks.length < 5; i++) {
    var cand = rankedItems[i];
    if (!usedSources[cand.src]) {
      usedSources[cand.src] = true;
      picks.push(cand);
    }
  }
  for (var j = 0; j < rankedItems.length && picks.length < 5; j++) {
    if (picks.indexOf(rankedItems[j]) < 0) picks.push(rankedItems[j]);
  }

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
  if (arrow) arrow.textContent = state.digestOpen ? 'Скрыть ▲' : 'Показать ▼';
}

/* ═══ MAIN FEED RENDER (Progressive 20+20+20) ═══ */
function renderFeed() {
  var feed = document.getElementById('news-feed');
  var moreWrap = document.getElementById('load-more-wrap');
  var moreBtn = document.getElementById('btn-load-more');
  if (!feed) return;

  var isBookmarksMode = (state.sort === 'bookmarks');
  if (state.loading && !isBookmarksMode && !state.items.length) return;
  var sourceArray = isBookmarksMode ? state.bookmarks.slice() : state.items.slice();
  var preFilterCount = sourceArray.length;

  if (!isBookmarksMode) {
    if (state.mutedSources.length > 0) {
      sourceArray = sourceArray.filter(function(it) { return !isMutedSource(it.src); });
    }
    if (state.hideRead) {
      sourceArray = sourceArray.filter(function(it) { return !isRead(it.id); });
    }
  }

  if (state.query.trim()) {
    var q = state.query.toLowerCase();
    sourceArray = sourceArray.filter(function(it) {
      return (it.titleRu || it.title || '').toLowerCase().indexOf(q) >= 0 ||
             (it.descRu || it.desc || '').toLowerCase().indexOf(q) >= 0 ||
             (it.src || '').toLowerCase().indexOf(q) >= 0;
    });
  }

  if (!sourceArray.length) {
    state.visibleItems = [];
    state.focusedCardIdx = -1;
    renderTopDigest([]);
    if (moreWrap) moreWrap.classList.add('is-hidden');
    if (isBookmarksMode && !state.query.trim()) {
      feed.innerHTML = '<div class="empty"><div class="empty-icon">⭐</div><div class="empty-title">Закладок пока нет</div><p class="empty-sub">Сохраняйте важные статьи кнопкой «☆ В закладки»</p></div>';
      updateCount('0 закладок');
    } else if (!isBookmarksMode && !state.query.trim() && preFilterCount > 0 && (state.hideRead || state.mutedSources.length > 0)) {
      var filterReason = (state.hideRead && state.mutedSources.length === 0)
        ? 'Все новости в рубрике уже прочитаны'
        : 'Все новости скрыты активными фильтрами';
      feed.innerHTML = '<div class="empty"><div class="empty-icon">✓</div><div class="empty-title">' + filterReason + '</div><p class="empty-sub">Вы можете сбросить фильтры и вернуть полную ленту</p><div class="empty-actions"><button type="button" class="btn-primary" data-action="reset-filters">Показать все</button></div></div>';
      updateCount('0 из ' + preFilterCount);
    } else {
      feed.innerHTML = '<div class="empty"><div class="empty-icon">🔍</div><div class="empty-title">Ничего не найдено</div><p class="empty-sub">Попробуйте изменить поисковый запрос</p></div>';
      updateCount('0');
    }
    return;
  }

  if (state.sort === 'hot') {
    sourceArray = rankAndDiversify(sourceArray, state.cat);
  } else if (state.sort === 'latest') {
    sourceArray.sort(function(a, b) { return b.date - a.date; });
  }

  state.visibleItems = sourceArray;
  renderTopDigest(sourceArray);

  var total = sourceArray.length;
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
    var it = sourceArray[i];
    var bm = isBookmarked(it.id);
    var read = isRead(it.id);
    var top = (state.sort === 'hot' && i === 0 && !state.query.trim());
    var isForeign = (it.lang === 'en' || !hasRussianText(it.title));
    var translated = isForeign && hasRussianText(it.titleRu);
    var rawTitle = (translated ? it.titleRu : it.title);
    var displayDesc = (translated && hasRussianText(it.descRu) ? it.descRu : (it.descRu || it.desc));

    var cb = detectAndCleanClickbait(rawTitle, displayDesc);
    var displayTitle = cb.cleanTitle;
    var cleanBadge = cb.isClickbait ? '<span class="badge badge-clean" title="Оригинал: ' + escHtml(cb.origTitle) + '">✨ Без кликбейта</span>' : '';

    var hrefUrl = escHtml(safeUrl(it.link));
    var imgUrl = it.img ? escHtml(safeUrl(it.img)) : '';
    var hasCluster = it.clusterCount && it.clusterCount > 1;
    var alsoText = (Array.isArray(it.alsoSources) && it.alsoSources.length) ? 'Сюжет: также в ' + escHtml(it.alsoSources.join(', ')) : '';
    var toneCls = getSourceToneClass(it.src);
    var cardCls = 'news-card' + (top ? ' top-card' : '') + (read ? ' is-read' : '') + (i === state.focusedCardIdx ? ' kb-focus' : '');

    html += '<article class="' + cardCls + '" id="' + safeIdAttr(it.id) + '" data-card-id="' + escHtml(it.id) + '">' +
      '<div>' +
        '<div class="card-meta">' +
          '<div class="card-source">' +
            '<span class="badge badge-source ' + toneCls + '">' + escHtml(it.src) + '</span>' +
            (hasCluster ? '<span class="badge badge-cluster">🔥 Сюжет · ' + Number(it.clusterCount) + ' ист.</span>' : '') +
            (isForeign ? '<span class="badge badge-translated">RU Перевод</span>' : '') +
            (read ? '<span class="badge badge-read">✓ Прочитано</span>' : '') +
            cleanBadge +
          '</div>' +
          '<span class="card-time">' + escHtml(relTime(it.date)) + '</span>' +
        '</div>' +
        '<div class="card-body">' +
          '<div class="card-text">' +
            '<a href="' + hrefUrl + '" target="_blank" rel="noopener noreferrer" class="card-title" data-read-id="' + escHtml(it.id) + '">' + escHtml(displayTitle) + '</a>' +
            (displayDesc ? '<p class="card-desc">' + escHtml(displayDesc) + '</p>' : '') +
            (alsoText ? '<div class="card-also">' + alsoText + '</div>' : '') +
          '</div>' +
          (imgUrl && imgUrl !== '#' ? '<img src="' + imgUrl + '" alt="" class="card-img" loading="lazy" referrerpolicy="no-referrer">' : '') +
        '</div>' +
      '</div>' +
      '<div class="card-actions">' +
        '<div class="actions-left">' +
          '<button type="button" class="act" data-action="reader" data-id="' + escHtml(it.id) + '" aria-label="Быстрая сводка статьи">📖 Сводка</button>' +
          '<button type="button" class="act' + (bm ? ' active' : '') + '" data-action="bookmark" data-id="' + escHtml(it.id) + '" aria-pressed="' + (bm ? 'true' : 'false') + '">' + (bm ? '⭐ Сохранено' : '☆ В закладки') + '</button>' +
          '<button type="button" class="act" data-action="share" data-id="' + escHtml(it.id) + '" aria-label="Поделиться ссылкой">🔗</button>' +
        '</div>' +
        '<a href="' + hrefUrl + '" target="_blank" rel="noopener noreferrer" class="card-link" data-read-id="' + escHtml(it.id) + '">Источник ↗</a>' +
      '</div>' +
    '</article>';
  }
  feed.innerHTML = html;

  if (moreWrap && moreBtn) {
    var remaining = total - sliceEnd;
    if (remaining > 0) {
      var nextChunk = Math.min(PAGE_SIZE, remaining);
      moreBtn.textContent = 'Показать ещё ' + nextChunk + ' (осталось ' + remaining + ')';
      moreWrap.classList.remove('is-hidden');
    } else {
      moreWrap.classList.add('is-hidden');
    }
  }
}

/* ═══ READER MODAL ═══ */
function openReaderModal(id) {
  var it = findItem(id);
  if (!it) return;
  vibe(12);
  markAsRead(id);
  state.readerItemId = id;
  state.readerLang = 'ru';
  renderReaderModal(it);
  openModal('reader-modal');

  var isForeign = (it.lang === 'en' || !hasRussianText(it.title));
  if (isForeign && !hasRussianText(it.fullTextRu)) {
    var rawText = it.fullText || it.desc || '';
    Promise.all([
      hasRussianText(it.titleRu) ? Promise.resolve(it.titleRu) : translate(it.title),
      translate(rawText)
    ]).then(function(res) {
      if (hasRussianText(res[0])) it.titleRu = res[0];
      if (hasRussianText(res[1])) it.fullTextRu = res[1];
      if (state.readerItemId === it.id && state.readerLang === 'ru') renderReaderModal(it);
    });
  }
}

function renderReaderModal(it) {
  var metaEl = document.getElementById('reader-meta');
  var titleEl = document.getElementById('reader-title');
  var tldrEl = document.getElementById('reader-tldr');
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
    else if (isForeign) bodyTxt = '⏳ Выполняется перевод сводки на русский язык...\n\n' + (it.fullText || it.desc || '');
    else bodyTxt = it.fullText || it.desc || 'Подробный текст доступен по ссылке в источнике.';
  }

  var cb = detectAndCleanClickbait(titleTxt, bodyTxt);
  var cleanBadge = cb.isClickbait ? '<span class="badge badge-clean" title="Оригинал: ' + escHtml(cb.origTitle) + '">✨ Без кликбейта</span>' : '';
  var toneCls = getSourceToneClass(it.src);

  if (metaEl) {
    metaEl.innerHTML = '<span class="badge badge-source ' + toneCls + '">' + escHtml(it.src) + '</span>' +
      (isForeign ? '<span class="badge ' + (isViewRu ? 'badge-translated' : 'badge-lang') + '">' + (isViewRu ? 'RU Перевод' : 'EN Оригинал') + '</span>' : '') +
      cleanBadge +
      '<span class="card-time">' + escHtml(relTime(it.date)) + '</span>';
  }
  titleEl.textContent = cb.cleanTitle;

  if (tldrEl) {
    var facts = extractThreeFacts(it);
    var tldrHtml = '<div class="tldr-box">' +
      '<div class="tldr-head"><span class="tldr-badge">⚡ 3 главных факта</span><span class="tldr-time">Чтение за 15 секунд</span></div>' +
      '<div class="tldr-items">';
    for (var f = 0; f < facts.length; f++) {
      tldrHtml += '<div class="tldr-item"><span class="tldr-num">' + facts[f].num + '</span>' +
        '<div class="tldr-content"><div class="tldr-label">' + escHtml(facts[f].label) + '</div><div class="tldr-text">' + escHtml(facts[f].text) + '</div></div></div>';
    }
    tldrHtml += '</div></div>';
    tldrEl.innerHTML = tldrHtml;
  }

  if (tlEl) {
    var timeline = buildStoryTimeline(it, state.items);
    if (timeline.length > 0) {
      var tlHtml = '<div class="timeline-box">' +
        '<div class="timeline-head"><span class="timeline-badge">⏱ Хроника сюжета</span><span class="timeline-count">' + timeline.length + ' ' + noun(timeline.length, 'этап', 'этапа', 'этапов') + ' развития</span></div>' +
        '<div class="timeline-items">';
      for (var t = 0; t < timeline.length; t++) {
        var tlLink = timeline[t].link && timeline[t].link !== '#' ? escHtml(timeline[t].link) : '';
        var tlTitleHtml = tlLink
          ? '<a href="' + tlLink + '" target="_blank" rel="noopener noreferrer" class="timeline-link">' + escHtml(timeline[t].title) + ' ↗</a>'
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
        '<button type="button" class="act' + (bm ? ' active' : '') + '" data-reader-action="bookmark" data-id="' + escHtml(it.id) + '">' + (bm ? '⭐ Сохранено' : '☆ В закладки') + '</button>' +
        langToggleBtn +
        '<button type="button" class="act" data-reader-action="share" data-id="' + escHtml(it.id) + '">🔗 Поделиться</button>' +
      '</div>' +
      '<a href="' + hrefUrl + '" target="_blank" rel="noopener noreferrer" class="btn-primary">Читать оригинал ↗</a>';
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
      var diff = r.data.value - r.data.prev;
      var activeCls = (state.selectedCur === r.key) ? 'rate-row active' : 'rate-row';
      var diffCls = diff > 0 ? 'rate-diff-up' : (diff < 0 ? 'rate-diff-down' : 'rate-diff-flat');
      h += '<tr class="' + activeCls + '" data-cur="' + r.key + '" tabindex="0" role="button" aria-label="Показать график ' + r.label + '">' +
        '<td><span class="cur-sym">' + r.sym + '</span>' + r.label + '</td>' +
        '<td><b>' + r.data.value.toFixed(2) + ' ₽</b></td>' +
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
  box.innerHTML =
    '<div class="weather-stat"><div class="weather-stat-val">' + info.ic + ' ' + sign + temp + '°C</div><div class="weather-stat-lbl">' + escHtml(rawW.city || 'Москва') + ' · ' + info.text + '</div></div>' +
    '<div class="weather-stat"><div class="weather-stat-val">' + fSign + feelsLike + '°C</div><div class="weather-stat-lbl">Ощущается как</div></div>' +
    '<div class="weather-stat weather-stat-wide"><div class="weather-stat-val">💨 ' + wind + ' км/ч</div><div class="weather-stat-lbl">Скорость ветра</div></div>';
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
  if (!hasOpenModal()) restoreModalFocus();
}

function closeAllModals() {
  var openEls = document.querySelectorAll('.modal-overlay.open');
  for (var i = 0; i < openEls.length; i++) openEls[i].classList.remove('open');
  restoreModalFocus();
}

function initAutoCompactHeader() {
  var header = document.getElementById('app-header');
  if (!header) return;
  var isCompact = false;
  var anchorY = window.pageYOffset || document.documentElement.scrollTop || 0;
  var lastDir = 0; // 1 = down, -1 = up
  var lastToggleTs = 0;
  var COOLDOWN_MS = 400;
  var DOWN_THRESHOLD = 64;
  var UP_THRESHOLD = 80;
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
      var searchFocused = (si && document.activeElement === si) || Boolean(state.query.trim());

      // Always expand near top, while searching, or when a modal is open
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

      if (!isCompact && y > 180 && delta >= DOWN_THRESHOLD) {
        setCompact(true, y);
      } else if (isCompact && delta <= -UP_THRESHOLD) {
        setCompact(false, y);
      }
      ticking = false;
    });
  }, { passive: true });
}
