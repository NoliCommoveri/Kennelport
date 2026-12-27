// A family's own photo albums (docs/plans/portal-family-uploads.md section 3,
// portal/albums.js). What matters most: an album they haven't let the breeder see never
// reaches her, on any screen or by typing an address.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv, call, addSite } from './helpers/env.js';
import { jpeg, webp } from './helpers/images.js';

const { albumsOf, getAlbum, albumPhotos, getAlbumPhoto, newAlbumPhotos, BREEDER, FAMILY, MAX_ALBUMS, MAX_ALBUM_PHOTOS } = await import('../src/portal/albums.js');
const M = 'manage.kennelport.com';
const H = 'akbostons.kennelport.com';
const form = (o) => new URLSearchParams(o);
const code = (env) => env.DB.raw.prepare('SELECT subject FROM dev_outbox ORDER BY id').all().at(-1).subject.match(/(\d{6})/)[1];
const cookieOf = (res) => res.headers.get('set-cookie').split(';')[0];
const DAY = 86400000;
const ymd = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const NAME = 'Secret beach trip';

async function setup() {
  const env = await makeEnv({ PORTAL_EMAIL_KEY: 'portal-test-key' });
  const site = await addSite(env, 'akbostons', { kennel_name: 'AK Boston Terriers' });
  const ops = cookieOf(await call(env, M, '/ops/login', { method: 'POST', body: form({ token: 'ops-token' }) }));
  await call(env, M, `/ops/sites/${site.id}/people`, { method: 'POST', headers: { cookie: ops }, body: form({ email: 'breeder@example.com', role: 'owner' }) });
  await call(env, M, '/signin', { method: 'POST', body: form({ email: 'breeder@example.com' }), headers: { origin: `https://${M}` } });
  const breeder = cookieOf(await call(env, M, '/signin/verify', { method: 'POST', body: form({ email: 'breeder@example.com', code: code(env) }), headers: { origin: `https://${M}` } }));
  await call(env, M, `/ops/sites/${site.id}/portal/on`, { method: 'POST', headers: { cookie: ops } });
  const t = new Date().toISOString();
  env.DB.raw.prepare("INSERT INTO litters (id, site_id, slug, name, stage, born_on, created_at, updated_at) VALUES ('lit1', ?, 'winter', 'Winter litter', 'current', ?, ?, ?)").run(site.id, ymd(Date.now() - 70 * DAY), t, t);
  for (const [id, name] of [['pup1', 'Opal'], ['pup2', 'Ruby']]) {
    env.DB.raw.prepare("INSERT INTO puppies (id, site_id, litter_id, slug, name, sex, created_at, updated_at) VALUES (?, ?, 'lit1', ?, ?, 'female', ?, ?)").run(id, site.id, id, name, t, t);
  }
  const as = (host, cookie, base = '') => (path, body, headers = {}) => call(env, host, `${base}${path}`, body
    ? { method: 'POST', body: body instanceof FormData ? body : form(body), headers: { cookie, origin: `https://${host}`, ...headers } } : { headers: { cookie, ...headers } });
  const her = as(M, breeder, '/s/akbostons');
  assert.equal((await her('/portal/settings', { vet_kind: 'hours', vet_hours: '72', time_zone: 'America/New_York', help_weeks: '8' })).status, 303);
  const add = async (email, puppy) => {
    const id = (await her('/portal/new', { name: `The ${puppy} family`, emails: email, puppy_id: puppy })).headers.get('location').match(/\/f\/([0-9a-f-]{36})/)[1];
    await call(env, H, '/family/signin', { method: 'POST', body: form({ email }), headers: { origin: `https://${H}` } });
    const fam = as(H, cookieOf(await call(env, H, '/family/signin/verify', { method: 'POST', body: form({ email, code: code(env) }), headers: { origin: `https://${H}` } })));
    return { id, fam };
  };
  // See their portal, as her button opens it.
  const view = async (id) => {
    const link = (await her(`/portal/f/${id}/view`)).headers.get('location');
    return as(H, cookieOf(await call(env, H, link.replace(/^https:\/\/[^/]+/, ''))));
  };
  const all = (sql, ...v) => env.DB.raw.prepare(sql).all(...v);
  return { env, site, ops, her, add, view, all };
}

