// Vet documents (docs/plans/portal-family-uploads.md section 2, portal/documents.js) and
// the page that opens a file with Back (portal/viewer.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv, call, addSite } from './helpers/env.js';
import { jpeg, webp } from './helpers/images.js';
import { dropCameraData } from '../src/portal/camera.js';

const { ageOn } = await import('../src/portal/documents.js');
const M = 'manage.kennelport.com';
const H = 'akbostons.kennelport.com';
const form = (o) => new URLSearchParams(o);
const code = (env) => env.DB.raw.prepare('SELECT subject FROM dev_outbox ORDER BY id').all().at(-1).subject.match(/(\d{6})/)[1];
const cookieOf = (res) => res.headers.get('set-cookie').split(';')[0];
const DAY = 86400000;
const ymd = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const today = ymd(Date.now());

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
  for (const [id, name] of [['pup1', 'Opal'], ['pup2', 'Ruby'], ['pup3', 'Jasper']]) {
    env.DB.raw.prepare("INSERT INTO puppies (id, site_id, litter_id, slug, name, sex, created_at, updated_at) VALUES (?, ?, 'lit1', ?, ?, 'female', ?, ?)").run(id, site.id, id, name, t, t);
  }
  const as = (host, cookie, base = '') => (path, body) => call(env, host, `${base}${path}`, body ? { method: 'POST', body: body instanceof FormData ? body : form(body), headers: { cookie, origin: `https://${host}` } } : { headers: { cookie } });
  const her = as(M, breeder, '/s/akbostons');
  assert.equal((await her('/portal/settings', { vet_kind: 'hours', vet_hours: '72', time_zone: 'America/New_York', help_weeks: '8' })).status, 303);
  const add = async (email, puppy) => {
    const id = (await her('/portal/new', { name: `The ${puppy} family`, emails: email, puppy_id: puppy })).headers.get('location').match(/\/f\/([0-9a-f-]{36})/)[1];
    await call(env, H, '/family/signin', { method: 'POST', body: form({ email }), headers: { origin: `https://${H}` } });
    const fam = as(H, cookieOf(await call(env, H, '/family/signin/verify', { method: 'POST', body: form({ email, code: code(env) }), headers: { origin: `https://${H}` } })));
    await her(`/portal/f/${id}/picked-up`, { day: ymd(Date.now() - DAY), time: '10:00' });
    return { id, fam, p: () => env.DB.raw.prepare('SELECT * FROM portal_placements WHERE family_id = ?').get(id) };
  };
  return { env, site, her, add, files: () => env.DB.raw.prepare('SELECT * FROM portal_files ORDER BY rowid').all() };
}

const pdf = () => new Blob([new TextEncoder().encode('%PDF-1.4\n%%EOF')], { type: 'application/pdf' });
function doc(p, values = {}, files = [pdf()]) {
  const f = new FormData();
  for (const [k, v] of Object.entries({ pup: p.id, type: 'test', on: today, title: 'Ear swab', clinic: 'Parkway', note: '', ...values })) f.set(k, v);
  for (const x of files) f.append('file', x, 'page');
  return f;
}
const text = async (res) => (await res).text();

