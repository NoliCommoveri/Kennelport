// The dog, litter and puppy editors (docs/plans/done/editor-redesign.md, section 8): the page
// and its Save, what each choice clears, KennelOS's fields, each dog's own breed on the
// site and in the portal, her country, and the migration over data already live.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv, call, addSite } from './helpers/env.js';
import { makeDb } from './helpers/d1.js';
import { editorOf, saveEditor } from './helpers/editor.js';

const { importContent } = await import('../src/content/io.js');
const { AK_SAMPLE } = await import('../src/content/akSample.js');
const { inviteToSite } = await import('../src/auth.js');
const { buildSnapshot, forgetSnapshots } = await import('../src/publish.js');
const { MIGRATIONS } = await import('../src/migrations/index.js');
const { applyPending } = await import('../src/migrate.js');
const { litterBreed } = await import('../src/content/breeds.js');
const { renderPage } = await import('../src/render/index.js');

const M = 'manage.kennelport.com';

async function breeder() {
  forgetSnapshots();
  const env = await makeEnv();
  const site = await addSite(env, 'akbostons', { kennel_name: 'AK Boston Terriers', breed: 'Boston Terrier' });
  await importContent(env, site.id, AK_SAMPLE);
  await inviteToSite(env, site.id, 'b@example.com', 'owner', { manageUrl: 'x', siteUrl: 'y' });
  const h = { origin: `https://${M}` };
  await call(env, M, '/signin', { method: 'POST', headers: h, body: new URLSearchParams({ email: 'b@example.com' }) });
  const code = env.DB.raw.prepare("SELECT subject FROM dev_outbox WHERE kind = 'code' ORDER BY id DESC").get().subject.match(/\d{6}/)[0];
  const cookie = (await call(env, M, '/signin/verify', { method: 'POST', headers: h, body: new URLSearchParams({ email: 'b@example.com', code }) })).headers.get('set-cookie').split(';')[0];
  const get = async (p) => (await call(env, M, `/s/akbostons${p}`, { headers: { cookie } })).text();
  const post = (p, body = {}) => call(env, M, `/s/akbostons${p}`, { method: 'POST', headers: { cookie, ...h }, body: typeof body === 'string' ? body : new URLSearchParams(body) });
  const row = (sql, ...a) => env.DB.raw.prepare(sql).get(...a);
  const run = (sql, ...a) => env.DB.raw.prepare(sql).run(...a);
  const id = (table, slug) => row(`SELECT id FROM ${table} WHERE slug = ?`, slug).id;
  return { env, site, get, post, row, run, id, save: (p, c) => saveEditor(get, post, p, c) };
}

test('saving a record as it is changes nothing', async () => {
  const b = await breeder();
  const all = () => JSON.stringify(['dogs', 'litters', 'puppies', 'health_results'].map((t) => b.env.DB.raw.prepare(`SELECT * FROM ${t} ORDER BY id`).all().map(({ updated_at, ...r }) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v === 0 ? null : v])))));
  const before = all();
  for (const d of b.env.DB.raw.prepare('SELECT id FROM dogs').all()) assert.ok((await b.save(`/dogs/${d.id}`)).data);
  for (const l of b.env.DB.raw.prepare('SELECT id FROM litters').all()) assert.ok((await b.save(`/litters/${l.id}`)).data);
  for (const p of b.env.DB.raw.prepare('SELECT id, litter_id FROM puppies').all()) assert.ok((await b.save(`/litters/${p.litter_id}/puppies/${p.id}`)).data);
  assert.equal(all(), before, 'role and all else as it was');
});