const picture = (full = jpeg(1200, 900), thumb = jpeg(400, 300)) => {
  const f = new FormData();
  f.append('full', new Blob([full]), 'photo.jpg');
  f.append('thumb', new Blob([thumb]), 'small.jpg');
  return f;
};
const album = async (fam, name = NAME, sees = '0') => {
  const res = await fam('/family/albums', { name, sees });
  assert.equal(res.status, 303, await res.text());
  return res.headers.get('location').match(/albums\/([0-9a-f-]{36})/)[1];
};
const photo = async (fam, id, body = picture()) => {
  const res = await fam(`/family/albums/${id}/photos`, body);
  const out = await res.json();
  assert.equal(res.status, 200, out.message);
  return out.id;
};

test('a new album is the family\'s alone until they say Yes', async () => {
  const { add, all } = await setup();
  const { fam } = await add('a@example.com', 'pup1');
  const page = await (await fam('/family/photos')).text();
  assert.match(page, /name="sees" value="0" checked/);
  assert.doesNotMatch(page, /name="sees" value="1" checked/);
  await album(fam);
  for (const sees of [undefined, 'on', 'yes', '2']) await fam('/family/albums', sees ? { name: 'x', sees } : { name: 'x' });
  assert.ok(all('SELECT breeder_sees AS s FROM portal_albums').every((a) => a.s === 0));
  assert.equal(all('SELECT * FROM portal_albums').length, 5);
  assert.match(await (await fam('/family/photos')).text(), /Just you/);
});

// Everywhere she could meet an album, and every address she could type for it.
async function whatSheSees({ env, her, view }, familyId, albumId, photoId) {
  const seen = await view(familyId);
  const base = `/portal/f/${familyId}`;
  const screens = {
    'her family screen': await her(base), Today: await her(''), Families: await her('/portal'),
    'their Photos': await seen('/family/photos'), 'their Records': await seen('/family/records'), 'their Home': await seen('/family'), 'their Account': await seen('/family/account'),
  };
  const addresses = {
    'her album': await her(`${base}/album/${albumId}`), 'her photo': await her(`${base}/album-photo/${photoId}`), 'her small photo': await her(`${base}/album-photo/${photoId}?s=t`), 'her opened photo': await her(`${base}/album-photo/${photoId}/view`),
    'her file link': await her(`/portal/file/${photoId}`), 'her file view': await her(`/portal/file/${photoId}/view`),
    'their album': await seen(`/family/albums/${albumId}`), 'their edit page': await seen(`/family/albums/${albumId}/photo/${photoId}`), 'their photo': await seen(`/family/album-photo/${photoId}`), 'their small photo': await seen(`/family/album-photo/${photoId}?s=t`), 'their opened photo': await seen(`/family/album-photo/${photoId}/view`),
    'their photo, asked for again': await seen(`/family/album-photo/${photoId}`, null, { 'if-none-match': `"${photoId}"` }),
  };
  const text = {};
  for (const [k, r] of Object.entries(screens)) { assert.equal(r.status, 200, k); text[k] = await r.text(); }
  return { text, addresses };
}

test('a hidden album never reaches her: no screen, no count, no address', async () => {
  const s = await setup();
  const { id, fam } = await s.add('a@example.com', 'pup1');
  const none = await whatSheSees(s, id, crypto.randomUUID(), crypto.randomUUID());
  const a = await album(fam);
  const p = await photo(fam, a);
  assert.equal((await fam(`/family/albums/${a}/photo/${p}/caption`, { value: 'Sandy paws' })).status, 303);
  const now = await whatSheSees(s, id, a, p);
  for (const [k, html] of Object.entries(now.text)) {
    assert.doesNotMatch(html, new RegExp(`${NAME}|Sandy paws|${a}|${p}`), k);
  }
  assert.doesNotMatch(now.text['her family screen'], /photo albums/);
  assert.doesNotMatch(now.text.Today, /Added \d+ photo/);
  // Their Photos reads word for word as it did with no album at all.
  assert.ok(now.text['their Photos'] === none.text['their Photos']);
  for (const [k, r] of Object.entries(now.addresses)) {
    assert.notEqual(r.status, 200, k);
    assert.notEqual(r.status, 304, k);
    assert.equal(r.status, none.addresses[k].status, `${k}: the same answer as for one that never was`);
    const same = async (x) => (await x.text()).replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, 'ID');
    assert.ok(await same(r) === await same(none.addresses[k]), `${k}: not the same words`);
  }
});

