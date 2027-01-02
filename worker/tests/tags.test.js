// Tags (docs/plans/kennelos-contract.md Part D, content/tags.js): the owner's tags by
// rule and the ones the breeder may choose, made on the owner's Tags screen; hers
// ticked on a dog's form; a tag as a field (conditions) and a card item (pills).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv, call, addSite } from './helpers/env.js';

const { importContent } = await import('../src/content/io.js');
const { AK_SAMPLE } = await import('../src/content/akSample.js');
const { inviteToSite } = await import('../src/auth.js');
const { buildSnapshot, forgetSnapshots } = await import('../src/publish.js');
const { loadBuild } = await import('../src/content/rules.js');
const { blockRows } = await import('../src/render/parts.js');
const { cleanBlock } = await import('../src/content/blocks.js');
const { renderPage } = await import('../src/render/index.js');
const { cleanTags } = await import('../src/content/tags.js');

const M = 'manage.kennelport.com';
const TODAY = '2026-11-20';
const origin = { origin: `https://${M}` };

async function setUp() {
  forgetSnapshots();
  const env = await makeEnv();
  const site = await addSite(env, 'akbostons', { kennel_name: 'AK Boston Terriers' });
  const doc = structuredClone(AK_SAMPLE);
  Object.assign(doc.dogs.find((d) => d.slug === 'willow'), { titles: 'CH GCH' });
  Object.assign(doc.dogs.find((d) => d.slug === 'boone'), { titles: 'CH' });
  await importContent(env, site.id, doc);
  await inviteToSite(env, site.id, 'b@example.com', 'owner', { manageUrl: 'x', siteUrl: 'y' });
  await call(env, M, '/signin', { method: 'POST', headers: origin, body: new URLSearchParams({ email: 'b@example.com' }) });
  const code = env.DB.raw.prepare("SELECT subject FROM dev_outbox WHERE kind = 'code' ORDER BY id DESC").get().subject.match(/\d{6}/)[0];
  const her = (await call(env, M, '/signin/verify', { method: 'POST', headers: origin, body: new URLSearchParams({ email: 'b@example.com', code }) })).headers.get('set-cookie').split(';')[0];
  const admin = (await call(env, M, '/ops/login', { method: 'POST', body: new URLSearchParams({ token: 'ops-token' }) })).headers.getSetCookie().map((c) => c.split(';')[0]).find((c) => c.startsWith('kp_admin='));
  const owner = (path, body) => call(env, M, `/admin/akbostons${path}`, { method: body ? 'POST' : 'GET', headers: { cookie: admin, ...origin }, body });
  const breeder = (path, body) => call(env, M, `/s/akbostons${path}`, { method: body ? 'POST' : 'GET', headers: { cookie: her, ...origin }, body });
  const tags = async () => cleanTags((await loadBuild(env, site.id)).tags);
  return { env, site, owner, breeder, tags };
}

