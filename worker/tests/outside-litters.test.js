// Outside litters (migration 0048, docs/plans/outside-litters.md): another kennel's
// litter, like foster puppies she raises. Shown only where a block asks for it, with
// "Bred by", and its waitlist and full-registration buttons on its own waitlist link.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv, addSite } from './helpers/env.js';

const { buildSnapshot } = await import('../src/publish.js');
const { renderPage } = await import('../src/render/index.js');
const { newBlock, HOME_DEFAULT } = await import('../src/content/blocks.js');
const { importContent, exportContent } = await import('../src/content/io.js');
const { saveRecord } = await import('../src/content/records.js');
const { AK_SAMPLE } = await import('../src/content/akSample.js');
const { blockRows, litterChoices, ownLitters } = await import('../src/render/parts.js');

const WAIT = 'https://waitlist.example/foster';
const FOSTER = {
  slug: 'foster-2027', name: 'The Foster litter', stage: 'current', born_on: '2027-01-20', ready_on: '2027-03-30',
  outside: true, outside_name: 'Oakridge Bostons', outside_url: 'https://oakridge.example', outside_waitlist_url: WAIT,
  ask_full_reg: true, show_prices: true, price_female: 2500, full_reg_female: 1000,
  puppies: [{ slug: 'fern', name: 'Fern', sex: 'female', status: 'available' }],
};
const PLANNED = { slug: 'foster-next', name: 'Foster planned', stage: 'planned', outside: true, outside_name: 'Oakridge Bostons', outside_waitlist_url: WAIT };
const KENNEL = { field: 'kennel', op: 'is', value: 'outside' };
const fosterBlock = () => ({ ...newBlock('litters', 'litters-2'), where: [...newBlock('litters', 'x').where, KENNEL] });

async function site() {
  const env = await makeEnv();
  const s = await addSite(env, 'akfoster');
  const doc = structuredClone(AK_SAMPLE);
  doc.litters.push(structuredClone(FOSTER), structuredClone(PLANNED));
  await importContent(env, s.id, doc);
  const snap = await buildSnapshot(env, s.id);
  // Her foster page: a page she added, with Litter cards for other kennels' litters.
  const withFoster = (blocks = [{ id: 'head', type: 'head' }, fosterBlock()]) => ({
    ...snap,
    pages: { ...snap.pages, 'x-foster': { enabled: true, path: '/foster', heading: 'Foster puppies' } },
    layout: { ...snap.layout, custom: [{ id: 'x-foster', name: 'Foster puppies', path: '/foster', group: 'puppies' }], 'x-foster': blocks },
  });
  const draw = (sn, p) => renderPage(sn, { path: p, origin: 'https://x', today: '2027-03-10', preview: true }).html;
  return { env, s, snap, withFoster, draw };
}
const main = (html) => html.slice(html.indexOf('<main'), html.indexOf('</main>'));

test('an outside litter is kept, exported and read back; off, its kennel and links are cleared', async () => {
  const { env, s, snap } = await site();
  const l = snap.litters.find((x) => x.slug === 'foster-2027');
  assert.equal(l.outside, true);
  assert.equal(l.outside_waitlist_url, WAIT);
  const back = (await exportContent(env, s.id)).litters.find((x) => x.slug === 'foster-2027');
  assert.equal(back.outside, true);
  assert.equal(back.outside_name, 'Oakridge Bostons');
  assert.equal(back.outside_waitlist_url, WAIT);
  // Saved as hers: the outside kennel and links go.
  const row = await env.DB.prepare("SELECT id FROM litters WHERE site_id = ? AND slug = 'foster-2027'").bind(s.id).first();
  await saveRecord(env, s.id, 'litters', row.id, { name: 'The Foster litter', stage: 'current', show_puppy_photos: false, outside: false, outside_name: 'Oakridge Bostons', outside_url: 'https://oakridge.example', outside_waitlist_url: WAIT });
  const after = await env.DB.prepare('SELECT outside, outside_name, outside_url, outside_waitlist_url FROM litters WHERE id = ?').bind(row.id).first();
  assert.deepEqual({ ...after }, { outside: 0, outside_name: null, outside_url: null, outside_waitlist_url: null });
});