test('one Save for the whole dog: its fields, health results and videos', async () => {
  const b = await breeder();
  const at = `/dogs/${b.id('dogs', 'willow')}`;
  const link = 'https://vimeo.com/123456789';
  const first = await b.save(at, (r) => { r.weight = '18 lb'; r.health[0].show = false; r.health.push({ id: 'new1', test: 'Eyes', result: 'Clear', normal: true, show: true, date: '', url: '' }); r.videos.push({ id: 'new2', link }); });
  assert.equal(first.data.rec.weight, '18 lb');
  assert.deepEqual([first.data.rec.health[0].show, first.data.rec.health.at(-1).test, first.data.rec.videos.length], [false, 'Eyes', 1]);
  // Something wrong anywhere: nothing is saved, and it says which field.
  const n = first.data.rec.health.length;
  const bad = await b.save(at, (r) => { r.weight = '99 lb'; r.health.push({ id: 'new3', test: '', result: 'x' }); });
  assert.equal(bad.field, 'health');
  assert.equal(b.row("SELECT weight FROM dogs WHERE slug = 'willow'").weight, '18 lb');
  assert.equal((await b.save(at, { born: '2026-13-45' })).field, 'born');
  // A result added elsewhere meanwhile isn't deleted; one she took off is.
  const { rec, saved } = editorOf(await b.get(at));
  await b.post(`${at}/health/new`, { test: 'Late', result: 'Normal', normal: '1', show: '1' });
  rec.health.pop(); rec.videos = [];
  const res = await (await b.post(at, { _ed: JSON.stringify({ rec, was: saved }) })).json();
  assert.deepEqual([res.data.rec.health.length, res.data.rec.health.some((h) => h.test === 'Late'), res.data.rec.health.some((h) => h.test === 'Eyes'), res.data.rec.videos.length], [n, true, false, 0]);
});

test('whose dog, changed and changed back', async () => {
  const b = await breeder();
  const html = await b.get(`/dogs/${b.id('dogs', 'willow')}`);
  assert.match(html, /Whose dog\?/);
  const { rec } = editorOf(html);
  const out = await b.save(`/dogs/${rec.id}`, { whose: 'other', owner: 'Oakridge', ownerUrl: 'https://oak.example/' });
  assert.equal(out.data.rec.whose, 'other');
  const back = await b.save(`/dogs/${rec.id}`, { whose: 'mine', owner: '', ownerUrl: '' });
  assert.deepEqual([back.data.rec.whose, back.data.rec.owner], ['mine', '']);
});

test('KennelOS\'s fields keep what it sent, whatever the page posts', async () => {
  const b = await breeder();
  const id = b.id('dogs', 'willow');
  b.run("UPDATE dogs SET source = 'kennelos', kennelos_origin = 17, breed = 'Boston Terrier' WHERE id = ?", id);
  const { ctx } = editorOf(await b.get(`/dogs/${id}`));
  assert.ok(['call', 'breed', 'from', 'stage', 'whose'].every((f) => ctx.lock.includes(f)), ctx.lock.join());
  assert.ok(!['photo', 'bio', 'weight', 'show', 'tags'].some((f) => ctx.lock.includes(f)));
  await b.save(`/dogs/${id}`, { call: 'X', breed: 'Pug', from: 'import', stage: 'retired', bio: 'Hers' });
  const d = b.row('SELECT * FROM dogs WHERE id = ?', id);
  assert.deepEqual([d.call_name, d.breed, d.imported ?? 0, d.status, d.bio], ['Willow', 'Boston Terrier', 0, 'active', 'Hers']);
});

test('a litter\'s breed is its parents\', until she types another', async () => {
  const b = await breeder();
  const at = `/litters/${b.id('litters', 'gem-2026')}`;
  const own = () => b.row("SELECT breed FROM litters WHERE slug = 'gem-2026'").breed;
  b.run("UPDATE dogs SET breed = 'Boston Terrier'");
  await b.save(at, { breed: 'boston terrier' });
  assert.equal(own(), null, 'the same as its parents: not her own');
  await b.save(at, { breed: 'Boston mix' });
  assert.equal(own(), 'Boston mix');
  await b.save(at, { breed: '' });
  assert.equal(own(), null);
  for (const [o, dam, sire, want] of [['', 'A', 'A', 'A'], ['', 'A', 'B', 'A × B'], ['', 'A', '', ''], ['C', 'A', 'B', 'C']]) assert.equal(litterBreed(o, dam, sire), want);
});

