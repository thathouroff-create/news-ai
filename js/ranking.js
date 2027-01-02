/**
 * NEWS AI v4.8.0 — Hot Score 3.1 Ranking Engine, Watchlist & Blocklist Matching
 * Features:
 *  - Personal Watchlist boost (x1.35) & Anti-Watchlist blocklist matching
 *  - Word-start boundary matching for >=4 char terms & strict word boundary for <=3 char terms
 *  - Schwartzian transform pre-scoring in rankAndDiversify()
 *  - Continuous smooth time decay & per-tab contextual topic weights
 */
'use strict';

function buildWordBoundaryRegex(alts) {
  // Unicode-safe Cyrillic/Latin boundary wrapper because JS \b breaks on Cyrillic
  return new RegExp('(?:^|[^a-zа-яё0-9])(?:' + alts + ')(?:[^a-zа-яё0-9]|$)', 'i');
}

function buildWordStartRegex(alts) {
  return new RegExp('(?:^|[^a-zа-яё0-9-])' + alts, 'i');
}

var RE_HOT_TOPICS_V3 = {
  wallet:   buildWordBoundaryRegex('рубл[ьяейю]|доллар[аов]?|евро|валют[аыеу]?|курс[аеу]?|ставк[аиуе]|цб|ключев[ао]й\\s+ставк[ие]|инфляц[ияию]|налог[аиов]?|выплат[аы]?|пенси[яию]|пособи[яей]|ипотек[аиу]|цен[аы]|тариф[аов]?|бензин[а]?|зарплат[аыу]?|банк[аиов]?'),
  breaking: buildWordBoundaryRegex('срочно|экстренн[оа]|указ[а]?|закон[а]?|путин[а]?|трамп[а]?|правительств[ао]|госдум[аые]|суд(?:е|ом|у)?|запрет[а]?|сбой|чп|взрыв[а]?|авари[яию]|теракт[а]?|погиб(?:л[иао])?|санкци[ийя]'),
  ai:       buildWordBoundaryRegex('ии|ai|llm|gpt|claude|gemini|openai|anthropic|deepmind|hugging\\s*face|нейросет[ьияей]|искусственн(?:ый|ого|ому)\\s+интеллект[а]?|модел[ьи]\\s+ии'),
  space:    buildWordBoundaryRegex('космос[а]?|марс[а]?|лун[аыеу]|телескоп[а]?|уэбб|nasa|esa|роскосмос|spacex|starship|орбит[аые]|ракет[аыу]?|спутник[аиов]?|мкс|астероид[а]?|экзопланет[аы]?'),
  tech:     buildWordBoundaryRegex('apple|google|microsoft|telegram|роскомнадзор|процессор[аы]?|чип[аы]?|квантов[а-я]+|gpu|nvidia|amd|ios|android|linux|смартфон[аы]?'),
  gaming:   buildWordBoundaryRegex('gta|steam|анонс[а]?|трейлер[а]?|релиз[а]?|playstation|ps5|xbox|valve|ведьмак|cyberpunk|перенос[а]?'),
  science:  buildWordBoundaryRegex('открыти[ея]|лекарств[ао]|вакцин[аы]|онколог[а-я]+|рак(?:а|ом|у)?|генн(?:ая|ой|ые)|физик[иа]|биолог[иа]|клетк[аи]')
};