// The Tags screen's form as it stands, with changes.
async function formOf(owner, changes = {}) {
  const html = await (await owner('/tags')).text();
  const f = new URLSearchParams();
  for (const m of html.matchAll(/<input type="text" name="([^"]+)" value="([^"]*)"/g)) f.set(m[1], m[2].replace(/&#39;/g, "'").replace(/&amp;/g, '&'));
  for (const m of html.matchAll(/<select name="([^"]+)">([\s\S]*?)<\/select>/g)) f.set(m[1], (m[2].match(/value="([^"]*)" selected/) ?? m[2].match(/value="([^"]*)"/))[1]);
  for (const [k, v] of Object.entries(changes)) {
    f.delete(k);
    for (const x of [v].flat()) if (x != null) f.append(k, x);
  }
  return f;
}

test('the owner makes tags by rule and tags she may choose; a tag holds by its conditions and shows as pills on a card', async () => {
  const { env, site, owner, breeder, tags } = await setUp();
  assert.equal((await owner('/tags')).status, 200);

  // A tag by rule: "Champion" on dogs whose titles include CH.
  await owner('/tags', await formOf(owner, { act: 'rule+', addkind: 'dog' }));
  const [rule] = (await tags()).rules;
  await owner('/tags', await formOf(owner, { act: `cond+:${rule.id}`, [`b.${rule.id}.addcond`]: 'title', [`t.${rule.id}.words`]: 'Champion', [`t.${rule.id}.pill`]: 'avail' }));
  await owner('/tags', await formOf(owner, { [`b.${rule.id}.where.0.op`]: 'includes', [`b.${rule.id}.where.0.value`]: 'ch' }));
  let T = await tags();
  assert.deepEqual(T.rules.map(({ kind, words, pill, where }) => ({ kind, words, pill, where })), [{ kind: 'dog', words: 'Champion', pill: 'ok', where: [{ field: 'title', op: 'includes', value: 'ch' }] }]);
  // A rule's conditions can't be on tags (round in circles): the field isn't offered.
  assert.doesNotMatch(await (await owner('/tags')).text(), new RegExp(`name="b\\.${rule.id}\\.where\\.0\\.field"[^>]*>[\\s\\S]*?value="tags"`));

  // A tag she may choose.
  await owner('/tags', await formOf(owner, { act: 'own+' }));
  const [mine] = (await tags()).own;
  await owner('/tags', await formOf(owner, { [`own.${mine.id}.words`]: 'Therapy dog' }));
  T = await tags();
  assert.equal(T.own[0].words, 'Therapy dog');

  // She ticks it on Peaches in her Site Manager; her form offers only the owner's.
  const peaches = env.DB.raw.prepare("SELECT * FROM dogs WHERE slug = 'peaches'").get();
  const dogForm = await (await breeder(`/dogs/${peaches.id}`)).text();
  assert.match(dogForm, /Therapy dog/);
  const body = new URLSearchParams({ call_name: peaches.call_name, sex: peaches.sex, slug: peaches.slug, show_on_site: '1', life_stage: 'retired' });
  body.append('tags', mine.id);
  assert.equal((await breeder(`/dogs/${peaches.id}`, body)).status, 303);
  assert.deepEqual(JSON.parse(env.DB.raw.prepare("SELECT tags FROM dogs WHERE slug = 'peaches'").get().tags), [mine.id]);
  const bad = new URLSearchParams(body);
  bad.set('tags', 'not a tag');
  assert.equal((await breeder(`/dogs/${peaches.id}`, bad)).status, 200, 'refused, the form again');

  // As a field: a block's conditions.
  const snap = await buildSnapshot(env, site.id);
  const names = (where) => blockRows(snap, cleanBlock({ id: 'd', type: 'dogs', f: {}, where }), TODAY).map((d) => d.call_name.replace(/\*$/, ''));
  assert.deepEqual(names([{ field: 'tags', op: 'includes', value: 'champion' }]).sort(), ['Boone', 'Willow']);
  assert.deepEqual(names([{ field: 'tags', op: 'includes', value: 'therapy dog' }]), ['Peaches']);

  // As a card item: pills, only where the owner adds Tags to a card.
  const draw = (home) => renderPage({ ...snap, layout: { ...snap.layout, home } }, { path: '/', origin: 'https://x', today: TODAY, preview: true }).html;
  const block = cleanBlock({ id: 'dogs', type: 'dogs', f: {}, where: [], show: { front: ['photo', 'call', 'tags'], back: ['tests'], light: ['call'], beside: ['call'] } });
  assert.match(draw([block]), /<span class="line1 tags"><span class="status c-ok">Champion<\/span><\/span>/);
  assert.doesNotMatch(draw([cleanBlock({ id: 'dogs', type: 'dogs', f: {}, where: [] })]), /class="line1 tags"/, "today's cards: no tags");

  // Removed by the owner: her tick is kept but nothing shows.
  await owner('/tags', await formOf(owner, { act: `del:${mine.id}` }));
  assert.equal((await tags()).own.length, 0);
  assert.doesNotMatch(await (await breeder(`/dogs/${peaches.id}`)).text(), /Therapy dog/);
  const after = await buildSnapshot(env, site.id);
  assert.deepEqual(blockRows(after, cleanBlock({ id: 'd', type: 'dogs', f: {}, where: [{ field: 'tags', op: 'has_any' }] }), TODAY).map((d) => d.call_name.replace(/\*$/, '')).sort(), ['Boone', 'Willow']);
});

test('tags by rule on pups; a tag with no words never shows', async () => {
  const { env, site, owner, tags } = await setUp();
  await owner('/tags', await formOf(owner, { act: 'rule+', addkind: 'puppy' }));
  const [t] = (await tags()).rules;
  const snap0 = await buildSnapshot(env, site.id);
  const pups = (s, where) => blockRows(s, cleanBlock({ id: 'p', type: 'pups', where }), TODAY).length;
  assert.equal(pups(snap0, [{ field: 'tags', op: 'has_any' }]), 0, 'no words: no tag');
  assert.match(await (await owner('/tags')).text(), /No words yet, so it shows nowhere/, 'the screen says so');
  await owner('/tags', await formOf(owner, { [`t.${t.id}.words`]: 'Show prospect' }));
  const snap = await buildSnapshot(env, site.id);
  assert.equal(pups(snap, [{ field: 'tags', op: 'includes', value: 'show prospect' }]), pups(snap, []), 'no conditions: on every pup');
});

test("a dog's tag as the ribbon across its card's photo; tags and Origin on its page; Origin among a card's Details", async () => {
  const { env, site, owner, tags } = await setUp();
  env.DB.raw.prepare("UPDATE dogs SET imported = 1, import_country = 'Romania' WHERE slug = 'boone'").run();
  await owner('/tags', await formOf(owner, { act: 'rule+', addkind: 'dog' }));
  const [rule] = (await tags()).rules;
  await owner('/tags', await formOf(owner, { act: `cond+:${rule.id}`, [`b.${rule.id}.addcond`]: 'import', [`t.${rule.id}.words`]: 'Import' }));
  await owner('/tags', await formOf(owner, { [`b.${rule.id}.where.0.op`]: 'yes' }));
  assert.equal((await tags()).rules[0].ribbon, undefined, 'off by default');
  assert.match(await (await owner('/tags')).text(), new RegExp(`name="t\\.${rule.id}\\.ribbon"`));

  const block = cleanBlock({ id: 'dogs', type: 'dogs', f: {}, where: [], show: { front: ['photo', 'call'], back: ['tests', 'profile', 'origin'] } });
  const draw = (snap, path = '/') => renderPage({ ...snap, layout: { ...snap.layout, home: [block] } }, { path, origin: 'https://x', today: TODAY, preview: true }).html;
  let snap = await buildSnapshot(env, site.id);
  assert.doesNotMatch(draw(snap), /class="ribbon"/);
  // Origin on the same face as the Details: their last row, not one of its own.
  assert.match(draw(snap), /<li><span>Origin<\/span><span>Import • Romania<\/span><\/li><\/ul>/);
  assert.doesNotMatch(draw(snap), /<ul class="tests"><li><span>Origin/);

  // Ticked: on Boone's card, the ribbon, even without the Tags item; a checkbox left out is off again.
  await owner('/tags', await formOf(owner, { [`t.${rule.id}.ribbon`]: 'on' }));
  assert.equal((await tags()).rules[0].ribbon, true);
  snap = await buildSnapshot(env, site.id);
  assert.equal(draw(snap).match(/<span class="ribbon">Import<\/span>/g).length, 1);
  await owner('/tags', await formOf(owner, { [`t.${rule.id}.ribbon`]: 'on', act: 'own+' }));
  assert.equal((await tags()).rules[0].ribbon, true, 'kept through another button');
  await owner('/tags', await formOf(owner));
  assert.equal((await tags()).rules[0].ribbon, undefined);

  // His page: Import with no one asking (the owner, 2026-12-30); his tags once the owner
  // places them. A page published before that says neither until the owner ticks Origin.
  const page = (s) => renderPage(s, { path: '/dogs/boone', origin: 'https://x', today: TODAY, preview: true }).html;
  assert.doesNotMatch(page(snap), /line1 tags/);
  assert.match(page(snap), /<dt>Origin<\/dt><dd>Import • Romania<\/dd>/);
  assert.doesNotMatch(page({ ...snap, site: { ...snap.site, own_breeds: undefined } }), /<dt>Origin/);
  const { cleanProfile, PROFILE_DEFAULT } = await import('../src/content/blocks.js');
  const D = PROFILE_DEFAULT.dog;
  const profiles = { dog: cleanProfile('dog', { parts: { ...D.parts, side: [...D.parts.side, 'tags'] }, facts: [...D.facts, 'origin'] }) };
  const html = page({ ...snap, layout: { ...snap.layout, profiles } });
  assert.match(html, /<span class="line1 tags"><span class="status c-held">Import<\/span><\/span>/);
  assert.match(html, /<dt>Origin<\/dt><dd>Import • Romania<\/dd>/);
});

test("the Dogs page's built-in sections show a dog's tags, on the flip card and the light one; one on its photo's ribbon shows as a pill too", async () => {
  const { env, site } = await setUp();
  const snap = await buildSnapshot(env, site.id);
  const base = snap.dogs.find((d) => d.slug === 'boone');
  const dog = (slug, more) => ({ ...base, id: slug, slug, call_name: slug, status: 'active', upcoming: 0, for_sale: 0, lives_away: 0, outside: 0, imported: 1, ...more });
  const html = (ribbon, tagged = true) => renderPage({
    ...snap, layout: { ...snap.layout, dogs: undefined },
    dogs: [dog('young', { upcoming: 1 }), dog('sale', { for_sale: 1 }), dog('away', { lives_away: 1, co_owned: 1 }), dog('home', {})],
    tags: cleanTags({ rules: tagged ? [{ kind: 'dog', words: 'Import', pill: 'brass', ribbon, where: [{ field: 'import', op: 'yes' }] }] : [] }),
  }, { path: '/dogs', origin: 'https://x', today: TODAY, preview: true }).html;
  const section = (h, id) => h.match(new RegExp(`<section[^>]* id="${id}"[\\s\\S]*?</section>`))[0];
  const PILL = /<span class="line1 tags"><span class="status c-brass">Import<\/span><\/span>/g;
  const count = (h, id) => (section(h, id).match(PILL) ?? []).length;

  const plain = html(false);
  for (const id of ['up-and-coming', 'looking-for-a-home', 'co-owned']) assert.equal(count(plain, id), 1, id);
  // Girls and boys is a Dog cards block: its own ticks decide, and Tags isn't one to start.
  assert.equal(plain.match(PILL).length, 3);
  assert.doesNotMatch(html(false, false), /line1 tags/);

  const ribboned = html(true);
  assert.match(section(ribboned, 'up-and-coming'), /<span class="ribbon">Import<\/span>/);
  assert.equal(count(ribboned, 'up-and-coming'), 1, 'both');
  assert.equal(count(ribboned, 'co-owned'), 1, 'the light card has no ribbon');
});

test("a dog card's flag: where its parents were born, one at most; her switch turns it off", async () => {
  const { env, site } = await setUp();
  const { dogCard } = await import('../src/render/parts.js');
  const { FLAGS, flagOf } = await import('../src/render/flags.js');
  const { COUNTRIES } = await import('../public/_kp/m/editor.js');
  const { existsSync } = await import('node:fs');
  for (const c of COUNTRIES) assert.ok(flagOf(c), `${c}, which the editor offers, has a flag`);
  for (const code of Object.keys(FLAGS)) assert.ok(existsSync(new URL(`../public/_kp/t/ak/flags/${code}.webp`, import.meta.url)), code);
  assert.deepEqual([flagOf(' the  netherlands'), flagOf('USA'), flagOf('Atlantis'), flagOf(null)], ['nl', 'us', null, null]);

  const snap = await buildSnapshot(env, site.id);
  const dog = { ...snap.dogs[0], id: 'd', sire_id: null, dam_id: null, sire_name: null, dam_name: null, imported: 0, import_country: null, country_of_origin: null, outside: 0 };
  const par = (path, country, imported = false) => ({ path, call_name: path, imported, [imported ? 'import_country' : 'country_of_origin']: country });
  const both = (a, c) => [par('sire', a), par('dam', c)];
  const card = (d, site_ = {}, dogs = []) => dogCard({ ...snap, site: { ...snap.site, country: 'United States', own_breeds: true, ...site_ }, dogs }, { ...dog, ...d });
  // ['whole', code], or ['split', the father's, the mother's].
  const flags = (...a) => [...card(...a).matchAll(/<span class="flag( split)?">(.*?)<\/span>/g)].map((m) => [m[1] ? 'split' : 'whole', ...[...m[2].matchAll(/flags\/([a-z-]+)\.webp/g)].map((x) => x[1]).reverse()]);

  // Imported, or still there: the same flag. Two countries share it, the father's half first.
  assert.deepEqual(flags({ ancestors: [par('sire', 'Romania', true), par('dam', 'United States')] }), [['split', 'ro', 'us']]);
  assert.deepEqual(flags({ ancestors: both('Romania', 'USA') }), [['split', 'ro', 'us']]);
  assert.match(card({ ancestors: both('Romania', 'USA') }), /role="img" aria-label="Father: Romania\. Mother: United States"/);
  assert.deepEqual(flags({ ancestors: both('Serbia', 'Hungary') }), [['split', 'rs', 'hu']]);
  assert.deepEqual(flags({ ancestors: both('Serbia', ' serbia') }), [['whole', 'rs']]);
  // Both born here: none, whatever is further back, and for an import too.
  const far = { ...par('sire.sire', 'Serbia', true) };
  assert.deepEqual(flags({ ancestors: [...both('United States', 'USA'), far] }), []);
  assert.deepEqual(flags({ imported: 1, import_country: 'Serbia', ancestors: both('United States', 'United States') }), []);
  // An import's own country only where its parents' aren't known.
  assert.deepEqual(flags({ imported: 1, import_country: 'Serbia', ancestors: both('United States', 'Serbia') }), [['split', 'us', 'rs']]);
  assert.deepEqual(flags({ imported: 1, import_country: 'Romania' }), [['whole', 'ro']]);
  assert.match(card({ imported: 1, import_country: 'Romania' }), /role="img" aria-label="Import • Romania"/);
  assert.deepEqual(flags({ imported: 1 }), []);
  // A parent not known, or with no country: none. One of her own dogs with none was born here.
  assert.deepEqual(flags({ ancestors: [par('sire', 'Serbia')] }), []);
  assert.deepEqual(flags({ ancestors: both('Serbia', null) }), []);
  const dam = (outside) => [{ ...dog, id: 'm', call_name: 'Mabel', outside }];
  assert.deepEqual(flags({ dam_id: 'm', ancestors: [par('sire', 'Serbia')] }, {}, dam(false)), [['split', 'rs', 'us']]);
  assert.deepEqual(flags({ dam_id: 'm', ancestors: [par('sire', 'Serbia')] }, {}, dam(true)), []);
  assert.deepEqual(flags({ country_of_origin: 'Romania' }), []);
  assert.deepEqual(flags({ ancestors: both('United States', 'United States') }, { country: null }), []);
  assert.deepEqual(flags({ ancestors: both('Canada', 'Canada') }, { country: 'Canada' }), []);
  // Her switch; a site published before it has them on.
  assert.deepEqual(flags({ ancestors: both('Serbia', 'Hungary') }, { show_flags: false }), []);
  assert.deepEqual(flags({ ancestors: both('Serbia', 'Hungary') }, { show_flags: undefined }), [['split', 'rs', 'hu']]);
  assert.equal(snap.site.show_flags, true, 'on for every site at first');
  assert.doesNotMatch(card({}), /class="flag/);
});

test('the Import tag sits over the flag, level with the call name; other tags, and a dog with no flag, as before', async () => {
  const { env, site } = await setUp();
  const { dogCard } = await import('../src/render/parts.js');
  const snap = await buildSnapshot(env, site.id);
  const dog = { ...snap.dogs[0], imported: 1, import_country: 'Romania' };
  const rule = (words, field, more) => ({ kind: 'dog', words, pill: 'brass', where: [{ field, op: 'yes' }], ...more });
  const rules = [rule('From afar', 'import'), rule('Second', 'import'), { kind: 'dog', words: 'Lovely', pill: 'brass', where: [] }];
  const card = (d, front = ['photo', 'call', 'reg', 'tags'], r = rules) => dogCard({ ...snap, tags: cleanTags({ rules: r }) }, { ...dog, ...d }, { show: { front, back: ['call'] } });
  const top = (h) => h.match(/<div class="captop">(.*?)<\/div>/)?.[1] ?? null;

  assert.match(top(card()), /^<span class="call">[^<]+<\/span><span class="line1 tags"><span class="status c-brass">From afar<\/span><\/span>$/);
  assert.equal(card().match(/From afar/g).length, 1);
  assert.match(card({ registered_name: 'A Long Name' }), /<\/div><span class="reg">A Long Name<\/span><div class="capin"><\/div><span class="flags"/, 'the registered name has its own line, the flag under it');
  assert.match(card(), /<\/span><\/span><span class="line1 tags">.*Second.*Lovely.*<\/div>/);
  assert.doesNotMatch(top(card({}, ['photo', 'reg', 'tags'])), /call/);
  // Tags that head the caption: all on the one line, the rest first, and none of them again below.
  const first = card({}, ['photo', 'tags', 'call', 'reg']);
  assert.match(top(first), /^<span class="status[^>]+>Second<\/span><span class="status[^>]+>Lovely<\/span><span class="line1 tags"><span class="status c-brass">From afar<\/span><\/span>$/);
  assert.match(first, /<div class="capin"><span class="call">/);
  for (const w of ['From afar', 'Second', 'Lovely']) assert.equal(first.split(`>${w}<`).length, 2, w);
  const only = card({}, ['photo', 'tags'], [rules[0]]);
  assert.match(only, /<div class="captop"><span class="line1 tags">.*?<\/div><div class="capin"><\/div><span class="flags"/);
  assert.equal(only.match(/From afar/g).length, 1);
  assert.equal(top(card({ import_country: null })), null, 'no flag');
  assert.match(card({ import_country: null }), /From afar<\/span><span class="status c-brass">Second/);
  assert.doesNotMatch(card({}, ['photo', 'call']), /From afar|captop/, 'tags not shown on this front');
});

test('the Tags screen offers five conditions; the rest are descoped, all of them still there to bring back', async () => {
  const { FIELDS } = await import('../src/content/fields.js');
  const { TAG_CONDITIONS } = await import('../src/content/tags.js');
  const { DESCOPED_TAG_CONDITIONS } = await import('../src/content/descoped/tagConditions.js');
  assert.deepEqual(TAG_CONDITIONS.dog.map((c) => FIELDS.dog[c.field].label), ['Imported', 'Descended from an import', 'Championship', 'Descended from a champion', 'Ancestry']);
  // Every field is offered, descoped, or never a tag's (Tags itself; Role, no longer asked for).
  for (const kind of ['dog', 'puppy']) {
    const all = [...TAG_CONDITIONS[kind], ...DESCOPED_TAG_CONDITIONS[kind]].map((c) => c.field);
    assert.deepEqual([...all].sort(), Object.keys(FIELDS[kind]).filter((k) => !['tags', 'role'].includes(k)).sort());
  }

  const { env, site, owner, tags } = await setUp();
  const { saveBuild } = await import('../src/content/rules.js');
  env.DB.raw.prepare("UPDATE dogs SET sire_id = (SELECT id FROM dogs WHERE slug = 'boone') WHERE slug = 'ziva'").run();
  // Made before: a condition that is no longer offered, and a tag on pups.
  await saveBuild(env, site.id, { ...await loadBuild(env, site.id), tags: { rules: [
    { id: 'told12345', kind: 'dog', words: 'Grand', pill: 'ok', where: [{ field: 'title', op: 'includes', value: 'gch' }] },
    { id: 'tpup12345', kind: 'puppy', words: 'Girl', pill: 'ok', where: [{ field: 'sex', op: 'is', value: 'female' }] }], own: [] } });
  await owner('/tags', await formOf(owner, { act: 'rule+' }));
  const fresh = (await tags()).rules[2];
  assert.equal(fresh.kind, 'dog');
  await owner('/tags', await formOf(owner, { act: `cond+:${fresh.id}`, [`b.${fresh.id}.addcond`]: 'descends_from', [`t.${fresh.id}.words`]: 'Boone line' }));
  await owner('/tags', await formOf(owner, { [`b.${fresh.id}.where.0.value`]: "ak's southern gentleman*" }));
  const T = await tags();
  assert.deepEqual(T.rules.map((t) => t.where), [[{ field: 'title', op: 'includes', value: 'gch' }], [{ field: 'sex', op: 'is', value: 'female' }], [{ field: 'descends_from', op: 'includes', value: "ak's southern gentleman*" }]], 'the old ones saved as they were');
  const html = await (await owner('/tags')).text();
  const opts = (name) => [...html.match(new RegExp(`<select name="${name.replace(/\./g, '\\.')}">([\\s\\S]*?)</select>`))[1].matchAll(/value="([^"]*)"/g)].map((m) => m[1]);
  const five = TAG_CONDITIONS.dog.map((c) => c.field);
  assert.deepEqual(opts(`b.${fresh.id}.addcond`).filter(Boolean), five);
  assert.deepEqual(opts('b.told12345.where.0.field'), ['title', ...five]);
  assert.deepEqual(opts(`b.${fresh.id}.where.0.op`), ['includes']);
  assert.doesNotMatch(html, /name="addkind"|name="b\.tpup12345\.addcond"/);

  const snap = await buildSnapshot(env, site.id);
  const names = (where) => blockRows(snap, cleanBlock({ id: 'd', type: 'dogs', f: {}, where }), TODAY).map((d) => d.slug).sort();
  assert.deepEqual(names([{ field: 'tags', op: 'includes', value: 'boone line' }]), ['ziva']);
  assert.deepEqual(names([{ field: 'tags', op: 'includes', value: 'grand' }]), ['willow']);
  assert.deepEqual(names([{ field: 'champion', op: 'yes' }]), ['boone', 'willow']);
});
