// Origin and lineage (docs/plans/kennelos-contract.md C4, C7, step 6): KennelOS's
// origin and lineage sections land on a dog; import and import-descended as fields and
// as the Origin item; a dog's pedigree page; her Pedigree card's Make a dog
// record for a KennelOS ancestor known by name.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { editorOf, pedigreeWith, saveEditor } from './helpers/editor.js';
import { makeEnv, call, addSite } from './helpers/env.js';

const { importContent } = await import('../src/content/io.js');
const { AK_SAMPLE } = await import('../src/content/akSample.js');
const { inviteToSite } = await import('../src/auth.js');
const { buildSnapshot, forgetSnapshots } = await import('../src/publish.js');
const { loadBuild, saveBuild } = await import('../src/content/rules.js');
const { withProfile, cleanProfile, cleanBlock, SHOW_DEFAULT } = await import('../src/content/blocks.js');
const { blockRows, dogCard, recordCtx, originText } = await import('../src/render/parts.js');
const { renderPage, sitePaths } = await import('../src/render/index.js');
const { pedigreeOf, matches } = await import('../src/content/fields.js');

const M = 'manage.kennelport.com';
const API = 'api.kennelport.com';
const KENNEL = 'kennel-1';
const TODAY = '2026-11-20';
const origin = { origin: `https://${M}` };

