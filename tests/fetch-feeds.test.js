'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const Module = require('node:module');
let hasRssParser = false;
try {
  require.resolve('rss-parser');
  hasRssParser = true;
} catch {}
if (!hasRssParser) {
  const origLoad = Module._load;
  Module._load = function (request) {
    if (request === 'rss-parser') {
      return class MockParser { async parseURL() { return { items: [] }; } };
    }
    return origLoad.apply(this, arguments);
  };
}

const shared = require('../js/shared-core.js');
const feeds = require('../fetch-feeds.js');

test('shared-core.js UMD parity in Node and Browser global context', () => {
  assert.equal(shared.CATEGORIES.length, 8);
  assert.deepEqual(shared.CATEGORIES, ['ALL', 'WORLD', 'TECH', 'ECONOMY', 'SCIENCE', 'GAMES', 'AI', 'SPACE']);

  // Simulate browser global load (no module.exports) to verify UMD branch
  const code = fs.readFileSync(path.join(__dirname, '..', 'js', 'shared-core.js'), 'utf8');
  const sandbox = { window: {}, globalThis: {} };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(code, sandbox);
  assert.ok(sandbox.NewsShared, 'Browser UMD should attach NewsShared');
  assert.deepEqual(sandbox.NewsShared.CATEGORIES, shared.CATEGORIES);
  assert.equal(sandbox.NewsShared.makeId('https://example.com/1'), shared.makeId('https://example.com/1'));
});

test('FEEDS puts live URLs first for Коммерсантъ/Ведомости and omits Интерфакс', () => {
  let seenKomm = 0;
  let seenVed = 0;
  for (const cat of Object.keys(shared.FEEDS)) {
    assert.ok(Array.isArray(shared.FEEDS[cat]) && shared.FEEDS[cat].length > 0, `Category ${cat} has feeds`);
    for (const src of shared.FEEDS[cat]) {
      assert.notEqual(src.name, 'Интерфакс');
      assert.notEqual(src.id, 'interfax');
      if (src.name === 'Коммерсантъ') {
        seenKomm++;
        assert.equal(src.urls[0], 'https://www.kommersant.ru/RSS/news.xml');
      }
      if (src.name === 'Ведомости') {
        seenVed++;
        assert.equal(src.urls[0], 'https://www.vedomosti.ru/rss/news');
      }
    }
  }
  assert.ok(seenKomm >= 2, 'Коммерсантъ checked across categories');
  assert.ok(seenVed >= 2, 'Ведомости checked across categories');
  assert.deepEqual(feeds.FEEDS, shared.FEEDS);
});

test('53-bit cyrb53 makeId, astral entity decoding, canonicalizeUrl, and safeParseDate', () => {
  const idA = shared.makeId('https://rbc.ru/news/article-1');
  const idB = shared.makeId('https://rbc.ru/news/article-2');
  assert.equal(idA, shared.makeId('https://rbc.ru/news/article-1'));
  assert.notEqual(idA, idB);
  assert.match(idA, /^n[0-9a-z]{1,13}$/);
  assert.equal(shared.makeId(null), shared.makeId(''));

  // Astral plane entity decoding (decimal + hex) + named entities + bounds guard
  assert.equal(shared.decodeHtmlEntities('&#128640; &#x1F6F0; &laquo;Космос&raquo;&mdash;&copy;'), '🚀 🛰 «Космос»—©');
  assert.equal(shared.decodeHtmlEntities('&#99999999;'), '');
  assert.equal(shared.decodeHtmlEntities(null), '');

  // canonicalizeUrl
  assert.equal(
    shared.canonicalizeUrl('https://example.com/news?id=42&utm_source=tg&utm_medium=cpc&yclid=99&fbclid=1&from=rss'),
    'https://example.com/news?id=42'
  );
  assert.equal(shared.canonicalizeUrl('javascript:alert(1)'), '#');
  assert.equal(shared.canonicalizeUrl('data:text/html,hi'), '#');
  assert.equal(shared.canonicalizeUrl('/relative/path'), '#');

  // safeParseDate
  const rfcTs = shared.safeParseDate('Sat, 07 Nov 2026 11:30:00 +0300');
  const isoTs = shared.safeParseDate(null, '2026-11-07T08:30:00Z');
  assert.equal(rfcTs, isoTs);
  assert.equal(shared.safeParseDate('2026-11-07 08:30:00Z'), isoTs);
  const futureTs = shared.safeParseDate('2099-01-01T00:00:00Z');
  assert.ok(futureTs <= Date.now() + 1000, 'Future dates are clamped to <= now');
  const fallbackBefore = Date.now() - 1805000;
  const fallbackTs = shared.safeParseDate('not-a-date');
  assert.ok(fallbackTs >= fallbackBefore && fallbackTs <= Date.now());
});

