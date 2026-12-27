// What her home screen says about her website (manage/unpublished.js): one notice of
// everything unpublished, whether it came from KennelPort or KennelOS, gone once it's
// published; and the dogs and litters on her site that need a photo. With the family
// portal and without.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv, call, addSite } from './helpers/env.js';

const { importContent } = await import('../src/content/io.js');
const { AK_SAMPLE } = await import('../src/content/akSample.js');
const { inviteToSite } = await import('../src/auth.js');
const { forgetSnapshots } = await import('../src/publish.js');

const M = 'manage.kennelport.com';
const API = 'api.kennelport.com';
const APP = 'https://pro.kennelos.app';
const KENNEL = 'kennel-1';

async function signIn(env, email) {
  const headers = { origin: `https://${M}` };
  await call(env, M, '/signin', { method: 'POST', headers, body: new URLSearchParams({ email }) });
  const code = env.DB.raw.prepare("SELECT subject FROM dev_outbox WHERE kind = 'code' ORDER BY id DESC").get().subject.match(/\d{6}/)[0];
  const res = await call(env, M, '/signin/verify', { method: 'POST', headers, body: new URLSearchParams({ email, code }) });
  return res.headers.get('set-cookie').split(';')[0];
}

async function breeder({ portal = false } = {}) {
  forgetSnapshots();
  const env = await makeEnv({ KENNELOS_APP_ORIGINS: `${APP}, https://other.example` });
  const site = await addSite(env, 'akbostons', { kennel_name: 'AK Boston Terriers' });
  await importContent(env, site.id, AK_SAMPLE);
  if (portal) await env.DB.prepare('UPDATE sites SET portal_on = 1').run();
  await inviteToSite(env, site.id, 'b@example.com', 'owner', { manageUrl: 'x', siteUrl: 'y' });
  const cookie = await signIn(env, 'b@example.com');
  const get = (p) => call(env, M, `/s/akbostons${p}`, { headers: { cookie } });
  const post = (p, body = {}) => call(env, M, `/s/akbostons${p}`, { method: 'POST', headers: { cookie, origin: `https://${M}` }, body: body instanceof URLSearchParams ? body : new URLSearchParams(body) });
  const row = (sql, ...a) => env.DB.raw.prepare(sql).get(...a);
  // Her home, or Today and Website with the family portal.
  const homes = async () => Promise.all((portal ? ['', '/website'] : ['']).map(async (p) => (await get(p)).text()));
  return { env, site, get, post, row, homes, cookie };
}