test('turned on, she sees it; turned off, it\'s gone from her at once', async () => {
  const s = await setup();
  const { id, fam } = await s.add('a@example.com', 'pup1');
  const a = await album(fam);
  const p = await photo(fam, a);
  assert.equal((await fam(`/family/albums/${a}/sees`, { sees: '1' })).status, 303);
  const on = await whatSheSees(s, id, a, p);
  assert.match(on.text['her family screen'], new RegExp(`Their photo albums[\\s\\S]*Ask the family before posting[\\s\\S]*${NAME}[\\s\\S]*1 photo<`));
  assert.match(on.text.Today, /Added 1 photo</);
  assert.doesNotMatch(on.text.Today, new RegExp(NAME));
  assert.match(on.text['their Photos'], new RegExp(NAME));
  for (const k of ['her album', 'her photo', 'her small photo', 'her opened photo', 'their album', 'their photo', 'their opened photo']) assert.equal(on.addresses[k].status, 200, k);
  // Hers keep nothing: not in the browser, and not in the Site Manager app's offline copy.
  for (const k of ['her album', 'her photo', 'her small photo', 'her opened photo', 'their photo']) {
    assert.equal(on.addresses[k].headers.get('vary'), '*', k);
    assert.match(on.addresses[k].headers.get('cache-control'), /no-store/, k);
  }
  assert.equal((await s.her(`/portal/f/${id}`)).headers.get('vary'), '*');
  assert.match(await on.addresses['her opened photo'].text(), new RegExp(`class="back" href="/s/akbostons/portal/f/${id}/album/${a}"`));

  assert.equal((await fam(`/family/albums/${a}/sees`, { sees: '0' })).status, 303);
  const off = await whatSheSees(s, id, a, p);
  for (const [k, html] of Object.entries(off.text)) assert.doesNotMatch(html, new RegExp(`${NAME}|${a}|${p}|Added \\d+ photo`), k);
  for (const [k, r] of Object.entries(off.addresses)) assert.ok(r.status >= 300 && r.status !== 304, `${k}: ${r.status}`);
});

test('only the visible one of two shows, with its own count', async () => {
  const s = await setup();
  const { id, fam } = await s.add('a@example.com', 'pup1');
  const hidden = await album(fam);
  await photo(fam, hidden);
  await photo(fam, hidden);
  const open = await album(fam, 'First summer', '1');
  const p = await photo(fam, open);
  const { text } = await whatSheSees(s, id, hidden, p);
  assert.match(text['her family screen'], /First summer[\s\S]*1 photo</);
  assert.match(text.Today, /Added 1 photo</);
  for (const html of Object.values(text)) assert.doesNotMatch(html, new RegExp(`${NAME}|${hidden}|[23] photos`));
  // Moving a photo out to the hidden album takes it from her too.
  await fam(`/family/albums/${open}/photo/${p}/move`, { value: hidden });
  assert.equal((await s.her(`/portal/f/${id}/album-photo/${p}`)).status, 404);
  assert.doesNotMatch(await (await s.her('')).text(), /Added \d+ photo/);
});

test('she can look but change nothing, and each read says who is asking', async () => {
  const s = await setup();
  const { id, fam } = await s.add('a@example.com', 'pup1');
  const a = await album(fam, 'Open', '1');
  const p = await photo(fam, a);
  const seen = await s.view(id);
  const before = JSON.stringify(s.all('SELECT * FROM portal_albums'));
  for (const [path, body] of [['/family/albums', { name: 'Hers' }], [`/family/albums/${a}/sees`, { sees: '0' }], [`/family/albums/${a}/delete`, {}], [`/family/albums/${a}/photos`, picture()], [`/family/albums/${a}/photo/${p}/remove`, {}]]) {
    assert.match((await seen(path, body)).headers.get('location') ?? '', /viewing=nochange/, path);
  }
  assert.equal(JSON.stringify(s.all('SELECT * FROM portal_albums')), before);
  assert.equal(s.all('SELECT * FROM portal_album_photos').length, 1);
  await assert.rejects(albumsOf(s.env, s.site.id, id), /who is asking/);
  await assert.rejects(getAlbum(s.env, s.site.id, id, a), /who is asking/);
  await assert.rejects(albumPhotos(s.env, s.site.id, id, a), /who is asking/);
  await assert.rejects(getAlbumPhoto(s.env, s.site.id, id, p, 'someone'), /who is asking/);
});