test('adaptive source quotas retain >= 4 items per analytical source against 3 high-frequency wires', () => {
  const now = Date.UTC(2026, 11, 31, 12, 0, 0);
  const input = [];

  // 3 high-frequency wires: 20 unique items each within last 2 hours (60 items total)
  const wires = ['WireA', 'WireB', 'WireC'];
  for (let w = 0; w < wires.length; w++) {
    for (let i = 0; i < 20; i++) {
      const slug = `wire_${w}_${i}`;
      input.push({
        id: shared.makeId(`https://wire${w}.example/${i}`),
        title: `Срочное сообщение номер ${w} выпуск ${i} уникальная тема ${slug}`,
        link: `https://wire${w}.example/${i}`,
        desc: `Лента ${wires[w]} #${i}`,
        date: now - (i * 5 + w + 1) * 60000, // 1..102 min ago
        src: wires[w],
        lang: 'ru',
        w: 1.35
      });
    }
  }

  // 3 analytical sources: 5 unique items each from 12..18 hours ago (15 items total)
  const analytics = ['AnalyticX', 'AnalyticY', 'AnalyticZ'];
  for (let a = 0; a < analytics.length; a++) {
    for (let i = 0; i < 5; i++) {
      const slug = `analytic_${a}_${i}`;
      input.push({
        id: shared.makeId(`https://analytic${a}.example/${i}`),
        title: `Глубокий разбор сектора ${a} глава ${i} исследование ${slug}`,
        link: `https://analytic${a}.example/${i}`,
        desc: `Аналитика ${analytics[a]} #${i}`,
        date: now - (12 + i * 1.2 + a * 0.1) * 3600000,
        src: analytics[a],
        lang: 'ru',
        w: 1.15
      });
    }
  }

  // Test applyAdaptiveQuotas directly
  const quotaSlice = feeds.applyAdaptiveQuotas(input, 60, 4, now);
  assert.equal(quotaSlice.length, 60);
  for (const name of analytics) {
    const count = quotaSlice.filter(it => it.src === name).length;
    assert.ok(count >= 4, `applyAdaptiveQuotas kept ${count} items for ${name} (expected >= 4)`);
  }

  // Test full clusterAndDiversify pipeline end-to-end
  const finalSlice = feeds.clusterAndDiversify(input, now);
  assert.equal(finalSlice.length, 60);
  for (const name of analytics) {
    const count = finalSlice.filter(it => it.src === name).length;
    assert.ok(count >= 4, `clusterAndDiversify kept ${count} items for ${name} (expected >= 4)`);
  }
});