const api = (env, path, { method = 'POST', body, token, origin = APP } = {}) => call(env, API, path, {
  method,
  body: body === undefined ? undefined : JSON.stringify(body),
  headers: { 'content-type': 'application/json', ...(origin ? { origin } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
});

async function linked(b, kennel = KENNEL) {
  const html = await (await b.post('/kennelos/code')).text();
  const code = html.match(/class="code">([A-Z0-9-]+)</)[1];
  const res = await api(b.env, '/v1/link', { body: { code, kennel_id: kennel, device_label: 'Her phone' } });
  assert.equal(res.status, 200);
  return (await res.json()).token;
}

let n = 0;
const bundle = (extra = {}) => ({ format: 1, bundle_id: `bundle-${++n}-xxxxxx`, kennel_id: KENNEL, dogs: [], litters: [], pairings: [], heats: [], ...extra });
const DOG = (id, call_name, more = {}) => ({ id, call_name, sex: 'female', status: 'active_breeding', ...more });

const headline = (b, text) => importContent(b.env, b.site.id, { home: { hero: { headline: text } } });
const count = (html, re) => (html.match(re) ?? []).length;

for (const portal of [false, true]) {
  const on = portal ? 'with the portal' : 'without the portal';

  test(`one notice for everything unpublished, gone once published (${on})`, async () => {
    const b = await breeder({ portal });
    const says = async (re) => { for (const h of await b.homes()) { assert.equal(count(h, /ready to publish/g), 1); assert.match(h, re); assert.doesNotMatch(h, /From KennelOS:|>Done</); } };
    const quiet = async () => { for (const h of await b.homes()) assert.doesNotMatch(h, /ready to publish|From KennelOS:|Review and publish/); };
    for (const h of await b.homes()) assert.match(h, /Ready for its first publish/);
    await b.post('/publish');
    await quiet();

    // Her own edit: nothing about KennelOS in the notice.
    await headline(b, 'Mine');
    await says(/1 change ready to publish[\s\S]*Home, top of the page: edited/);

    // KennelOS sends, several times, on top of it: still one, counting both.
    const token = await linked(b);
    for (const color of ['Red', 'Blue', 'Tan']) assert.equal((await api(b.env, '/v1/bundle', { body: bundle({ dogs: [DOG('d1', 'Nova', { color })] }), token })).status, 200);
    await says(/2 changes ready to publish[\s\S]*Nova: new/);
    assert.equal(b.row('SELECT COUNT(*) AS n FROM notices').n, 0);

    // One Publish clears it; a send that changes nothing doesn't bring it back.
    await b.post('/publish');
    await quiet();
    await api(b.env, '/v1/bundle', { body: bundle({ dogs: [DOG('d1', 'Nova', { color: 'Tan' })] }), token });
    await quiet();

    // Published from KennelOS: gone too. Undone: back.
    await headline(b, 'Mine again');
    await says(/1 change ready/);
    assert.equal((await api(b.env, '/v1/publish', { body: {}, token })).status, 200);
    await quiet();
    await b.post('/publish/undo');
    await says(/1 change ready/);
  });

  test(`cards left from before are no longer shown (${on})`, async () => {
    const b = await breeder({ portal });
    await b.post('/publish');
    b.env.DB.raw.prepare("INSERT INTO notices (id, site_id, kind, message, created_at) VALUES (?, ?, 'bundle', 'From KennelOS: 1 updated. Preview, then Publish.', '2026-01-01')").run(crypto.randomUUID(), b.site.id);
    for (const h of await b.homes()) assert.doesNotMatch(h, /From KennelOS:/);
  });

  test(`dogs and litters that need a photo, until they have one (${on})`, async () => {
    const b = await breeder({ portal });
    const home = async () => (await b.homes())[0];
    b.env.DB.raw.prepare('UPDATE dogs SET show_on_site = 0').run();
    b.env.DB.raw.prepare('UPDATE litters SET show_on_site = 0').run();
    assert.doesNotMatch(await home(), /needs? (a )?photo/);

    const [d1, d2] = b.env.DB.raw.prepare("SELECT id FROM dogs WHERE status = 'active' AND outside = 0").all().map((r) => r.id);
    b.env.DB.raw.prepare('UPDATE dogs SET show_on_site = 1, photo_id = NULL WHERE id IN (?, ?)').run(d1, d2);
    assert.match(await home(), /href="\/s\/akbostons\/dogs">[\s\S]{0,120}2 dogs need a photo/);
    const photo = (id, removed = null) => b.env.DB.raw.prepare("INSERT INTO photos (id, site_id, r2_key, type, bytes, created_at, removed_at) VALUES (?, ?, ?, 'image/webp', 1, '2026-01-01', ?)").run(id, b.site.id, id, removed);
    photo('ph1'); photo('gone', '2026-01-02');
    b.env.DB.raw.prepare("UPDATE dogs SET photo_id = 'ph1' WHERE id = ?").run(d1);
    b.env.DB.raw.prepare("UPDATE dogs SET photo_id = 'gone' WHERE id = ?").run(d2);
    assert.match(await home(), new RegExp(`href="/s/akbostons/dogs/${d2}">[\\s\\S]{0,120}1 dog needs a photo`), 'a removed photo is none');
    b.env.DB.raw.prepare("UPDATE dogs SET status = 'retired' WHERE id = ?").run(d2);
    assert.doesNotMatch(await home(), /dogs? needs? a photo/);

    const l = b.row("SELECT l.id, (SELECT id FROM puppies WHERE litter_id = l.id) AS pup FROM litters l WHERE stage = 'current' AND EXISTS (SELECT 1 FROM puppies WHERE litter_id = l.id)");
    b.env.DB.raw.prepare('UPDATE litters SET show_on_site = 1 WHERE id = ?').run(l.id);
    b.env.DB.raw.prepare('UPDATE puppies SET photo_id = NULL').run();
    const need = () => home().then((h) => /1 litter needs photos/.test(h));
    assert.ok(await need());
    // Any of these is a photo of the litter.
    const tag = (s) => b.env.DB.raw.prepare("INSERT INTO photo_tags (site_id, photo_id, subject) VALUES (?, 'ph1', ?)").run(b.site.id, s);
    for (const s of [`litter:${l.id}`, `puppy:${l.pup}`]) {
      tag(s); assert.ok(!(await need()), s);
      b.env.DB.raw.prepare('DELETE FROM photo_tags').run(); assert.ok(await need());
    }
    b.env.DB.raw.prepare("UPDATE puppies SET photo_id = 'ph1' WHERE id = ?").run(l.pup);
    assert.ok(!(await need()));
    b.env.DB.raw.prepare('UPDATE puppies SET photo_id = NULL').run();
    b.env.DB.raw.prepare("INSERT INTO albums (id, site_id, slug, title, litter_id, photos, created_at, updated_at) VALUES ('al', ?, 'al', 'Al', ?, '[\"ph1\"]', 'x', 'x')").run(b.site.id, l.id);
    assert.ok(!(await need()));
  });
}
