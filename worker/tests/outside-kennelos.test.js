// Outside dogs from KennelOS (bundle.js, the outside_dogs section): another kennel's
// sire or dam comes with the litters and pairings she shows, never among her own dogs,
// and may be matched to the one she added by hand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv, call, addSite } from './helpers/env.js';

const { inviteToSite } = await import('../src/auth.js');
const { buildSnapshot, forgetSnapshots } = await import('../src/publish.js');
const { renderPage } = await import('../src/render/index.js');
const { confirmMatch, declineMatch, matchChanges } = await import('../src/kennelos/match.js');

const M = 'manage.kennelport.com';
const API = 'api.kennelport.com';
const origin = { origin: `https://${M}` };

async function linkedSite() {
  forgetSnapshots();
  const env = await makeEnv();
  const site = await addSite(env, 'akbostons', { kennel_name: 'AK Boston Terriers' });
  await inviteToSite(env, site.id, 'b@example.com', 'owner', { manageUrl: 'x', siteUrl: 'y' });
  await call(env, M, '/signin', { method: 'POST', headers: origin, body: new URLSearchParams({ email: 'b@example.com' }) });
  const code = env.DB.raw.prepare("SELECT subject FROM dev_outbox WHERE kind = 'code' ORDER BY id DESC").get().subject.match(/\d{6}/)[0];
  const cookie = (await call(env, M, '/signin/verify', { method: 'POST', headers: origin, body: new URLSearchParams({ email: 'b@example.com', code }) })).headers.get('set-cookie').split(';')[0];
  const get = async (p) => (await call(env, M, `/s/akbostons${p}`, { headers: { cookie } })).text();
  const html = await (await call(env, M, '/s/akbostons/kennelos/code', { method: 'POST', headers: { cookie, ...origin }, body: new URLSearchParams() })).text();
  const { token } = await (await call(env, API, '/v1/link', { method: 'POST', body: JSON.stringify({ code: html.match(/class="code">([A-Z0-9-]+)</)[1], kennel_id: 'k-1' }), headers: { 'content-type': 'application/json' } })).json();
  let n = 0;
  const send = async (dogs, litters = [LITTER]) => {
    const r = await call(env, API, '/v1/bundle', { method: 'POST', body: JSON.stringify({ format: 1, bundle_id: `outside-${++n}-xxxxxx`, kennel_id: 'k-1', dogs, litters, pairings: [], heats: [] }), headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` } });
    assert.equal(r.status, 200, await r.clone().text());
    return (await r.json()).summary;
  };
  const dog = (name) => env.DB.raw.prepare('SELECT * FROM dogs WHERE site_id = ? AND call_name = ?').get(site.id, name);
  const litter = () => env.DB.raw.prepare('SELECT * FROM litters WHERE site_id = ?').get(site.id);
  const typed = (more = {}) => {
    const row = { id: '00000000-0000-4000-8000-00000000d00c', site_id: site.id, slug: 'duke', call_name: 'Duke', sex: 'male', bio: 'A gentle stud.', outside: 1, owner_name: 'Typed Kennel', created_at: '2026-01-01', updated_at: '2026-01-01', ...more };
    env.DB.raw.prepare(`INSERT INTO dogs (${Object.keys(row).join(', ')}) VALUES (${Object.keys(row).map(() => '?').join(', ')})`).run(...Object.values(row));
    return row.id;
  };
  const draw = async (path) => renderPage(await buildSnapshot(env, site.id), { path, origin: 'https://x', today: '2026-12-30', preview: true }).html;
  return { env, site, get, send, dog, litter, typed, draw };
}

const WILLOW = { id: 'k-willow', call_name: 'Willow', sex: 'female', status: 'active_breeding' };
const DUKE = { id: 'k-duke', call_name: 'Duke', sex: 'male', status: 'active_breeding', outside: true, owner_name: 'Oakridge Bostons', owner_url: 'https://oakridge.example/' };
const LITTER = { id: 'k-l1', name: 'Spice', dam_id: 'k-willow', sire_id: 'k-duke', dam_name: 'Willow', sire_name: 'Duke', born_on: '2026-12-01' };

test('an outside sire comes with the litter: linked, named as another kennel\'s, never on her Dogs page', async () => {
  const s = await linkedSite();
  const sum = await s.send([WILLOW, DUKE]);
  assert.equal(sum.created, 3);
  assert.equal(sum.needs_photos, 2, 'Willow and the litter, not him');
  const duke = s.dog('Duke');
  assert.deepEqual([duke.outside, duke.owner_name, duke.owner_url, duke.source], [1, 'Oakridge Bostons', 'https://oakridge.example/', 'kennelos']);
  assert.deepEqual([s.litter().sire_id, s.litter().sire_name], [duke.id, null]);
  assert.match(await s.draw('/dogs'), /Willow/);
  assert.doesNotMatch(await s.draw('/dogs'), /Duke/);
  const page = await s.draw('/dogs/duke');
  assert.match(page, /Oakridge Bostons/);
  assert.match(page, /Spice/, 'his page lists the litter');
  assert.match(await s.draw('/litters/spice'), /href="[^"]*\/dogs\/duke"/);
  // KennelOS's to change.
  const form = await s.get(`/dogs/${duke.id}`);
  assert.doesNotMatch(form, /name="outside"/);
  assert.doesNotMatch(form, /name="owner_name"/);
});

test('one in memory is still in none of her groups', async () => {
  const s = await linkedSite();
  await s.send([WILLOW, { ...DUKE, status: 'deceased', died_on: '2025-01-01' }]);
  assert.deepEqual([s.dog('Duke').status, s.dog('Duke').died_on], ['active', null]);
});

test('he leaves with the litter and comes back as the same record; an origin update keeps him outside', async () => {
  const s = await linkedSite();
  await s.send([WILLOW, DUKE]);
  s.env.DB.raw.prepare("UPDATE dogs SET bio = 'Hers' WHERE call_name = 'Duke'").run();
  const { id } = s.dog('Duke');
  await s.send([WILLOW], []);
  assert.equal(s.dog('Duke').hidden_by_kennelos, 1);
  for (let i = 0; i < 2; i++) {
    await s.send([WILLOW, { ...DUKE, imported: true, import_country: 'Hungary', country_of_origin: 'Hungary' }]);
    const d = s.dog('Duke');
    assert.deepEqual([d.id, d.bio, d.hidden_by_kennelos, d.outside, d.kennelos_origin], [id, 'Hers', 0, 1, 15]);
  }
  // Archived in KennelOS with the litter still up: the litter keeps his name.
  await s.send([WILLOW]);
  assert.match(await s.draw('/litters/spice'), /Duke/);
});

test('an owner no longer named goes; one she typed stays; a dog she now owns is hers', async () => {
  const s = await linkedSite();
  await s.send([WILLOW, DUKE]);
  await s.send([WILLOW, { ...DUKE, owner_name: null, owner_url: null }]);
  assert.deepEqual([s.dog('Duke').owner_name, s.dog('Duke').owner_url], [null, null]);
  s.env.DB.raw.prepare("UPDATE dogs SET owner_name = 'Typed' WHERE call_name = 'Duke'").run();
  await s.send([WILLOW, { ...DUKE, owner_name: null, owner_url: null }]);
  assert.equal(s.dog('Duke').owner_name, 'Typed');
  const { outside, owner_name, owner_url, ...own } = DUKE;
  await s.send([WILLOW, own]);
  assert.deepEqual([s.dog('Duke').outside, s.dog('Duke').owner_name, s.dog('Duke').kennelos_origin], [0, null, 0]);
  // Her own Not my dog mark on a dog KennelOS never called outside stays.
  s.env.DB.raw.prepare("UPDATE dogs SET outside = 1 WHERE call_name = 'Willow'").run();
  await s.send([WILLOW, own]);
  assert.equal(s.dog('Willow').outside, 1);
});

test('one she added by hand is offered as a match; yes keeps its page and links the litter at once', async () => {
  const s = await linkedSite();
  const id = s.typed();
  const sum = await s.send([WILLOW, DUKE]);
  assert.equal(sum.waiting, 1);
  assert.deepEqual([s.litter().sire_id, s.litter().sire_name], [null, 'Duke']);
  const { changes } = await matchChanges(s.env, s.site.id, 'dogs', 'k-duke');
  assert.deepEqual(changes.find((c) => c.field === 'owner_name'), { field: 'owner_name', label: 'owned by', from: 'Typed Kennel', to: 'Oakridge Bostons', blanking: false });
  await confirmMatch(s.env, s.site.id, 'dogs', 'k-duke');
  const d = s.dog('Duke');
  assert.deepEqual([d.id, d.bio, d.owner_name, d.kennelos_id, d.outside], [id, 'A gentle stud.', 'Oakridge Bostons', 'k-duke', 1]);
  assert.deepEqual([s.litter().sire_id, s.litter().sire_name], [id, null]);
});

test('no makes a new outside dog and links the litter to it', async () => {
  const s = await linkedSite();
  const id = s.typed();
  await s.send([WILLOW, DUKE]);
  await declineMatch(s.env, s.site.id, 'dogs', 'k-duke');
  const made = s.env.DB.raw.prepare("SELECT * FROM dogs WHERE kennelos_id = 'k-duke'").get();
  assert.notEqual(made.id, id);
  assert.equal(made.outside, 1);
  assert.equal(s.litter().sire_id, made.id);
});

test('the record she made from that ancestor is the match, whatever its name; a dog of hers never takes an outside one', async () => {
  const s = await linkedSite();
  s.typed({ call_name: 'Dukie', kennelos_ancestor_id: 'k-duke' });
  assert.equal((await s.send([WILLOW, DUKE])).waiting, 1);
  const t = await linkedSite();
  t.typed();
  const { outside, owner_name, owner_url, ...own } = DUKE;
  assert.equal((await t.send([WILLOW, own])).waiting, 0);
});