var TOPIC_WEIGHTS_BY_CAT = {
  ALL:     { wallet: 1.40, breaking: 1.42, ai: 1.28, space: 1.22, tech: 1.18, gaming: 1.10, science: 1.18 },
  WORLD:   { wallet: 1.25, breaking: 1.48, ai: 1.15, space: 1.12, tech: 1.10, gaming: 1.00, science: 1.08 },
  ECONOMY: { wallet: 1.52, breaking: 1.32, ai: 1.15, space: 1.02, tech: 1.12, gaming: 1.00, science: 1.00 },
  TECH:    { wallet: 1.05, breaking: 1.20, ai: 1.38, space: 1.12, tech: 1.45, gaming: 1.15, science: 1.15 },
  SCIENCE: { wallet: 1.00, breaking: 1.12, ai: 1.22, space: 1.38, tech: 1.15, gaming: 1.00, science: 1.48 },
  GAMES:   { wallet: 1.00, breaking: 1.10, ai: 1.10, space: 1.00, tech: 1.15, gaming: 1.52, science: 1.00 },
  AI:      { wallet: 1.02, breaking: 1.18, ai: 1.55, space: 1.08, tech: 1.28, gaming: 1.02, science: 1.18 },
  SPACE:   { wallet: 1.00, breaking: 1.15, ai: 1.10, space: 1.55, tech: 1.12, gaming: 1.00, science: 1.30 }
};

function computeSourceCounts(items) {
  var counts = Object.create(null);
  if (!Array.isArray(items)) return counts;
  for (var i = 0; i < items.length; i++) {
    var src = items[i] && items[i].src;
    if (src) counts[src] = (counts[src] || 0) + 1;
  }
  return counts;
}

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

var _termRegexCache = Object.create(null);

function compileTermRegexes(terms) {
  var key = terms.join('\u0000');
  if (_termRegexCache[key]) return _termRegexCache[key];
  var compiled = [];
  for (var i = 0; i < terms.length; i++) {
    var t = String(terms[i] || '').trim().toLowerCase();
    if (!t) continue;
    var esc = escapeRegExp(t);
    if (t.length <= 3) {
      compiled.push(buildWordBoundaryRegex(esc));
    } else if (t.length <= 5 && t.indexOf(' ') === -1) {
      var re = /[аяоеуюыиьй]$/i.test(t)
        ? new RegExp('(?:^|[^a-zа-яё0-9-])' + escapeRegExp(t.slice(0, -1)) + '(?:[аяоеуюыиьй](?:м|ми|х|го|му|ю|й)?)?(?:[^a-zа-яё0-9]|$)', 'i')
        : new RegExp('(?:^|[^a-zа-яё0-9-])' + esc + '(?:а|я|у|ю|е|и|ы|о|й|ов|ев|ей|ам|ям|ами|ями|ах|ях|ом|ем|ём|ой|ою|ею|s|es|ed|ing)?(?:[^a-zа-яё0-9]|$)', 'i');
      compiled.push(re);
    } else {
      compiled.push(buildWordStartRegex(esc));
    }
  }
  var cacheKeys = Object.keys(_termRegexCache);
  if (cacheKeys.length > 20) delete _termRegexCache[cacheKeys[0]];
  _termRegexCache[key] = compiled;
  return compiled;
}

function matchesTermList(it, terms) {
  if (!Array.isArray(terms) || !terms.length || !it) return false;
  var text = ((it.titleRu || it.title || '') + ' ' + (it.descRu || it.desc || '')).toLowerCase();
  if (!text) return false;
  var regexes = compileTermRegexes(terms);
  for (var i = 0; i < regexes.length; i++) {
    if (regexes[i].test(text)) return true;
  }
  return false;
}

function matchesWatchlist(it, list) {
  var terms = Array.isArray(list)
    ? list
    : (typeof state !== 'undefined' && state && Array.isArray(state.watchlist) ? state.watchlist : []);
  return matchesTermList(it, terms);
}

function matchesBlocklist(it, list) {
  var terms = Array.isArray(list)
    ? list
    : (typeof state !== 'undefined' && state && Array.isArray(state.blocklist) ? state.blocklist : []);
  return matchesTermList(it, terms);
}