test('a new litter with its puppies; a parent made a dog record', async () => {
  const b = await breeder();
  const { dog } = await (await b.post('/dogs/make', JSON.stringify({ name: 'Moose', sex: 'male', owner: 'Oakridge', breed: 'French Bulldog' }))).json();
  assert.deepEqual([dog.call, dog.whose, dog.owner, dog.breed], ['Moose', 'other', 'Oakridge', 'French Bulldog']);
  assert.ok((await (await b.post('/dogs/make', JSON.stringify({ name: '', sex: 'male' }))).json()).error);
  const out = await b.save('/litters/new', (r) => { r.name = 'Moon'; r.stage = 'current'; r.sire = dog.id; r.dam = b.id('dogs', 'ziva'); r.puppies.push({ id: 'new1', isNew: true, name: 'Star', sex: 'female' }); });
  assert.equal(out.data.rec.puppies[0].name, 'Star');
  assert.equal(b.row("SELECT status FROM puppies WHERE name = 'Star'").status, 'coming_soon');
  // Another site's dog is never a parent here.
  const other = await addSite(b.env, 'other');
  await importContent(b.env, other.id, { dogs: [{ slug: 'rex', call_name: 'Rex', sex: 'male' }] });
  assert.ok((await b.save(`/litters/${out.data.rec.id}`, { sire: b.id('dogs', 'rex') })).error);
});

test('the page carries no script of a breeder\'s words', async () => {
  const b = await breeder();
  const id = b.id('dogs', 'willow');
  await b.save(`/dogs/${id}`, { bio: '</script><script>alert(1)</script><!--' });
  const html = await b.get(`/dogs/${id}`);
  assert.ok(!html.includes('<script>alert'));
  assert.equal(editorOf(html).rec.bio, '</script><script>alert(1)</script><!--');
});

test('each dog\'s own breed on the site; a dog living in another country reads Foreign; an old published site reads as it did', async () => {
  const b = await breeder();
  b.run("UPDATE dogs SET breed = 'French Bulldog' WHERE slug = 'ziva'");
  b.run("UPDATE dogs SET country_of_origin = 'Romania' WHERE slug = 'boone'");
  b.run("UPDATE dogs SET country_of_origin = 'united states' WHERE slug = 'willow'");
  const snap = await buildSnapshot(b.env, b.site.id);
  const page = (s, slug) => renderPage(s, { path: `/dogs/${slug}`, origin: 'https://x', today: '2026-12-30', preview: true }).html;
  assert.match(page(snap, 'ziva'), /French Bulldog/);
  assert.doesNotMatch(page(snap, 'willow'), /French Bulldog/);
  assert.match(page(snap, 'boone'), /Foreign • Romania/);
  assert.doesNotMatch(page(snap, 'willow'), /Foreign/);
  const { own_breeds, country, ...site } = snap.site;
  const old = { ...snap, site: { ...site, breed: 'Boston Terrier' } };
  assert.match(page(old, 'ziva'), /Boston Terrier/);
  assert.doesNotMatch(page(old, 'ziva'), /French Bulldog/);
  assert.doesNotMatch(page(old, 'boone'), /Foreign/);
});

test('her country in Kennel details, starting as United States', async () => {
  const b = await breeder();
  assert.match(await b.get('/details'), /name="country" value="United States"[^>]*list="f-country-list"/);
  await b.post('/publish');
  await b.post('/details', { kennel_name: 'AK Boston Terriers', breed: 'Boston Terrier', country: 'Canada', dark_mode: 'auto' });
  assert.equal(b.row('SELECT country FROM sites WHERE id = ?', b.site.id).country, 'Canada');
  assert.doesNotMatch(await b.get('/publish'), /undefined|publish\.diff/);
});