test('another family can\'t open or change it, and nobody signed out can', async () => {
  const s = await setup();
  const one = await s.add('a@example.com', 'pup1');
  const two = await s.add('b@example.com', 'pup2');
  const a = await album(one.fam, 'Open', '1');
  const p = await photo(one.fam, a);
  const theirs = await album(two.fam, 'Theirs');
  for (const path of [`/family/albums/${a}`, `/family/album-photo/${p}`, `/family/album-photo/${p}?s=t`, `/family/album-photo/${p}/view`]) {
    assert.notEqual((await two.fam(path)).status, 200, path);
    assert.notEqual((await call(s.env, H, path)).status, 200, path);
  }
  assert.equal((await two.fam(`/family/albums/${a}/photos`, picture())).status, 400);
  assert.equal((await two.fam(`/family/albums/${a}/delete`, {})).status, 400);
  assert.equal((await two.fam(`/family/albums/${theirs}/photo/${p}/remove`, {})).status, 400);
  assert.equal((await one.fam(`/family/albums/${a}/photo/${p}/move`, { value: theirs })).status, 400);
  assert.equal(s.all('SELECT * FROM portal_album_photos WHERE album_id = ?', a).length, 1);
  // Nor under the other family on her side.
  assert.equal((await s.her(`/portal/f/${two.id}/album-photo/${p}`)).status, 404);
});

test('the camera\'s data is gone from both pictures, and they stay out of the site\'s photos', async () => {
  const s = await setup();
  const { fam } = await s.add('a@example.com', 'pup1');
  const a = await album(fam);
  const full = webp(1200, 900, { exif: true });
  const thumb = webp(400, 300, { exif: true });
  assert.ok(Buffer.from(full).includes('EXIF'));
  const p = await photo(fam, a, picture(full, thumb));
  const row = s.all('SELECT * FROM portal_album_photos')[0];
  for (const key of [row.r2_key, row.thumb_key]) assert.ok(!Buffer.from(await (await s.env.FILES.get(key)).arrayBuffer()).includes('EXIF'));
  assert.equal(s.all('SELECT * FROM photos').length, 0);
  assert.equal(s.all("SELECT * FROM portal_history WHERE field LIKE '%album%' OR new_value LIKE ?", `%${NAME}%`).length, 0);
  const res = await fam(`/family/album-photo/${p}`);
  assert.equal(res.headers.get('content-type'), 'image/webp');
  assert.equal(res.headers.get('cache-control'), 'private, no-cache');
  assert.equal((await fam(`/family/album-photo/${p}`, null, { 'if-none-match': res.headers.get('etag') })).status, 304);
  await fam(`/family/albums/${a}/photo/${p}/remove`, {});
  assert.equal((await fam(`/family/album-photo/${p}`, null, { 'if-none-match': res.headers.get('etag') })).status, 404);
  assert.equal(await s.env.FILES.get(row.r2_key), null);
  assert.equal(await s.env.FILES.get(row.thumb_key), null);
});