test('a family adds a document, it is listed for both sides, and she is told until she opens it', async () => {
  const { her, add, files } = await setup();
  const a = await add('sam@example.com', 'pup1');
  const b = await add('diaz@example.com', 'pup2');
  const before = a.p();
  const page = await text(a.fam('/family/documents'));
  assert.equal(page.match(/AK Boston Terriers can see every document you add here\./g).length, 2);
  const res = await a.fam('/family/documents', doc(before, {}, [new Blob([jpeg()]), new Blob([jpeg()]), pdf()]));
  assert.equal(res.status, 303, await res.text());
  const rows = files();
  assert.equal(rows.length, 3);
  assert.deepEqual([...new Set(rows.map((r) => r.doc_id))], [rows[0].id]);
  // It answers nothing in the contract: the vet clock is as it was.
  for (const k of ['proof_file_id', 'proof_uploaded_at', 'vet_deadline_at']) assert.equal(a.p()[k], before[k]);
  const list = await text(a.fam('/family/documents'));
  assert.match(list, /Ear swab/); assert.match(list, /10 weeks old/); assert.match(list, /Open \(3 pages\)/);
  assert.match(await text(a.fam('/family/records')), /id="vet-documents"[\s\S]*Ear swab/);
  assert.match(await text(a.fam('/family')), /href="\/family\/documents"/);
  // Every page on one page, with Back; another family gets neither page nor file.
  const view = await text(a.fam(`/family/file/${rows[1].id}/view`));
  for (const r of rows) assert.ok(view.includes(`/family/file/${r.id}"`));
  assert.match(view, /class="back" href="\/family\/documents"/);
  assert.equal((await a.fam(`/family/file/${rows[0].id}`)).status, 200);
  assert.equal((await b.fam(`/family/file/${rows[0].id}`)).status, 404);
  assert.equal((await b.fam(`/family/file/${rows[0].id}/view`)).status, 404);
  assert.equal((await b.fam('/family/documents', doc(before))).headers.get('location'), '/family/documents');
  assert.equal(files().length, 3);
  // Hers.
  assert.match(await text(her('')), /New vet document: Opal/);
  const screen = await text(her(`/portal/f/${a.id}`));
  assert.match(screen, /id="documents"[\s\S]*Ear swab[\s\S]*New</);
  assert.match(await text(her('')), /New vet document: Opal/, 'the family\'s screen alone doesn\'t clear it');
  const opened = await text(her(`/portal/file/${rows[0].id}/view`));
  assert.match(opened, new RegExp(`class="back" href="/s/akbostons/portal/f/${a.id}#documents"`));
  assert.doesNotMatch(await text(her('')), /New vet document: Opal/);
  assert.match(await text(her('')), /Added a vet document: Ear swab/);
  // Add to health records fills in her form; nothing is added until she saves it.
  assert.match(await text(her(`/portal/f/${a.id}?doc=${rows[0].doc_id}`)), /<details open><summary>Add a record[\s\S]*value="Ear swab"/);
});

test('the first visit: chosen on the form it answers the contract; later papers never replace it', async () => {
  const { env, her, add, files } = await setup();
  const a = await add('sam@example.com', 'pup1');
  assert.match(await text(a.fam('/family/documents')), /value="first_visit"/);
  assert.equal((await a.fam('/family/documents', doc(a.p(), { type: 'first_visit', title: '' }, [pdf(), pdf()]))).status, 303);
  const first = a.p().proof_file_id;
  assert.equal(files()[0].id, first);
  assert.match(await text(her('')), /Vet record to review: Opal/);
  assert.match(await text(her(`/portal/file/${first}/view`)), new RegExp(files()[1].id));
  assert.match(await text(a.fam('/family/vet')), /Add a follow-up document/);
  await her(`/portal/f/${a.id}/accept`, {});
  assert.doesNotMatch(await text(a.fam('/family/documents')), /value="first_visit"/);
  assert.equal((await a.fam('/family/documents', doc(a.p(), { type: 'first_visit' }))).status, 400);
  assert.equal((await a.fam('/family/documents', doc(a.p(), { type: 'vet_visit', title: 'Recheck' }))).status, 303);
  assert.equal(a.p().proof_file_id, first);
  assert.ok(a.p().proof_accepted_at);
  // Not theirs to remove, and one she declined isn't listed for them.
  assert.equal((await a.fam('/family/documents/remove', { pup: a.p().id, doc: files()[0].doc_id })).status, 400);
  env.DB.raw.prepare("UPDATE portal_placements SET proof_accepted_at = NULL, proof_declined_at = 'x'").run();
  const list = await text(a.fam('/family/documents'));
  assert.doesNotMatch(list, new RegExp(`d-${first}`)); assert.match(list, /value="first_visit"/);
  assert.match(await text(her(`/portal/f/${a.id}`)), new RegExp(`/file/${first}/view`));
});

