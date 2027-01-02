// See breakdown (render/breakdown.js): the countries a dog's pedigree comes from.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv, addSite } from './helpers/env.js';

const { importContent } = await import('../src/content/io.js');
const { AK_SAMPLE } = await import('../src/content/akSample.js');
const { buildSnapshot, forgetSnapshots } = await import('../src/publish.js');
const { DEFAULT_RULES } = await import('../src/content/rules.js');
const { SHOW_DEFAULT } = await import('../src/content/blocks.js');
const { dogCard } = await import('../src/render/parts.js');
const { renderPage } = await import('../src/render/index.js');
const { breakdownLink, breakdownOf, relation } = await import('../src/render/breakdown.js');

// Each generation's countries, sire's side first, as 'Serbia Hungary'; - is not known.
const ancestors = (...gens) => {
  let row = [''];
  return gens.flatMap((g) => {
    row = row.flatMap((p) => ['sire', 'dam'].map((x) => (p ? `${p}.${x}` : x)));
    const cs = g.split(' ');
    return row.slice(0, cs.length).map((path, i) => ({ path, call_name: `Secret ${path}`, titles: [], country_of_origin: cs[i] === '-' ? null : cs[i] }));
  });
};
async function site(rules = {}) {
  forgetSnapshots();
  const env = await makeEnv();
  const s = await addSite(env, 'akbd');
  await importContent(env, s.id, AK_SAMPLE);
  const snap = await buildSnapshot(env, s.id);
  snap.site.country = 'United States';
  snap.rules = { ...snap.rules, dogs: { ...DEFAULT_RULES.dogs, ...snap.rules?.dogs, ...rules } };
  const dog = { ...snap.dogs[0], call_name: 'Juno', slug: 'juno', imported: false, import_country: null, country_of_origin: null, sire_id: null, dam_id: null, sire_name: null, dam_name: null, show_pedigree: true };
  return { snap, dog };
}
const shares = (b) => b.list.map((c) => [c.name, c.n]);

test('what an ancestor is to the dog', () => {
  assert.deepEqual([['dam'], ['sire'], ['sire', 'dam'], ['dam', 'sire'], ['sire', 'sire', 'dam'], Array(5).fill('sire')].map(relation),
    ['Mother', 'Father', 'Grandmother', 'Grandfather', 'Great-Grandmother', 'Great-Great-Great-Grandfather']);
});

test('the furthest whole generation alone is counted, most first, not known last; each country lists its ancestors by relationship', async () => {
  const { snap, dog } = await site();
  const d = { ...dog, ancestors: ancestors('Romania USA', 'Poland Romania - USA', 'Peru') };
  d.ancestors.find((a) => a.path === 'dam.sire').country_of_origin = 'United States';
  const b = breakdownOf(snap, d);
  assert.deepEqual([b.deep, b.total, shares(b)], [2, 4, [['United States', 2], ['Poland', 1], ['Romania', 1]]], 'USA and United States are one; the part of a third generation is left out');
  assert.deepEqual(b.list[0].kin, [['Mother', 1], ['Grandmother', 1], ['Grandfather', 1]]);
  assert.deepEqual(b.list[2].kin, [['Father', 1], ['Grandmother', 1]]);
  // A country with no flag has its row; one only nearer the dog is named under the list.
  const e = { ...dog, ancestors: ancestors('Romania USA', 'Atlantis - USA USA') };
  const f = breakdownOf(snap, e);
  assert.deepEqual(shares(f), [['United States', 2], ['Atlantis', 1], ['Not known', 1]]);
  assert.deepEqual(f.also.map((c) => [c.name, c.kin]), [['Romania', [['Father', 1]]]]);
  const html = breakdownLink(snap, e);
  assert.match(html, /Also in the pedigree<\/b> Romania: Father</);
  assert.match(html, /Based on Juno&#39;s 4 ancestors two generations back\./);
  assert.match(html, /<li>Mother<\/li><li>Grandmother \(1\)<\/li><li>Grandfather \(1\)<\/li>/);
  assert.match(html, /United States <small>2 of 4<\/small><\/span><b>50%</);
  assert.doesNotMatch(html, /Secret|style="/, 'no names, no inline styles');
});

test('five whole generations: 32 dogs; a country has its own colour, two in one chart never the same', async () => {
  const { snap, dog } = await site();
  const row = (n, c = 'USA') => Array(n).fill(c).join(' ');
  const d = { ...dog, ancestors: ancestors(row(2), row(4), row(8), row(16), `${row(10, 'Hungary')} ${row(12)} Peru Chile Cuba Poland Serbia Romania Russia Canada ${row(2, '-')}`) };
  const b = breakdownOf(snap, d);
  assert.equal(b.total, 32);
  assert.deepEqual(shares(b).slice(0, 2), [['United States', 12], ['Hungary', 10]]);
  assert.equal(shares(b).at(-1)[0], 'Not known');
  const small = { ...dog, ancestors: ancestors('Peru Hungary') };
  const colours = [...breakdownLink(snap, small).matchAll(/<i class="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(colours, ['bd-c1', 'bd-c0'], 'Hungary keeps its own');
  assert.match(breakdownLink(snap, d), /<i class="bd-none">/);
});

test('not shown: its pedigree off, a parent missing, most countries not known, or all from home', async () => {
  const { snap, dog } = await site();
  const known = ancestors('Romania USA');
  assert.ok(breakdownLink(snap, { ...dog, ancestors: known }));
  assert.equal(breakdownLink(snap, { ...dog, ancestors: known, show_pedigree: false }), '');
  assert.equal(breakdownLink(snap, { ...dog, ancestors: known.slice(0, 1) }), '');
  assert.ok(breakdownOf(snap, { ...dog, ancestors: ancestors('USA USA', 'Peru USA - -') }), 'half is enough');
  assert.equal(breakdownOf(snap, { ...dog, ancestors: ancestors('USA USA', 'Peru - - -') }), null);
  assert.equal(breakdownOf(snap, { ...dog, ancestors: ancestors('USA USA') }), null);
});

test('on a card only with its Origin line; on its page beside Origin; the owner\'s ring or filled chart', async () => {
  const { snap, dog } = await site();
  const d = { ...dog, ancestors: ancestors('Romania USA').map((a) => (a.path === 'sire' ? { ...a, imported: true, import_country: 'Romania' } : a)) };
  assert.doesNotMatch(dogCard(snap, d), /data-bd/);
  for (const back of [['call', 'origin'], ['call', 'tests', 'origin']]) {
    assert.match(dogCard(snap, d, { show: { ...structuredClone(SHOW_DEFAULT.dogs), back } }), /Import Ancestry • Romania<button type="button" class="seebd" data-bd/);
  }
  const page = (x) => renderPage({ ...snap, dogs: [x] }, { path: '/dogs/juno', origin: 'https://x', today: '2026-11-20', preview: true }).html;
  assert.match(page(d), /<dt>Origin<\/dt><dd>Import Ancestry • Romania &nbsp;<button[^>]*data-bd/);
  assert.match(page(d), /class="bd-ring"[\s\S]*<b>2<\/b><span>parents</);
  const pie = (await site({ breakdown_chart: 'pie' })).snap;
  const filled = breakdownLink(pie, d);
  assert.match(filled, /class="bd-ring pie"/);
  assert.doesNotMatch(filled, /<span>parents/);
  assert.equal(DEFAULT_RULES.dogs.breakdown_chart, 'ring');
});