test('the migration: dogs, litters and family puppies already live keep the breed they show', async () => {
  const db = makeDb();
  await applyPending(db, MIGRATIONS.filter((m) => m.id < '0051'));
  const raw = db.raw;
  // A row with whatever its table needs, and what matters here.
  const put = (table, v) => {
    const cols = raw.prepare(`PRAGMA table_info(${table})`).all().filter((c) => c.notnull && c.dflt_value === null && !(c.name in v));
    const r = { ...Object.fromEntries(cols.map((c) => [c.name, c.type === 'INTEGER' ? 0 : c.name === 'sex' ? 'female' : c.name === 'stage' ? 'planned' : `${table}-${v.id ?? v.placement_id}`])), ...v };
    raw.prepare(`INSERT INTO ${table} (${Object.keys(r).join(', ')}) VALUES (${Object.keys(r).map(() => '?').join(', ')})`).run(...Object.values(r));
  };
  raw.exec('PRAGMA foreign_keys = OFF');
  put('sites', { id: 's1', breed: ' Boston Terrier ', status: 'live' });
  put('sites', { id: 's2', breed: null, status: 'draft' });
  put('site_builds', { site_id: 's2', build: JSON.stringify({ rules: { dogs: { home_country: ' Canada ' } } }) });
  put('dogs', { id: 'none', site_id: 's1' });
  put('dogs', { id: 'own', site_id: 's1', breed: 'French Bulldog' });
  put('dogs', { id: 'kos', site_id: 's1', breed: 'Pug', source: 'kennelos', ancestors: '[]', kennelos_origin: 1 });
  put('dogs', { id: 'bare', site_id: 's2' });
  put('litters', { id: 'both', site_id: 's1', dam_id: 'none', sire_id: 'own' });
  put('litters', { id: 'typed', site_id: 's1', dam_id: 'none', sire_name: 'Moose' });
  put('portal_pups', { placement_id: 'p1', site_id: 's1' });
  await applyPending(db);
  const get = (t, id, c, k = 'id') => raw.prepare(`SELECT ${c} AS v FROM ${t} WHERE ${k} = ?`).get(id).v;
  assert.deepEqual(['none', 'own', 'kos', 'bare'].map((d) => get('dogs', d, 'breed')), ['Boston Terrier', 'French Bulldog', 'Pug', null]);
  assert.deepEqual([get('dogs', 'kos', 'kennelos_origin'), get('dogs', 'none', 'kennelos_origin') & 16], [17, 0]);
  assert.deepEqual(['both', 'typed'].map((l) => get('litters', l, 'breed')), [null, 'Boston Terrier']);
  assert.equal(get('portal_pups', 'p1', 'breed', 'placement_id'), 'Boston Terrier');
  assert.deepEqual(['s1', 's2'].map((s) => get('sites', s, 'country')), ['United States', 'Canada']);
});

test("a health result's type: shown on each, hers to change, KennelOS's not", async () => {
  const b = await breeder();
  const dog = b.id('dogs', 'willow'), at = `/dogs/${dog}`;
  const html = await b.get(at);
  const { rec, saved } = editorOf(html);
  assert.equal(rec.health[0].type, '', 'none set');
  assert.match(html, /"type_ofa_pennhip":"OFA \/ PennHIP"/);
  const id = rec.health[0].id;
  const type = (x = id) => b.row('SELECT test_type FROM health_results WHERE id = ?', x).test_type;
  await b.save(at, (r) => { r.health[0].type = 'ofa_pennhip'; });
  assert.equal(type(), 'ofa_pennhip');
  // A page open from before the type was on it: what's stored stays.
  delete rec.health[0].type; rec.health[0].result = 'Good';
  assert.ok((await (await b.post(at, { _ed: JSON.stringify({ rec, was: saved }) })).json()).data);
  assert.equal(type(), 'ofa_pennhip');
  await b.save(at, (r) => { r.health[0].type = ''; });
  assert.equal(type(), null, 'back to none');
  // From KennelOS: shown, and a changed one isn't taken. One KennelOS adds later still saves.
  for (const t of ['genetic_test', 'something_new']) {
    b.env.DB.raw.prepare("UPDATE health_results SET source = 'kennelos', test_type = ? WHERE id = ?").run(t, id);
    const out = await b.save(at, (r) => { assert.equal(r.health[0].type, t); r.health[0].type = 'ofa_pennhip'; });
    assert.ok(out.data, out.error);
    assert.equal(type(), t);
  }
});