test('captions, the cover, moving, names, and every photo opens with Back', async () => {
  const s = await setup();
  const { fam } = await s.add('a@example.com', 'pup1');
  const a = await album(fam, 'One');
  const b = await album(fam, 'Two');
  const p1 = await photo(fam, a);
  const p2 = await photo(fam, a);
  assert.match(await (await fam('/family/photos')).text(), new RegExp(`album-photo/${p2}\\?s=t`));
  await fam(`/family/albums/${a}/photo/${p1}/cover`, {});
  assert.match(await (await fam('/family/photos')).text(), new RegExp(`album-photo/${p1}\\?s=t`));
  await fam(`/family/albums/${a}/photo/${p1}/caption`, { value: '  <b>Lake</b>  day ' });
  const page = await (await fam(`/family/albums/${a}`)).text();
  assert.match(page, /&lt;b&gt;Lake&lt;\/b&gt; day/);
  assert.match(page, /data-album-add/);
  const opened = await (await fam(`/family/album-photo/${p1}/view`)).text();
  assert.match(opened, new RegExp(`class="back" href="/family/albums/${a}"`));
  // The cover moved away: the album falls back to its newest photo.
  await fam(`/family/albums/${a}/photo/${p1}/move`, { value: b });
  const rows = await albumsOf(s.env, s.site.id, s.all('SELECT family_id FROM portal_albums')[0].family_id, FAMILY);
  assert.deepEqual(rows.map((r) => [r.name, r.n, r.cover]), [['Two', 1, p1], ['One', 1, p2]]);
  await fam(`/family/albums/${b}/name`, { name: 'Autumn' });
  assert.match(await (await fam(`/family/albums/${b}`)).text(), /<h1>Autumn<\/h1>/);
  const bad = await fam(`/family/albums/${b}/name`, { name: '  ' });
  assert.equal(bad.status, 400);
  assert.match(await bad.text(), /Give the album a name/);
  await fam(`/family/albums/${b}/delete`, {});
  assert.equal(s.all('SELECT * FROM portal_album_photos').length, 1);
  assert.equal((await fam(`/family/album-photo/${p1}`)).status, 404);
});

test('what isn\'t a photo is refused, and the limits hold', async () => {
  const s = await setup();
  const { id, fam } = await s.add('a@example.com', 'pup1');
  const a = await album(fam);
  const text = new TextEncoder().encode('<script>alert(1)</script>');
  for (const body of [picture(text), picture(jpeg(1200, 900), text), new FormData(), picture(new TextEncoder().encode('%PDF-1.4\n%%EOF'))]) {
    const res = await fam(`/family/albums/${a}/photos`, body);
    assert.equal(res.status, 400);
    assert.ok((await res.json()).message);
  }
  assert.equal(s.all('SELECT * FROM portal_album_photos').length, 0);
  const put = s.env.DB.raw.prepare("INSERT INTO portal_album_photos (id, site_id, album_id, family_id, r2_key, thumb_key, type, bytes, width, height, added_at) VALUES (?, ?, ?, ?, ?, ?, 'image/jpeg', 1, 1, 1, '2026-01-01T00:00:00.000Z')");
  for (let i = 1; i < MAX_ALBUM_PHOTOS; i++) put.run(`x${i}`, s.site.id, a, id, `k${i}`, `k${i}.t`);
  await photo(fam, a);
  const full = await fam(`/family/albums/${a}/photos`, picture());
  assert.equal(full.status, 400);
  assert.match((await full.json()).message, /500 photos/);
  for (let i = 1; i < MAX_ALBUMS; i++) await album(fam, `Album ${i}`);
  const more = await fam('/family/albums', { name: 'One too many', sees: '0' });
  assert.equal(more.status, 400);
  assert.match(await more.text(), /up to 30 albums/);
  // More files than R2 deletes in one call, all in one go.
  assert.equal((await fam(`/family/albums/${a}/delete`, {})).status, 303);
  assert.equal(s.all('SELECT * FROM portal_album_photos').length, 0);
});

const left = async (s) => ({ albums: s.all('SELECT * FROM portal_albums').length, photos: s.all('SELECT * FROM portal_album_photos').length });

test('erasing the account takes the albums and their files; the words say so', async () => {
  const s = await setup();
  const { fam } = await s.add('a@example.com', 'pup1');
  const a = await album(fam);
  await photo(fam, a);
  const { r2_key: k, thumb_key: t } = s.all('SELECT * FROM portal_album_photos')[0];
  assert.match(await (await fam('/family/account')).text(), /messages and photo albums here, now and for good[\s\S]*Save a copy of any documents or photos you want first/);
  const gone = await fam('/family/account/delete', { confirm: 'delete' });
  assert.ok(gone.status < 400, String(gone.status));
  assert.deepEqual(await left(s), { albums: 0, photos: 0 });
  assert.equal(await s.env.FILES.get(k), null);
  assert.equal(await s.env.FILES.get(t), null);
});