test('removing one takes it from both sides; nobody else can', async () => {
  const { env, her, add, files } = await setup();
  const a = await add('sam@example.com', 'pup1');
  const b = await add('diaz@example.com', 'pup2');
  await a.fam('/family/documents', doc(a.p()));
  const [f] = files();
  assert.equal((await b.fam('/family/documents/remove', { pup: b.p().id, doc: f.doc_id })).status, 400);
  assert.equal((await a.fam('/family/documents/remove', { pup: a.p().id, doc: f.doc_id })).status, 303);
  assert.equal(files().length, 0);
  assert.equal(await env.FILES.get(f.r2_key), null);
  assert.doesNotMatch(await text(her('')), /New vet document/);
  assert.match(await text(her('')), /Removed a vet document: Ear swab/);
});

test('papers stay after the puppy dies or goes elsewhere, and after the account is erased she keeps them', async () => {
  const { her, env, add, files } = await setup();
  const a = await add('sam@example.com', 'pup1');
  await a.fam('/family/documents', doc(a.p()));
  env.DB.raw.prepare("UPDATE portal_placements SET status = 'closed', life_status = 'deceased', closed_reason = 'died' WHERE family_id = ?").run(a.id);
  assert.match(await text(a.fam('/family/documents')), /Ear swab/);
  assert.equal((await a.fam('/family/documents', doc(a.p(), { title: 'Last visit' }))).status, 303);
  assert.match(await text(a.fam('/family/account')), /contract and vet documents/);
  assert.match(await text(a.fam('/family/account/delete', { confirm: 'delete' })), /vet documents/);
  assert.equal(files().length, 2);
  const list = await text(her('/portal'));
  assert.match(list, /Last visit/);
  assert.match(await text(her(`/portal/file/${files()[1].id}/view`)), /class="back" href="\/s\/akbostons\/portal"/);
});

test('a second puppy keeps its own papers', async () => {
  const { env, add, site } = await setup();
  const a = await add('sam@example.com', 'pup1');
  await a.fam('/family/documents', doc(a.p()));
  const one = a.p();
  const cols = Object.keys(one).filter((k) => !['id', 'puppy_id', 'puppy_name', 'call_name', 'created_at', 'kennelos_id'].includes(k));
  env.DB.raw.prepare("UPDATE portal_placements SET status = 'closed' WHERE id = ?").run(one.id);
  env.DB.raw.prepare(`INSERT INTO portal_placements (id, puppy_id, puppy_name, created_at, ${cols.join(', ')}) VALUES ('${crypto.randomUUID()}', 'pup3', 'Jasper', '2099-01-01', ${cols.map(() => '?').join(', ')})`).run(...cols.map((k) => one[k]));
  const now = await text(a.fam('/family/documents'));
  assert.match(now, /aria-current="true">Jasper/); assert.doesNotMatch(now, /Ear swab/);
  assert.match(await text(a.fam(`/family/documents?pup=${one.id}`)), /Ear swab/);
  assert.ok(site.id);
});