async function linkedSite() {
  forgetSnapshots();
  const env = await makeEnv();
  const site = await addSite(env, 'akbostons', { kennel_name: 'AK Boston Terriers' });
  await importContent(env, site.id, AK_SAMPLE);
  await inviteToSite(env, site.id, 'b@example.com', 'owner', { manageUrl: 'x', siteUrl: 'y' });
  await call(env, M, '/signin', { method: 'POST', headers: origin, body: new URLSearchParams({ email: 'b@example.com' }) });
  const code = env.DB.raw.prepare("SELECT subject FROM dev_outbox WHERE kind = 'code' ORDER BY id DESC").get().subject.match(/\d{6}/)[0];
  const cookie = (await call(env, M, '/signin/verify', { method: 'POST', headers: origin, body: new URLSearchParams({ email: 'b@example.com', code }) })).headers.get('set-cookie').split(';')[0];
  const get = async (p) => (await call(env, M, `/s/akbostons${p}`, { headers: { cookie } })).text();
  const post = (p, body = {}) => call(env, M, `/s/akbostons${p}`, { method: 'POST', headers: { cookie, ...origin }, body: new URLSearchParams(body) });
  const html = await (await post('/kennelos/code')).text();
  const linkCode = html.match(/class="code">([A-Z0-9-]+)</)[1];
  const { token } = await (await call(env, API, '/v1/link', { method: 'POST', body: JSON.stringify({ code: linkCode, kennel_id: KENNEL }), headers: { 'content-type': 'application/json' } })).json();
  let n = 0;
  const send = async (dogs) => {
    const r = await call(env, API, '/v1/bundle', { method: 'POST', body: JSON.stringify({ format: 1, bundle_id: `lineage-${++n}-xxxxxx`, kennel_id: KENNEL, dogs, litters: [], pairings: [], heats: [] }), headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` } });
    assert.equal(r.status, 200, await r.clone().text());
    return r.json();
  };
  const dog = (kos) => env.DB.raw.prepare('SELECT * FROM dogs WHERE site_id = ? AND kennelos_id = ?').get(site.id, kos);
  const byName = (name) => env.DB.raw.prepare('SELECT * FROM dogs WHERE site_id = ? AND call_name = ?').get(site.id, name);
  return { env, site, get, post, send, dog, byName };
}

// Atlas, imported from Hungary, his sire Duna (pedigree only, imported) and dam Lili.
// Pippa, Atlas × Clover; her grandsire Duna. Wren: no lineage sent.
const ATLAS = {
  id: 'k-atlas', call_name: 'Atlas', sex: 'male', status: 'active_breeding', imported: true, import_country: 'Hungary', breed: 'Boston Terrier',
  sire_id: 'k-duna', dam_id: null,
  ancestors: [
    { id: 'k-duna', path: 'sire', call_name: 'Duna', registered_name: 'Dunai Duna', titles: ['HCH'], imported: true, import_country: 'Hungary' },
    { id: 'k-lili', path: 'dam', call_name: 'Lili', titles: [], imported: false },
  ],
};
const CLOVER = { id: 'k-clover', call_name: 'Clover', sex: 'female', status: 'active_breeding', imported: false, ancestors: [] };
const PIPPA = {
  id: 'k-pippa', call_name: 'Pippa', sex: 'female', status: 'active_breeding', imported: false, sire_id: 'k-atlas', dam_id: 'k-clover',
  ancestors: [
    { id: 'k-atlas', path: 'sire', call_name: 'Atlas', titles: ['CH'], imported: true, import_country: 'Hungary' },
    { id: 'k-clover', path: 'dam', call_name: 'Clover', titles: [], imported: false },
    { id: 'k-duna', path: 'sire.sire', call_name: 'Duna', titles: ['HCH'], imported: true, import_country: 'Romania' },
    { id: 'k-lili', path: 'sire.dam', call_name: 'Lili', titles: [], imported: false },
  ],
};
const WREN = { id: 'k-wren', call_name: 'Wren', sex: 'female', status: 'active_breeding' };

test('origin and lineage land on a dog: its origin, breed, parents and ancestors, KennelOS\'s from then on', async () => {
  const { send, dog, get, post } = await linkedSite();
  // Pippa comes first: her sire and dam are made later in the same bundle, and still link.
  await send([PIPPA, ATLAS, CLOVER, WREN]);
  const [atlas, clover, pippa, wren] = ['k-atlas', 'k-clover', 'k-pippa', 'k-wren'].map(dog);
  assert.deepEqual([atlas.imported, atlas.import_country, atlas.breed, atlas.kennelos_origin], [1, 'Hungary', 'Boston Terrier', 17]);
  assert.deepEqual([clover.imported, clover.kennelos_origin], [0, 1]);
  assert.deepEqual([pippa.sire_id, pippa.dam_id, pippa.sire_name], [atlas.id, clover.id, null]);
  // Duna isn't a dog on the site: Atlas's sire is his name.
  assert.deepEqual([atlas.sire_id, atlas.sire_name, atlas.dam_name], [null, 'Duna', 'Lili']);
  assert.deepEqual(JSON.parse(pippa.ancestors).map((a) => a.path), ['sire', 'dam', 'sire.sire', 'sire.dam']);
  // No lineage sent: nothing stored, and her parents stay hers.
  assert.deepEqual([wren.ancestors, wren.kennelos_origin, wren.imported], [null, 0, null]);

  // Her dog form: what KennelOS sent is locked; Wren's parents and origin are hers.
  const wrenPage = await get(`/dogs/${wren.id}`);
  const at = editorOf(await get(`/dogs/${atlas.id}`));
  assert.deepEqual([at.rec.from, at.rec.importFrom, at.rec.sireName, at.rec.breed], ['import', 'Hungary', 'Duna', 'Boston Terrier']);
  assert.ok(['from', 'importFrom', 'sire', 'sireName', 'breed'].every((f) => at.ctx.lock.includes(f)));
  assert.ok(!['from', 'sire', 'dam', 'breed'].some((f) => editorOf(wrenPage).ctx.lock.includes(f)));
  await post(`/dogs/${wren.id}`, { call_name: 'Wren', sex: 'female', slug: wren.slug, show_on_site: '1', life_stage: 'breeding', sire_name: 'Moose', imported: '1', import_country: 'Romania' });
  assert.deepEqual([dog('k-wren').sire_name, dog('k-wren').imported, dog('k-wren').import_country], ['Moose', 1, 'Romania']);

  // An older KennelOS (neither section): what's stored stays.
  await send([{ id: 'k-atlas', call_name: 'Atlas', sex: 'male', status: 'active_breeding' }, { id: 'k-pippa', call_name: 'Pippa', sex: 'female', status: 'active_breeding' }]);
  assert.deepEqual([dog('k-atlas').imported, dog('k-atlas').sire_name, dog('k-pippa').sire_id], [1, 'Duna', atlas.id]);
  assert.equal(dog('k-pippa').ancestors, pippa.ancestors);
});

test('a lineage KennelOS knows only in part: a parent it doesn\'t name stays hers', async () => {
  const { send, dog, env } = await linkedSite();
  await send([WREN]);
  env.DB.raw.prepare("UPDATE dogs SET dam_name = 'Her own Mabel' WHERE kennelos_id = 'k-wren'").run();
  await send([{ ...WREN, ancestors: [{ id: 'k-moose', path: 'sire', call_name: 'Moose' }] }]);
  assert.deepEqual([dog('k-wren').sire_name, dog('k-wren').dam_name], ['Moose', 'Her own Mabel']);
});

test('import and import-descended: fields, the owner\'s generations, her switch, and the Origin item', async () => {
  const { send, env, site, dog } = await linkedSite();
  await send([PIPPA, ATLAS, CLOVER]);
  let snap = await buildSnapshot(env, site.id);
  const names = (where, s = snap) => blockRows(s, cleanBlock({ id: 'd', type: 'dogs', where }), TODAY).map((d) => d.call_name).filter((x) => ['Atlas', 'Clover', 'Pippa'].includes(x)).sort();
  assert.deepEqual(names([{ field: 'import', op: 'yes' }]), ['Atlas']);
  // Pippa has an imported sire and grandsire. Atlas has an imported sire too, but is an
  // import himself (the owner's definition: born in the breeder's country).
  assert.deepEqual(names([{ field: 'import_descended', op: 'yes' }]), ['Pippa']);
  assert.deepEqual(names([{ field: 'breed', op: 'is', value: 'boston terrier' }]), ['Atlas', 'Clover', 'Pippa'], 'the breed all her dogs share, where KennelOS sent none');

  // Origin: the dog's own country, or every different one of its imported ancestors, nearest first.
  const by = (s, n) => s.dogs.find((d) => d.call_name === n);
  assert.equal(originText(snap, by(snap, 'Atlas')), 'Import • Hungary');
  assert.equal(originText(snap, by(snap, 'Pippa')), 'Import Ancestry • Hungary, Romania');
  assert.equal(originText(snap, by(snap, 'Clover')), '');
  // On a card only where the owner puts it.
  assert.doesNotMatch(dogCard(snap, by(snap, 'Pippa')), /<span>Origin|>Import/);
  const show = { ...structuredClone(SHOW_DEFAULT.dogs), back: ['call', 'origin'] };
  assert.match(dogCard(snap, by(snap, 'Pippa'), { show }), /<ul class="tests"><li><span>Origin<\/span><span>Import Ancestry • Hungary, Romania<\/span><\/li><\/ul>/);

  // The owner's generations: parents only. Pippa's imported sire still counts.
  const build = await loadBuild(env, site.id);
  await saveBuild(env, site.id, { ...build, rules: { dogs: { import_generations: 1 } } });
  snap = await buildSnapshot(env, site.id);
  assert.equal(originText(snap, by(snap, 'Pippa')), 'Import Ancestry • Hungary');
  // Her switch leaves one dog out.
  env.DB.raw.prepare('UPDATE dogs SET import_descended_off = 1 WHERE id = ?').run(dog('k-pippa').id);
  snap = await buildSnapshot(env, site.id);
  assert.deepEqual(names([{ field: 'import_descended', op: 'yes' }]), []);
  // A litter's parents: from an import.
  const rc = recordCtx(snap, TODAY);
  assert.ok(matches('litter', { dam_id: by(snap, 'Pippa').id, sire_id: by(snap, 'Atlas').id, puppies: [] }, [{ field: 'a_parent.import', op: 'yes' }], rc));
});

const by = (snap, name) => snap.dogs.find((d) => d.call_name === name);
test('its pedigree page: on dog by dog; each ancestor opens a card, See profile only for a dog on the site', async () => {
  const { send, env, site, dog } = await linkedSite();
  const withReg = structuredClone(PIPPA);
  const duna = withReg.ancestors.find((a) => a.id === 'k-duna');
  Object.assign(duna, { registry: 'MEOE', registration_number: 'MET 12/345' });
  // Clover's parents, so all four grandparents are known.
  withReg.ancestors.push({ id: 'k-bo', path: 'dam.sire', call_name: 'Bo', titles: [] }, { id: 'k-fern', path: 'dam.dam', call_name: 'Fern', titles: [] });
  await send([withReg, { ...ATLAS, registration_number: 'NP111' }, CLOVER]);
  const at = async (path) => renderPage(await buildSnapshot(env, site.id), { path, origin: 'https://x', today: TODAY, preview: true });
  const link = /href="\/dogs\/pippa\/pedigree"/;
  // Off to start: no page, no link, even with a layout that asked for the old part.
  const pr = cleanProfile('dog', { ...cleanProfile('dog', null), parts: { ...cleanProfile('dog', null).parts, below: ['pedigree', 'litters'] } });
  assert.equal(pr.parts.below.includes('pedigree'), false);
  assert.equal((await at('/dogs/pippa/pedigree')).status, 404);
  assert.doesNotMatch((await at('/dogs/pippa')).html, link);
  env.DB.raw.prepare('UPDATE dogs SET show_pedigree = 1 WHERE id = ?').run(dog('k-pippa').id);
  const snap = await buildSnapshot(env, site.id);
  assert.match((await at('/dogs/pippa')).html, link);
  assert.match(dogCard(snap, by(snap, 'Pippa')), link);
  assert.doesNotMatch(dogCard(snap, by(snap, 'Atlas')), /pedigree/);
  assert.ok(sitePaths(snap, { today: TODAY }).includes('/dogs/pippa/pedigree'));
  const { status, html } = await at('/dogs/pippa/pedigree');
  assert.equal(status, 200);
  const card = (name) => html.match(new RegExp(`<b>${name}</b>.*?<template>([\\s\\S]*?)</template>`))[1];
  // Atlas is on the site; Duna is known from the pedigree only, with his registration.
  assert.match(card('Atlas'), /<dt>Sex<\/dt><dd>Male<\/dd>[\s\S]*<dt>Registration #<\/dt><dd>NP111<\/dd>[\s\S]*href="\/dogs\/atlas">See profile/);
  assert.match(card('Duna'), /<dt>Registry<\/dt><dd>MEOE<\/dd><dt>Registration #<\/dt><dd>MET 12\/345<\/dd>/);
  assert.doesNotMatch(card('Duna'), /See profile/);
  assert.doesNotMatch(html, /k-duna/, 'KennelOS ids stay off the site');
  // A number is on no other page.
  for (const p of ['/dogs', '/dogs/atlas', '/dogs/pippa']) assert.doesNotMatch((await at(p)).html, /NP111|MET 12/);
  // No parent known: nothing to show.
  env.DB.raw.prepare('UPDATE dogs SET show_pedigree = 1 WHERE id = ?').run(dog('k-clover').id);
  const c = await buildSnapshot(env, site.id);
  if (!pedigreeOf(by(c, 'Clover'), recordCtx(c, TODAY)).length) assert.equal((await at('/dogs/clover/pedigree')).status, 404);
});

// Every place in `gens` whole generations, nearest first: 'sire', 'dam', 'sire.sire'…
const places = (gens) => {
  const out = [];
  let row = [''];
  for (let g = 0; g < gens; g++) out.push(...(row = row.flatMap((p) => ['sire', 'dam'].map((x) => (p ? `${p}.${x}` : x)))));
  return out;
};
const ancestorAt = (path) => ({ id: `k-${path}`, path, call_name: `At ${path}`, titles: [] });

test('only whole generations are shown: a few dogs of the next one back stay off, and one parent alone shows nothing', async () => {
  const draw = async (paths) => {
    // A site each: a parent known once stays on the dog's own record.
    const { send, env, site, dog } = await linkedSite();
    await send([{ ...PIPPA, sire_id: paths.includes('sire') ? 'k-sire' : null, dam_id: paths.includes('dam') ? 'k-dam' : null, ancestors: paths.map(ancestorAt) }]);
    env.DB.raw.prepare('UPDATE dogs SET show_pedigree = 1 WHERE id = ?').run(dog('k-pippa').id);
    const snap = await buildSnapshot(env, site.id);
    return { snap, card: dogCard(snap, by(snap, 'Pippa')), ...renderPage(snap, { path: '/dogs/pippa/pedigree', origin: 'https://x', today: TODAY, preview: true }) };
  };
  const boxes = (html) => html.match(/<button[^>]*class="ped-box/g).length;
  // All four generations and two of the fifth: four are drawn.
  let r = await draw([...places(4), 'sire.sire.sire.sire.sire', 'sire.sire.sire.sire.dam']);
  assert.match(r.html, /class="ped gens-4"/);
  assert.match(r.html, /Show one more generation/);
  assert.equal(boxes(r.html), 31, 'the dog and its 30 ancestors');
  assert.doesNotMatch(r.html, /At (?:sire\.){4}|Unknown/);
  // All five.
  r = await draw(places(5));
  assert.match(r.html, /class="ped gens-5"/);
  assert.equal(boxes(r.html), 63);
  // One grandparent missing: the parents, whatever is known further back.
  r = await draw(places(4).filter((p) => p !== 'dam.dam'));
  assert.match(r.html, /class="ped gens-1"/);
  assert.equal(boxes(r.html), 3);
  // One parent alone: no page and no link, though tags and conditions still know the line.
  r = await draw(places(3).filter((p) => p.startsWith('sire')));
  assert.equal(r.status, 404);
  assert.doesNotMatch(r.card, /\/pedigree"/);
  assert.equal(pedigreeOf(by(r.snap, 'Pippa'), recordCtx(r.snap, TODAY)).length, 7);
});

test('five generations on its pedigree page; a titled dog is highlighted, with a key', async () => {
  const { send, env, site, dog } = await linkedSite();
  // Every dog of five generations; the sire line's dog of generation `titled` has a title.
  const sent = (titled) => ({ ...PIPPA, dam_id: 'k-dam', sire_id: 'k-sire', ancestors: places(5).map((path) => ({ ...ancestorAt(path), titles: path === Array(titled).fill('sire').join('.') ? ['CH'] : [] })) });
  const pippa = async () => by(await buildSnapshot(env, site.id), 'Pippa');
  const draw = async () => renderPage(await buildSnapshot(env, site.id), { path: '/dogs/pippa/pedigree', origin: 'https://x', today: TODAY, preview: true }).html;
  await send([sent(5)]);
  // The fifth goes out for every dog, its pedigree page on or not: these two rules read it.
  assert.equal((await pippa()).ancestors.length, 62);
  const holds = async (field) => { const s = await buildSnapshot(env, site.id); return matches('dog', by(s, 'Pippa'), [{ field, op: 'yes' }], recordCtx(s, TODAY)); };
  assert.ok(await holds('champion_descended'), 'a champion five generations back');
  assert.ok(!(await holds('import_descended')));
  await send([{ ...sent(0), ancestors: sent(0).ancestors.map((a) => (a.path === 'dam.dam.sire.dam.dam' ? { ...a, imported: true, import_country: 'Peru' } : a)) }]);
  assert.ok(await holds('import_descended'), 'an import five generations back');
  assert.ok(!(await holds('champion_descended')));
  const build = await loadBuild(env, site.id);
  await saveBuild(env, site.id, { ...build, rules: { dogs: { import_generations: 4 } } });
  assert.ok(!(await holds('import_descended')), 'the owner\'s own number still holds');
  await saveBuild(env, site.id, { ...build, rules: { dogs: {} } });
  await send([sent(5)]);
  env.DB.raw.prepare('UPDATE dogs SET show_pedigree = 1 WHERE id = ?').run(dog('k-pippa').id);
  const snap = await buildSnapshot(env, site.id);
  assert.equal(pedigreeOf(by(snap, 'Pippa'), recordCtx(snap, TODAY)).length, 30, 'Ancestry still goes four back');
  let html = await draw();
  assert.match(html, /class="ped gens-5"/);
  assert.match(html, /<li class="g5"><button[^>]*class="ped-box sire titled"[^>]*><b>At sire\.sire\.sire\.sire\.sire</);
  assert.equal(html.match(/ titled"/g).length, 1);
  assert.match(html, /Show two more generations/);
  // A phone hides the fifth until the tap, so its key waits too.
  assert.match(html, /<p class="ped-key late"><i aria-hidden="true"><\/i>Highlighted dogs have titled or championed in their country</);
  await send([sent(2)]);
  assert.match(await draw(), /<p class="ped-key"><i/);
  await send([{ ...sent(0), titles: ['CGC'] }]);
  assert.match(await draw(), /class="ped-box dam titled"[\s\S]*<p class="ped-key self">/);
  await send([{ ...sent(0), titles: [], title_rows: [] }].map(({ title_rows: _t, ...d }) => d));
  env.DB.raw.prepare('UPDATE dogs SET titles = NULL').run();
  html = await draw();
  assert.doesNotMatch(html, /ped-key| titled"/, 'no title, no highlight, no key');
});

test('her records\' pedigree, with no KennelOS: the same part, from her dogs\' sire and dam', async () => {
  forgetSnapshots();
  const env = await makeEnv();
  const s = await addSite(env, 'akped');
  const doc = structuredClone(AK_SAMPLE);
  Object.assign(doc.dogs.find((d) => d.slug === 'boone'), { imported: true, import_country: 'Romania' });
  Object.assign(doc.dogs.find((d) => d.slug === 'ziva'), { sire: 'boone', dam: 'willow' });
  await importContent(env, s.id, doc);
  const snap = await buildSnapshot(env, s.id);
  const ziva = snap.dogs.find((d) => d.slug === 'ziva');
  const rows = pedigreeOf(ziva, recordCtx(snap, TODAY));
  assert.deepEqual(rows.map((r) => [r.path.join('.'), r.call_name.replace(/\*$/, ''), Boolean(r.dog)]), [['sire', 'Boone', true], ['dam', 'Willow', true]]);
  assert.equal(originText(snap, ziva), 'Import Ancestry • Romania');
});

test('Show its pedigree and the registration number, on the dog\'s screen', async () => {
  const { send, get, post, dog } = await linkedSite();
  await send([{ ...PIPPA, registration_number: 'NP222' }, ATLAS, CLOVER]);
  const d = dog('k-pippa');
  assert.equal(d.registration_number, 'NP222');
  assert.match(await get(`/dogs/${d.id}`), /Show its pedigree/);
  const res = await saveEditor(get, post, `/dogs/${d.id}`, { pedShow: true });
  assert.equal(res.error, undefined, JSON.stringify(res).slice(0, 200));
  assert.equal(dog('k-pippa').show_pedigree, 1);
  // KennelOS's next update leaves the switch alone, and an older one the number.
  await send([{ ...PIPPA, color: 'Red' }, ATLAS, CLOVER]);
  assert.deepEqual([dog('k-pippa').show_pedigree, dog('k-pippa').registration_number], [1, 'NP222']);
});

test('her pedigree card: KennelOS\'s ancestors, and Make a dog record for one known by name', async () => {
  const { send, dog, get, post, byName, env, site } = await linkedSite();
  await send([PIPPA, ATLAS, CLOVER]);
  const tree = async (id) => pedigreeWith(editorOf(await get(`/dogs/${id}`)));
  const pippa = dog('k-pippa');
  let p = await tree(pippa.id);
  assert.equal(p.get('sire').id, dog('k-atlas').id);
  assert.deepEqual(p.get('sire.sire'), { name: 'Duna', id: '', make: { dog: pippa.id, path: 'sire.sire' } });
  const made = await post(`/dogs/${pippa.id}/make-ancestor`, { path: 'sire.sire' });
  const duna = byName('Duna');
  assert.equal(made.headers.get('location'), `/s/akbostons/dogs/${duna.id}?note=made_ancestor`);
  assert.deepEqual([duna.outside, duna.sex, duna.titles, duna.imported, duna.import_country, duna.kennelos_ancestor_id], [1, 'male', 'HCH', 1, 'Romania', 'k-duna']);
  p = await tree(pippa.id);
  assert.equal(p.get('sire.sire').id, duna.id);
  // Again: nothing more is made.
  await post(`/dogs/${pippa.id}/make-ancestor`, { path: 'sire.sire' });
  assert.equal(env.DB.raw.prepare("SELECT COUNT(*) AS n FROM dogs WHERE call_name = 'Duna'").get().n, 1);
  // Atlas's sire, Duna by name until now: the next update links him.
  await send([PIPPA, ATLAS, CLOVER]);
  assert.deepEqual([dog('k-atlas').sire_id, dog('k-atlas').sire_name], [duna.id, null]);
  // On the site, Pippa's pedigree links to Duna's page only once he is on it (not my dog: he is).
  const snap = await buildSnapshot(env, site.id);
  const rows = pedigreeOf(snap.dogs.find((d) => d.call_name === 'Pippa'), recordCtx(snap, TODAY));
  assert.equal(rows.find((r) => r.path.join('.') === 'sire.sire').dog?.id, duna.id);
});

test('a bundle\'s lineage is checked: places, depth, names', async () => {
  const { cleanBundle } = await import('../src/kennelos/bundle.js');
  const says = (re) => (err) => re.test(err.extra?.message ?? '');
  const b = (ancestors) => ({ format: 1, bundle_id: 'check-lineage-1', kennel_id: KENNEL, dogs: [{ ...WREN, ancestors }], litters: [], pairings: [], heats: [] });
  assert.throws(() => cleanBundle(b([{ path: 'sire', call_name: 'A' }, { path: 'sire', call_name: 'B' }])), says(/sent twice/));
  assert.throws(() => cleanBundle(b([{ path: 'sire.sire.sire.sire.sire.sire', call_name: 'A' }])), says(/five generations/));
  assert.throws(() => cleanBundle(b([{ path: 'sire' }])), says(/a call name or a registered name/));
  assert.throws(() => cleanBundle(b([{ path: 'sire', call_name: 'A', owner: 'x' }])), says(/not a field/));
  const ok = cleanBundle(b([{ path: 'dam.sire', call_name: 'B', imported: false, import_country: 'Peru' }, { path: 'sire', call_name: 'A' }]));
  assert.deepEqual(ok.dogs[0].ancestors.map((a) => [a.path, a.imported, a.import_country]), [['sire', null, null], ['dam.sire', false, null]]);
});

test('champion-descended: an ancestor with a championship, the owner\'s generations, her switch', async () => {
  const { send, env, site, dog } = await linkedSite();
  // Pippa: sire Atlas (CH), grandsire Duna (HCH). Atlas: his sire, Duna.
  await send([PIPPA, ATLAS, CLOVER]);
  const rows = async () => {
    const snap = await buildSnapshot(env, site.id);
    return (where) => blockRows(snap, cleanBlock({ id: 'd', type: 'dogs', where }), TODAY).map((d) => d.call_name).filter((x) => ['Atlas', 'Clover', 'Pippa'].includes(x)).sort();
  };
  let names = await rows();
  assert.deepEqual(names([{ field: 'champion_descended', op: 'yes' }]), ['Atlas', 'Pippa']);
  assert.deepEqual(names([{ field: 'ancestor_title', op: 'includes', value: 'hch' }]), ['Atlas', 'Pippa']);
  // Parents only: still both, each from its own sire. A list of titles saved before is ignored.
  const build = await loadBuild(env, site.id);
  await saveBuild(env, site.id, { ...build, rules: { dogs: { champion_titles: 'GCH', champion_generations: 1 } } });
  names = await rows();
  assert.deepEqual(names([{ field: 'champion_descended', op: 'yes' }]), ['Atlas', 'Pippa']);
  // Her switch.
  env.DB.raw.prepare('UPDATE dogs SET champion_descended_off = 1 WHERE id = ?').run(dog('k-pippa').id);
  names = await rows();
  assert.deepEqual(names([{ field: 'champion_descended', op: 'yes' }]), ['Atlas']);
});

test('champion-descended from her own records, with no KennelOS', async () => {
  forgetSnapshots();
  const env = await makeEnv();
  const s = await addSite(env, 'akchamp');
  const doc = structuredClone(AK_SAMPLE);
  Object.assign(doc.dogs.find((d) => d.slug === 'boone'), { titles: 'GCHB CH' });
  Object.assign(doc.dogs.find((d) => d.slug === 'ziva'), { sire: 'boone', dam: 'willow' });
  await importContent(env, s.id, doc);
  const snap = await buildSnapshot(env, s.id);
  const names = blockRows(snap, cleanBlock({ id: 'd', type: 'dogs', where: [{ field: 'champion_descended', op: 'yes' }] }), TODAY).map((d) => d.slug);
  assert.ok(names.includes('ziva'));
  assert.ok(!names.includes('boone'));
});

test('country of origin (origin_country) and the owner\'s two conditions: Import-descended and Foreign bloodlines', async () => {
  const { send, env, site, dog, get } = await linkedSite();
  // Clover: from the United States. Her sire Bojan, pedigree only, from Serbia and never
  // imported; Pippa (Atlas × Clover) from the United States.
  const clover = { ...CLOVER, country_of_origin: 'United States', ancestors: [{ id: 'k-bojan', path: 'sire', call_name: 'Bojan', imported: false, country_of_origin: 'Serbia' }] };
  const pippa = { ...PIPPA, country_of_origin: 'United States', ancestors: [...PIPPA.ancestors, { id: 'k-bojan', path: 'dam.sire', call_name: 'Bojan', imported: false, country_of_origin: 'Serbia' }] };
  await send([pippa, { ...ATLAS, country_of_origin: 'Hungary', ancestors: ATLAS.ancestors.map((x) => ({ ...x, country_of_origin: 'Hungary' })) }, clover]);
  assert.deepEqual([dog('k-clover').country_of_origin, dog('k-clover').kennelos_origin], ['United States', 3]);
  assert.equal(JSON.parse(dog('k-clover').ancestors)[0].country_of_origin, 'Serbia');
  const ed = editorOf(await get(`/dogs/${dog('k-clover').id}`));
  assert.deepEqual([ed.rec.country, ed.ctx.lock.includes('country')], ['United States', true]);

  const names = async (where) => blockRows(await buildSnapshot(env, site.id), cleanBlock({ id: 'd', type: 'dogs', where }), TODAY).map((d) => d.call_name).filter((x) => ['Atlas', 'Clover', 'Pippa'].includes(x)).sort();
  const home = (c) => env.DB.raw.prepare('UPDATE sites SET country = ? WHERE id = ?').run(c, site.id);
  home(null);
  // Without her country: no Foreign bloodlines.
  assert.deepEqual(await names([{ field: 'foreign_bloodlines', op: 'yes' }]), []);
  const build = await loadBuild(env, site.id);
  home('united states');
  // Clover: a Serbian sire (not an import). Pippa: Serbian grandsire, Hungarian sire.
  // Atlas: a Hungarian sire.
  assert.deepEqual(await names([{ field: 'foreign_bloodlines', op: 'yes' }]), ['Atlas', 'Clover', 'Pippa']);
  assert.deepEqual(await names([{ field: 'ancestor_country', op: 'includes', value: 'serbia' }]), ['Clover', 'Pippa']);
  // Import-descended: born here with an imported ancestor. Clover's Serbian sire wasn't
  // imported; Atlas is from Hungary.
  assert.deepEqual(await names([{ field: 'import_descended', op: 'yes' }]), ['Pippa']);
  // Parents only: Clover still (her sire), Pippa still (her sire Atlas, from Hungary).
  await saveBuild(env, site.id, { ...build, rules: { dogs: { foreign_generations: 1 } } });
  assert.deepEqual(await names([{ field: 'foreign_bloodlines', op: 'yes' }]), ['Atlas', 'Clover', 'Pippa']);
  // A KennelOS without origin_country: what's stored stays.
  await send([PIPPA, ATLAS, CLOVER]);
  assert.deepEqual([dog('k-clover').country_of_origin, dog('k-clover').kennelos_origin], ['United States', 1]);
});

test('Link, whose line is pedigree-only dogs: champion- and import-descended from what KennelOS reads off a chart', async () => {
  const { send, env, site } = await linkedSite();
  env.DB.raw.prepare("UPDATE sites SET country = 'United States' WHERE id = ?").run(site.id);
  const named = (abbr) => ({ abbr, organization: null, date: null });
  // None of the ancestors is a dog on the site; the sire has no call name and no import country.
  const link = (titles) => ({
    id: 'k-link', call_name: 'Link', sex: 'male', status: 'active_breeding', imported: false, country_of_origin: null, sire_id: 'k-king', dam_id: 'k-ivy',
    ancestors: [
      { id: 'k-king', path: 'sire', call_name: null, registered_name: 'Hill & Dale King', titles: [], imported: true, import_country: null, country_of_origin: 'Romania' },
      { id: 'k-ivy', path: 'dam', call_name: null, registered_name: 'Oak Run Ivy', titles: [], imported: false, import_country: null, country_of_origin: null },
      { id: 'k-duke', path: 'sire.sire', call_name: null, registered_name: 'Hill Duke', titles: titles.map(named), imported: false, import_country: null, country_of_origin: 'Romania' },
    ],
  });
  const read = async (titles) => {
    await send([link(titles)]);
    const snap = await buildSnapshot(env, site.id);
    const d = snap.dogs.find((x) => x.call_name === 'Link');
    const holds = (field, op = 'yes', value) => matches('dog', d, [{ field, op, ...(value ? { value } : {}) }], recordCtx(snap, TODAY));
    return { snap, d, holds };
  };
  const first = await read(['RO CH']);
  assert.ok(first.holds('import_descended'));
  assert.ok(first.holds('champion_descended'));
  assert.ok(first.holds('ancestor_title', 'includes', 'ch') && first.holds('ancestor_title', 'includes', 'ro ch'));
  assert.equal(originText(first.snap, first.d), 'Import Ancestry • Romania');
  assert.doesNotMatch(dogCard(first.snap, first.d), /class="flag/, 'its dam\'s country isn\'t known');
  for (const t of ['CH', 'CH PL', 'INT CH', 'CAN GCHB', 'GCHP2', 'JR CH', 'JCH', 'C.I.B.']) assert.ok((await read([t])).holds('champion_descended'), t);
  for (const t of ['CGC', 'TKN', 'BISS', 'RATCHX']) assert.ok(!(await read([t])).holds('champion_descended'), t);
  // Ancestry: a dog known only from the pedigree, by either name.
  const { siteValues } = await import('../src/content/fields.js');
  const last = await read(['CH']);
  assert.ok(last.holds('descends_from', 'includes', 'hill duke') && !last.holds('descends_from', 'includes', 'link'));
  assert.equal(siteValues('dog', 'descends_from', last.snap.dogs, recordCtx(last.snap, TODAY))['hill duke'], 'Hill Duke');
});

test('blank countries: one button confirms them as the breeder\'s, never a foreign registry\'s, a later one or one KennelOS names', async () => {
  const { env, site, get, post, send } = await linkedSite();
  const { homeBornLists } = await import('../src/content/homeBorn.js');
  const { dogFlags } = await import('../src/render/flags.js');
  const anc = (path, id, registry, country = null, more = {}) => ({ path, id, call_name: id, registered_name: `${id} reg`, titles: [], registry, country_of_origin: country, imported: false, ...more });
  const base = [anc('sire', 'Rom', 'AKC', 'Romania'), anc('dam', 'Penny', 'AKC'), anc('dam.sire', 'Hun', 'MEO'), anc('dam.dam', 'Imp', 'AKC', null, { imported: true })];
  const linc = (ancestors) => ({ ...WREN, ancestors });
  const ids = async (k) => (await homeBornLists(env, site.id))[k].flatMap((x) => x.rows ?? [x]).map((a) => a.id);
  const shown = async () => { forgetSnapshots(); const snap = await buildSnapshot(env, site.id); const d = snap.dogs.find((x) => x.call_name === WREN.call_name); return { snap, d, of: (p) => d.ancestors.find((a) => a.path === p).country_of_origin }; };
  const flag = ({ snap, d }) => dogFlags(d, recordCtx(snap), '');
  const press = async () => post('/dogs/countries', { ids: (await get('/dogs/countries')).match(/name="ids" value="([^"]*)"/)[1] });

  await send([linc(base)]);
  assert.deepEqual([await ids('ask'), await ids('abroad')], [['Penny'], ['Hun']], 'not the import, nor one with a country');
  assert.equal(flag(await shown()), '', 'not assumed before she says');
  assert.match(await get(''), /href="\/s\/akbostons\/dogs\/countries"/, 'in Needs you');
  assert.match(await get('/dogs/countries'), /Confirm all as United States/);
  // Each says whose ancestor it is, once a dog however often it's there.
  await send([linc([...base, anc('sire.dam', 'Hun', 'MEO')]), { ...PIPPA, ancestors: [anc('sire', 'Hun', 'MEO')] }]);
  const abroad = (await homeBornLists(env, site.id)).abroad.flatMap((g) => g.rows);
  assert.deepEqual(abroad.map((a) => [a.id, [...a.of].sort()]), [['Hun', [PIPPA.call_name, WREN.call_name].sort()]]);
  assert.match(await get('/dogs/countries'), new RegExp(`Ancestor of ${abroad[0].of.join(', ')}<`));
  await send([linc(base)]);

  assert.match((await press()).headers.get('location'), /note=origin_confirmed/);
  let s = await shown();
  assert.deepEqual(['sire', 'dam', 'dam.sire', 'dam.dam'].map(s.of), ['Romania', 'United States', null, null]);
  assert.match(flag(s), /Father: Romania\. Mother: United States/);

  // The foreign registry's: its country suggested, hers to change, confirmed on its own.
  assert.match(await get(''), /dogs\/countries/, 'still in Needs you');
  assert.match(await get('/dogs/countries'), /1 dog registered with MEO[\s\S]*name="country" value="Hungary"/);
  assert.match((await post('/dogs/countries', { ids: 'Hun', country: ' ' })).headers.get('location'), /note=origin_which/);
  await post('/dogs/countries', { ids: 'Hun\nImp', country: 'UK' });
  assert.deepEqual(['dam', 'dam.sire', 'dam.dam'].map((await shown()).of), ['United States', 'United Kingdom', null], 'one spelling; only the ones listed');
  assert.doesNotMatch(await get(''), /dogs\/countries/, 'gone from Needs you');
  await post('/dogs/countries', { undo: 'United Kingdom' });
  assert.deepEqual([await ids('abroad'), await ids('confirmed')], [['Hun'], ['Penny']], 'undone by country');

  // A dog a later pedigree brings is asked about; a country KennelOS sends wins.
  await send([linc([base[0], { ...base[1], country_of_origin: 'Canada' }, ...base.slice(2), anc('sire.sire', 'New', 'AKC')])]);
  s = await shown();
  assert.deepEqual([s.of('dam'), s.of('sire.sire'), await ids('ask')], ['Canada', null, ['New']]);

  // Undo, and a list posted without a dog leaves it blank.
  await send([linc(base)]);
  await post('/dogs/countries', { undo: 'United States' });
  assert.deepEqual([(await shown()).of('dam'), await ids('ask')], [null, ['Penny']]);
  await post('/dogs/countries', { ids: 'Hun' });
  assert.deepEqual([await ids('ask'), await ids('abroad')], [['Penny'], ['Hun']]);
  // Her country changed: what she confirmed was the old one.
  await press();
  env.DB.raw.prepare("UPDATE sites SET country = 'Canada' WHERE id = ?").run(site.id);
  assert.equal((await shown()).of('dam'), null);
  // A registry with no country to suggest asks for one, and isn't in Needs you by itself.
  env.DB.raw.prepare("UPDATE sites SET country = 'United States' WHERE id = ?").run(site.id);
  await send([linc([base[0], base[1], anc('sire.sire', 'Maybe', 'CKC')])]);
  assert.match(await get('/dogs/countries'), /registered with CKC[\s\S]*name="country" value=""/);
  assert.doesNotMatch(await get(''), /dogs\/countries/);
});