test('blocks: one that doesn\'t ask leaves outside litters and their pups out; Whose litter shows them', async () => {
  const { snap } = await site();
  const slugs = (b) => blockRows(snap, b, '2027-03-10').map((x) => x.slug);
  const plain = newBlock('litters', 'l');
  assert.ok(!slugs(plain).includes('foster-2027'));
  assert.ok(!slugs(plain).includes('foster-next'));
  assert.deepEqual(slugs(fosterBlock()), ['foster-2027', 'foster-next']);
  const both = { ...plain, where: [...plain.where, { field: 'kennel', op: 'one_of', value: ['mine', 'outside'] }] };
  assert.ok(slugs(both).includes('foster-2027') && slugs(both).includes('gem-2026'));
  // Pup cards: by its litter's kennel.
  const pups = { ...newBlock('pups', 'p'), where: [] };
  assert.ok(!slugs(pups).includes('fern'));
  assert.deepEqual(slugs({ ...pups, where: [{ field: 'litter.kennel', op: 'is', value: 'outside' }] }), ['fern']);
});

test('her own places leave an outside litter out: Home, the Puppies page, her forms\' litter questions', async () => {
  const { snap, draw } = await site();
  assert.ok(!ownLitters(snap).some((l) => l.outside));
  assert.ok(!litterChoices(snap).includes('The Foster litter'));
  for (const p of ['/', '/litters']) assert.doesNotMatch(main(draw(snap, p)), /Foster|Oakridge/, p);
  assert.doesNotMatch(draw(snap, '/contact'), /The Foster litter/);
});

test('her foster page: Bred by, its own waitlist in a new tab, no View all puppies', async () => {
  const { withFoster, draw } = await site();
  const html = main(draw(withFoster(), '/foster'));
  assert.match(html, /The Foster litter/);
  assert.match(html, /<span class="cowith"><span>Bred by <a href="https:\/\/oakridge.example\/" rel="noopener">Oakridge Bostons<\/a><\/span><\/span>/);
  assert.match(html, new RegExp(`<a class="more" href="${WAIT}" target="_blank" rel="noopener">See the waitlist</a>`));
  assert.doesNotMatch(html, /View all puppies/);
  assert.doesNotMatch(html, /The Gem litter/, 'only outside litters');
});

test('an outside litter\'s page: back to her foster page, Bred by in its facts, full registration on its waitlist', async () => {
  const { snap, withFoster, draw } = await site();
  const page = draw(withFoster(), '/litters/foster-2027');
  assert.match(page, /<p class="breadcrumb center"><a href="\/foster">Foster puppies<\/a><\/p>/);
  assert.match(page, /<dt>Bred by<\/dt><dd><a href="https:\/\/oakridge.example\/" rel="noopener">Oakridge Bostons<\/a><\/dd>/);
  assert.match(page, new RegExp(`href="${WAIT}" target="_blank" rel="noopener">Ask about full registration`));
  assert.match(page, /Full Registration Surcharge/);
  assert.doesNotMatch(page, /\/contact\?full-reg=foster-2027/);
  // A pup's Ask about this puppy goes there too.
  assert.match(page, new RegExp(`href="${WAIT}" target="_blank" rel="noopener">Ask about this puppy`));
  assert.match(draw(withFoster(), '/litters/foster-2027/fern'), new RegExp(`class="btn solid" href="${WAIT}" target="_blank"`));
  // No page lists it: no breadcrumb.
  assert.doesNotMatch(draw(snap, '/litters/foster-2027'), /class="breadcrumb center"/);
  // Her own litters' still go to the Puppies page and her own forms.
  assert.match(draw(snap, '/litters/gem-2026'), /<p class="breadcrumb center"><a href="\/litters">/);
});

test('with no waitlist link, an outside litter\'s waitlist buttons don\'t show', async () => {
  const { withFoster, draw } = await site();
  const sn = withFoster();
  const bare = { ...sn, litters: sn.litters.map((l) => (l.outside ? { ...l, outside_waitlist_url: null } : l)) };
  const html = main(draw(bare, '/litters/foster-2027'));
  assert.doesNotMatch(html, /Ask about this puppy|Ask about full registration|\/waitlist/);
  assert.doesNotMatch(main(draw(bare, '/foster')), /See the waitlist/);
});

test('HOME_DEFAULT is unchanged by outside litters', () => {
  assert.equal(HOME_DEFAULT.find((b) => b.type === 'litters').where.some((c) => c.field === 'kennel'), false);
});