test('what is refused: too many pages, a wrong kind of file, a date to come; nothing half kept', async () => {
  const { add, files, env } = await setup();
  const a = await add('sam@example.com', 'pup1');
  const heic = new Blob([Uint8Array.from([0, 0, 0, 24, ...'ftypheic'].map((c) => (typeof c === 'string' ? c.charCodeAt(0) : c)))]);
  for (const [values, list, say] of [
    [{}, [], /Choose a photo or a PDF/], [{ type: 'nope' }, [pdf()], /what kind/], [{ on: ymd(Date.now() + 3 * DAY) }, [pdf()], /hasn(&#39;|')t come yet/], [{ on: '2026-02-31' }, [pdf()], /Give the date/],
    [{}, Array.from({ length: 11 }, pdf), /Up to 10 pages/], [{}, [pdf(), new Blob(['hello'])], /isn(&#39;|')t a photo or a PDF/], [{}, [heic], /screenshot/],
    [{}, Array.from({ length: 3 }, () => new Blob([pdf(), new Uint8Array(9 * 1024 * 1024)])), /over 25 MB/],
  ]) {
    const res = await a.fam('/family/documents', doc(a.p(), { title: 'Kept words', ...values }, list));
    const html = await res.text();
    assert.equal(res.status, 400); assert.match(html, say); assert.match(html, /Kept words/);
  }
  assert.equal(files().length, 0);
  assert.equal(env.DB.raw.prepare("SELECT COUNT(*) AS n FROM portal_history WHERE field = 'document'").get().n, 0);
});

test('camera data: gone from JPEG, WebP and PNG, which way up is kept', () => {
  const has = (b, s) => Buffer.from(b).includes(s);
  const tiff = [0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 2, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0x88, 0x25, 0, 4, 0, 0, 0, 1, 0, 0, 0, 9, 0, 0, 0, 0, ...Buffer.from('GPS-HERE')];
  const app1 = [...Buffer.from('Exif\0\0'), ...tiff];
  const plain = jpeg();
  const shot = Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, 0, app1.length + 2, ...app1, ...plain.slice(2)]);
  const out = dropCameraData(shot, 'image/jpeg');
  assert.ok(has(shot, 'GPS-HERE')); assert.ok(!has(out, 'GPS-HERE')); assert.ok(has(out, 'Exif'));
  assert.deepEqual([...dropCameraData(out, 'image/jpeg')], [...out]);
  assert.deepEqual([...dropCameraData(plain, 'image/jpeg')], [...plain]);
  // A second picture after the first (some phones), with its own data.
  assert.ok(!has(dropCameraData(Uint8Array.from([...plain, ...shot]), 'image/jpeg'), 'GPS-HERE'));
  assert.equal(dropCameraData(Uint8Array.from([0xff, 0xd8, 1, 2, 3]), 'image/jpeg'), null);
  const w = dropCameraData(webp(80, 60, { exif: true }), 'image/webp');
  assert.ok(!has(w, 'EXIF')); assert.equal(w[20] & 0x0c, 0); assert.equal(new DataView(w.buffer).getUint32(4, true), w.length - 8);
  const chunk = (t, d) => [0, 0, 0, d.length, ...Buffer.from(t), ...d, 0, 0, 0, 0];
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, ...chunk('IHDR', [1, 2]), ...chunk('eXIf', [...Buffer.from('GPS-HERE')]), ...chunk('IDAT', [3]), ...chunk('IEND', [])]);
  const p = dropCameraData(png, 'image/png');
  assert.ok(!has(p, 'GPS-HERE')); assert.ok(has(p, 'IDAT'));
});

test('ages read in weeks, then months, then years', () => {
  assert.deepEqual(ageOn('2026-01-10', '2026-03-21'), { unit: 'weeks', n: 10 });
  assert.deepEqual(ageOn('2026-01-10', '2026-09-09'), { unit: 'months', n: 7 });
  assert.deepEqual(ageOn('2026-01-10', '2028-01-10'), { unit: 'years', n: 2 });
  assert.equal(ageOn('2026-01-10', '2025-12-01'), null);
});

test('merging two records of one puppy keeps its papers; deleting the family takes them', async () => {
  const { env, site, add, files } = await setup();
  const { mergePlacement } = await import('../src/portal/merge.js');
  const { deleteFamily } = await import('../src/portal/store.js');
  const a = await add('sam@example.com', 'pup1');
  await a.fam('/family/documents', doc(a.p(), {}, [pdf(), pdf()]));
  const one = a.p();
  const into = crypto.randomUUID();
  const cols = Object.keys(one).filter((k) => !['id', 'puppy_id', 'kennelos_id'].includes(k));
  env.DB.raw.prepare(`INSERT INTO portal_placements (id, kennelos_id, ${cols.join(', ')}) VALUES ('${into}', 'kos-1', ${cols.map(() => '?').join(', ')})`).run(...cols.map((k) => one[k]));
  await mergePlacement(env, site.id, a.id, one.id, into);
  assert.deepEqual(files().map((f) => f.placement_id), [into, into]);
  assert.match(await text(a.fam('/family/documents')), /Open \(2 pages\)/);
  const keys = files().map((f) => f.r2_key);
  await deleteFamily(env, site.id, a.id);
  assert.equal(files().length, 0);
  for (const k of keys) assert.equal(await env.FILES.get(k), null);
});