test('buildPrevTransMap matches by id & canonical link and shouldUseCachedTranslation checks fullTextRu', () => {
  const rawLink = 'https://www.theverge.com/2026/12/31/chip?utm_source=rss&fbclid=abc';
  const canonLink = shared.canonicalizeUrl(rawLink);
  const itemId = shared.makeId(canonLink);

  const prevSnapshot = {
    data: {
      TECH: [
        {
          id: itemId,
          link: canonLink,
          title: 'New chip announced',
          desc: 'Short summary',
          fullText: 'Short summary plus much longer body paragraph.',
          titleRu: 'Представлен новый чип',
          descRu: 'Краткая сводка',
          fullTextRu: 'Краткая сводка и подробный текст статьи.'
        },
        {
          id: 'only_desc_id',
          link: 'https://example.com/only-desc',
          title: 'Only desc translated',
          desc: 'Short desc',
          titleRu: 'Переведен только заголовок',
          descRu: 'Переведенное описание'
          // no fullTextRu on previous item -> buildPrevTransMap sets fullTextRu = descRu
        },
        {
          id: 'no_desc_ru_id',
          link: 'https://example.com/no-desc-ru',
          title: 'Missing descRu',
          desc: 'Short desc',
          titleRu: 'Только заголовок'
          // descRu & fullTextRu both missing
        }
      ]
    }
  };

  const map = feeds.buildPrevTransMap(prevSnapshot);

  // Match by id
  assert.ok(map.has(itemId));
  // Match by canonical link even if incoming link has UTM params and a different id
  const lookupByCanon = map.get(shared.canonicalizeUrl('https://www.theverge.com/2026/12/31/chip?utm_campaign=x'));
  assert.ok(lookupByCanon);
  assert.equal(lookupByCanon.fullTextRu, 'Краткая сводка и подробный текст статьи.');

  // Full match passes
  assert.equal(
    feeds.shouldUseCachedTranslation(
      { id: itemId, link: rawLink, desc: 'Short summary', fullText: 'Short summary plus much longer body paragraph.' },
      lookupByCanon
    ),
    true
  );

  // Missing fullTextRu when fullText differs from desc -> MUST return false (forces re-translation)
  assert.equal(
    feeds.shouldUseCachedTranslation(
      { id: 'x1', link: 'https://example.com/x1', desc: 'Short summary', fullText: 'Short summary with extended body.' },
      { titleRu: 'Заголовок', descRu: 'Описание', fullTextRu: null }
    ),
    false
  );

  // Also returns false when map entry came from item missing descRu/fullTextRu
  assert.equal(
    feeds.shouldUseCachedTranslation(
      { id: 'no_desc_ru_id', desc: 'Short desc', fullText: 'Short desc expanded' },
      map.get('no_desc_ru_id')
    ),
    false
  );
});