function hotScore(it, catContext, sourceCounts, nowTs) {
  var refNow = (typeof nowTs === 'number' && isFinite(nowTs)) ? nowTs : Date.now();
  var hrs = Math.max(0.1, (refNow - (it.date || 0)) / 3600000);

  // 1. Multi-source cluster resonance
  var clusterMul = 1.0;
  if (it.clusterCount && it.clusterCount > 1) {
    clusterMul = it.clusterCount === 2 ? 2.4 : (it.clusterCount === 3 ? 3.8 : 5.2);
  }

  // 2. Per-tab contextual topic boost with strict word boundaries
  var cat = (typeof catContext === 'string' && Object.prototype.hasOwnProperty.call(TOPIC_WEIGHTS_BY_CAT, catContext))
    ? catContext
    : (typeof state !== 'undefined' && state && Object.prototype.hasOwnProperty.call(TOPIC_WEIGHTS_BY_CAT, state.cat) ? state.cat : 'ALL');
  var weights = TOPIC_WEIGHTS_BY_CAT[cat];
  var textToCheck = ((it.titleRu || it.title || '') + ' ' + (it.descRu || it.desc || '')).toLowerCase();

  var topicMul = 1.0;
  var topicKeys = Object.keys(RE_HOT_TOPICS_V3);
  for (var t = 0; t < topicKeys.length; t++) {
    var k = topicKeys[t];
    if (weights[k] > 1.0 && RE_HOT_TOPICS_V3[k].test(textToCheck)) {
      topicMul *= weights[k];
    }
  }
  if (topicMul > 2.2) topicMul = 2.2; // Prevent runaway stacking

  // 3. Source reputation weight + publication-rate normalization
  var weight = it.w || 1.0;
  var rateNorm = 1.0;
  if (sourceCounts && it.src && sourceCounts[it.src] > 8) {
    rateNorm = 1 / (1 + 0.06 * (sourceCounts[it.src] - 8));
  }

  // 4. Media & substance bonus (lowered img bonus from 1.12 to 1.04)
  var mediaMul = 1.0;
  if (it.img) mediaMul *= 1.04;
  var descForScore = it.descRu || it.desc || '';
  if (descForScore.length > 50) mediaMul *= 1.06;

  // 5. Personal Watchlist match bonus
  var watchMatch = matchesWatchlist(it);
  var watchMul = watchMatch ? 1.35 : 1.0;

  // 6. Soft read penalty (when hideRead is off so unread news rise naturally)
  var readMul = 1.0;
  if (typeof isRead === 'function' && typeof state !== 'undefined' && state && !state.hideRead && isRead(it.id)) {
    readMul = 0.55;
  }

  // 7. Continuous smooth time decay (no discontinuous step)
  var boostStrength = Math.min(1, Math.max(0, (clusterMul - 1) * 0.45 + (topicMul - 1) * 0.9 + (watchMatch ? 0.35 : 0)));
  var decayExp = 1.30 - 0.32 * boostStrength;
  var decay = Math.pow(hrs + 1.0, decayExp);

  return (weight * rateNorm * clusterMul * topicMul * watchMul * mediaMul * readMul / decay) * 100;
}

function rankAndDiversify(items, catContext) {
  if (!Array.isArray(items) || !items.length) return [];
  var sourceCounts = computeSourceCounts(items);
  var nowTs = Date.now();

  // Schwartzian transform: compute hotScore once per item
  var wrapped = new Array(items.length);
  for (var i = 0; i < items.length; i++) {
    wrapped[i] = { it: items[i], score: hotScore(items[i], catContext, sourceCounts, nowTs) };
  }
  wrapped.sort(function(a, b) {
    return b.score - a.score;
  });

  // Enforce max 2 consecutive articles from the same publisher
  var pool = wrapped;
  var div = [];
  while (pool.length > 0) {
    var n = div.length;
    var p1 = n >= 1 ? div[n - 1].src : null;
    var p2 = n >= 2 ? div[n - 2].src : null;
    var pick = 0;
    if (p1 && p1 === p2) {
      for (var m = 0; m < pool.length; m++) {
        if (pool[m].it.src !== p1) { pick = m; break; }
      }
    }
    div.push(pool.splice(pick, 1)[0].it);
  }
  return div;
}