test('merging two families keeps every album, each as visible as it was', async () => {
  const s = await setup();
  const one = await s.add('a@example.com', 'pup1');
  const two = await s.add('b@example.com', 'pup2');
  const hidden = await album(two.fam);
  const p = await photo(two.fam, hidden);
  await album(one.fam, 'Open', '1');
  s.env.DB.raw.prepare("UPDATE portal_families SET kennelos_id = 'fam-k1' WHERE id = ?").run(one.id);
  const res = await s.her(`/portal/f/${one.id}/merge-family`, { other: two.id });
  assert.equal(res.status, 303, await res.text());
  const to = s.all('SELECT DISTINCT family_id AS f FROM portal_albums');
  assert.equal(to.length, 1);
  assert.equal(s.all('SELECT DISTINCT family_id AS f FROM portal_album_photos')[0].f, to[0].f);
  assert.deepEqual((await albumsOf(s.env, s.site.id, to[0].f, BREEDER)).map((x) => x.name), ['Open']);
  assert.equal((await albumsOf(s.env, s.site.id, to[0].f, FAMILY)).length, 2);
  assert.equal((await s.her(`/portal/f/${to[0].f}/album-photo/${p}`)).status, 404);
});

test('deleting a family: gone from her at once, back with Undo, then gone for good', async () => {
  const s = await setup();
  const { id, fam } = await s.add('a@example.com', 'pup1');
  const a = await album(fam, 'Open', '1');
  const p = await photo(fam, a);
  assert.equal((await s.her(`/portal/f/${id}/delete`, { confirm: 'delete' })).status, 303);
  assert.equal((await s.her(`/portal/f/${id}/album-photo/${p}`)).status, 404);
  assert.deepEqual(await newAlbumPhotos(s.env, s.site.id, '2000'), []);
  assert.deepEqual(await left(s), { albums: 1, photos: 1 });
  assert.equal((await s.her(`/portal/undo/${id}`, {})).status, 303);
  assert.equal((await s.her(`/portal/f/${id}/album-photo/${p}`)).status, 200);
  const { deleteFamily } = await import('../src/portal/store.js');
  const { r2_key: k } = s.all('SELECT * FROM portal_album_photos')[0];
  await deleteFamily(s.env, s.site.id, id);
  assert.deepEqual(await left(s), { albums: 0, photos: 0 });
  assert.equal(await s.env.FILES.get(k), null);
});

test('albums stay, and still take photos, after a loss before pickup', async () => {
  const s = await setup();
  const { id, fam } = await s.add('a@example.com', 'pup1');
  const a = await album(fam, 'Open', '1');
  assert.equal((await s.her(`/portal/f/${id}/loss`, { reason: 'died', on: ymd(Date.now()) })).status, 303);
  const p = await photo(fam, a);
  assert.match(await (await fam('/family/photos')).text(), /Open/);
  assert.equal((await fam(`/family/albums/${a}`)).status, 200);
  assert.equal((await fam(`/family/album-photo/${p}/view`)).status, 200);
  assert.match(await (await s.her(`/portal/f/${id}`)).text(), /Their photo albums/);
});

test('closing a site leaves no album, photo or file', async () => {
  const s = await setup();
  const { fam } = await s.add('a@example.com', 'pup1');
  await photo(fam, await album(fam));
  const { closeSite } = await import('../src/sites.js');
  await closeSite(s.env, s.site.id, 'akbostons');
  assert.deepEqual(await left(s), { albums: 0, photos: 0 });
  assert.deepEqual([...s.env.FILES.store.keys()].filter((k) => k.startsWith(`sites/${s.site.id}/`)), []);
});

test('the privacy policy covers albums, and nothing speaks of share links yet', async () => {
  const s = await setup();
  const { fam } = await s.add('a@example.com', 'pup1');
  const a = await album(fam);
  const policy = await (await call(s.env, 'kennelport.com', '/privacy')).text();
  assert.match(policy, /photo albums<\/strong>[\s\S]*starts at No[\s\S]*stops seeing the album at once/);
  assert.match(policy, /ticks, photo albums and what else you added are deleted at once/);
  for (const html of [policy, await (await fam('/family/account')).text(), await (await fam('/family/photos')).text(), await (await fam(`/family/albums/${a}`)).text()]) assert.doesNotMatch(html, /share link|sharing link|link to share/i);
});