test('anti-magnet clustering avoids false positives and clusters valid stories with max date', () => {
  const now = Date.UTC(2026, 11, 31, 12, 0, 0);

  // Case 1: "Итоги 2026 года: украинский кризис" vs "Франция высказалась об урегулировании кризиса на Украине"
  const falsePair1 = [
    {
      id: 'fp1a',
      title: 'Итоги 2026 года: украинский кризис',
      link: 'https://rbc.ru/fp1a',
      desc: 'Обзор года',
      date: now - 3600000,
      src: 'РБК',
      lang: 'ru',
      w: 1.4
    },
    {
      id: 'fp1b',
      title: 'Франция высказалась об урегулировании кризиса на Украине',
      link: 'https://tass.ru/fp1b',
      desc: 'Заявление МИД',
      date: now - 1800000,
      src: 'ТАСС',
      lang: 'ru',
      w: 1.3
    }
  ];
  const res1 = feeds.clusterAndDiversify(falsePair1, now);
  assert.equal(res1.length, 2, 'False pair 1 must NOT cluster');
  assert.ok(!res1[0].clusterCount && !res1[1].clusterCount);

  // Case 2: "Самые популярные новости за 2026 год" vs "Новости про Fallout за 2026 год"
  const falsePair2 = [
    {
      id: 'fp2a',
      title: 'Самые популярные новости за 2026 год',
      link: 'https://habr.com/fp2a',
      desc: 'Дайджест',
      date: now - 3600000,
      src: 'Habr',
      lang: 'ru',
      w: 1.3
    },
    {
      id: 'fp2b',
      title: 'Новости про Fallout за 2026 год',
      link: 'https://stopgame.ru/fp2b',
      desc: 'Игровые итоги',
      date: now - 1800000,
      src: 'StopGame',
      lang: 'ru',
      w: 1.2
    }
  ];
  const res2 = feeds.clusterAndDiversify(falsePair2, now);
  assert.equal(res2.length, 2, 'False pair 2 must NOT cluster');
  assert.ok(!res2[0].clusterCount && !res2[1].clusterCount);

  // Case 3: Valid multi-source story clusters and updates matched.date = Math.max(matched.date, it.date)
  const olderLeadDate = now - 7200000; // higher weight leader is older
  const newerFollowerDate = now - 600000; // follower is newer
  const validPair = [
    {
      id: 'vp1',
      title: 'ЦБ РФ сохранил ключевую ставку на уровне 21 процента на заседании совета',
      link: 'https://rbc.ru/vp1',
      desc: 'Решение регулятора',
      date: olderLeadDate,
      src: 'РБК',
      lang: 'ru',
      w: 1.45
    },
    {
      id: 'vp2',
      title: 'Банк России сохранил ключевую ставку на уровне 21 процента по итогам заседания',
      link: 'https://vedomosti.ru/vp2',
      desc: 'Подробности решения',
      date: newerFollowerDate,
      src: 'Ведомости',
      lang: 'ru',
      w: 1.28
    }
  ];
  const res3 = feeds.clusterAndDiversify(validPair, now);
  assert.equal(res3.length, 1, 'Valid multi-source story should cluster into 1 entry');
  assert.equal(res3[0].clusterCount, 2);
  assert.deepEqual(res3[0].alsoSources, ['Ведомости']);
  assert.equal(res3[0].clusterItems.length, 2);
  assert.equal(res3[0].date, Math.max(olderLeadDate, newerFollowerDate));
});

test('compactItem enforces <= 780 char cap and <= 650 char EN fullText cap when fullTextRu present', () => {
  const longEn = 'Word '.repeat(220); // 1100 chars
  const longRu = 'Слово '.repeat(180); // 1080 chars

  // EN with Russian translation -> fullText <= 650, fullTextRu <= 780
  const compactedDual = feeds.compactItem({
    id: 'c1',
    title: 'Title',
    link: 'https://example.com/1',
    desc: 'Short desc',
    fullText: longEn,
    titleRu: 'Заголовок',
    descRu: 'Краткое описание',
    fullTextRu: longRu,
    src: 'The Verge',
    lang: 'en',
    w: 1.3,
    date: Date.now()
  });
  assert.ok(compactedDual.fullText.length <= 650, `EN fullText len ${compactedDual.fullText.length} <= 650`);
  assert.ok(compactedDual.fullTextRu.length <= 780, `fullTextRu len ${compactedDual.fullTextRu.length} <= 780`);

  // RU (or EN without fullTextRu) -> fullText <= 780
  const compactedRu = feeds.compactItem({
    id: 'c2',
    title: 'Заголовок',
    link: 'https://example.com/2',
    desc: 'Краткое',
    fullText: longRu,
    src: 'РБК',
    lang: 'ru',
    w: 1.4,
    date: Date.now()
  });
  assert.ok(compactedRu.fullText.length <= 780, `RU fullText len ${compactedRu.fullText.length} <= 780`);

  // Equal fullText === desc or fullTextRu === descRu are omitted
  const compactedDedup = feeds.compactItem({
    id: 'c3',
    title: 'Title',
    link: 'https://example.com/3',
    desc: 'Same text',
    fullText: 'Same text',
    titleRu: 'Заголовок',
    descRu: 'Одинаковый текст',
    fullTextRu: 'Одинаковый текст',
    src: 'РБК',
    lang: 'en',
    w: 1.0,
    date: Date.now()
  });
  assert.equal(compactedDedup.fullText, undefined);
  assert.equal(compactedDedup.fullTextRu, undefined);
});
