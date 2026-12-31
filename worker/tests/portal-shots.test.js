// Shots and deworming a family adds (portal/shots.js), and a vet visit the breeder closes
// or that leaves Today by itself (portal/vet.js vetNeedsHer).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv, call, addSite } from './helpers/env.js';
import { vetStatus, vetNeedsHer, vetListed, vetSettleChoices } from '../src/portal/vet.js';
import { PORTAL_TIMING } from '../src/portal/timing.js';
import { SHOT_TASKS } from '../src/portal/steps.js';

const { shotsNamed, isShotTask } = await import('../src/portal/shots.js');
const M = 'manage.kennelport.com';
const H = 'akbostons.kennelport.com';
const form = (o) => new URLSearchParams(o);
const code = (env) => env.DB.raw.prepare('SELECT subject FROM dev_outbox ORDER BY id').all().at(-1).subject.match(/(\d{6})/)[1];
const cookieOf = (res) => res.headers.get('set-cookie').split(';')[0];
const DAY = 86400000;
const ymd = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const today = ymd(Date.now());
const text = async (res) => (await res).text();

async function setup({ homeDays = 1, look } = {}) {
  const env = await makeEnv({ PORTAL_EMAIL_KEY: 'portal-test-key' });
  const site = await addSite(env, 'akbostons', { kennel_name: 'AK Boston Terriers' });
  const ops = cookieOf(await call(env, M, '/ops/login', { method: 'POST', body: form({ token: 'ops-token' }) }));
  await call(env, M, `/ops/sites/${site.id}/people`, { method: 'POST', headers: { cookie: ops }, body: form({ email: 'breeder@example.com', role: 'owner' }) });
  await call(env, M, '/signin', { method: 'POST', body: form({ email: 'breeder@example.com' }), headers: { origin: `https://${M}` } });
  const breeder = cookieOf(await call(env, M, '/signin/verify', { method: 'POST', body: form({ email: 'breeder@example.com', code: code(env) }), headers: { origin: `https://${M}` } }));
  await call(env, M, `/ops/sites/${site.id}/portal/on`, { method: 'POST', headers: { cookie: ops } });
  const t = new Date().toISOString();
  env.DB.raw.prepare("INSERT INTO litters (id, site_id, slug, name, stage, born_on, created_at, updated_at) VALUES ('lit1', ?, 'winter', 'Winter litter', 'current', ?, ?, ?)").run(site.id, ymd(Date.now() - 100 * DAY), t, t);
  env.DB.raw.prepare("INSERT INTO puppies (id, site_id, litter_id, slug, name, sex, created_at, updated_at) VALUES ('pup1', ?, 'lit1', 'pup1', 'Opal', 'female', ?, ?)").run(site.id, t, t);
  const as = (host, cookie, base = '') => (path, body) => call(env, host, `${base}${path}`, body ? { method: 'POST', body: form(body), headers: { cookie, origin: `https://${host}` } } : { headers: { cookie } });
  const her = as(M, breeder, '/s/akbostons');
  assert.equal((await her('/portal/settings', { vet_kind: 'hours', vet_hours: '72', time_zone: 'America/New_York', help_weeks: '8', ...(look ? { look } : {}) })).status, 303);
  const id = (await her('/portal/new', { name: 'The Sams', emails: 'sam@example.com', puppy_id: 'pup1' })).headers.get('location').match(/\/f\/([0-9a-f-]{36})/)[1];
  await call(env, H, '/family/signin', { method: 'POST', body: form({ email: 'sam@example.com' }), headers: { origin: `https://${H}` } });
  const fam = as(H, cookieOf(await call(env, H, '/family/signin/verify', { method: 'POST', body: form({ email: 'sam@example.com', code: code(env) }), headers: { origin: `https://${H}` } })));
  assert.equal((await her(`/portal/f/${id}/picked-up`, { day: ymd(Date.now() - homeDays * DAY), time: '10:00' })).status, 303);
  return {
    env, site, her, fam, id,
    p: () => env.DB.raw.prepare('SELECT * FROM portal_placements WHERE family_id = ?').get(id),
    shots: () => env.DB.raw.prepare('SELECT type, name, given_on, added_by, id, notes FROM portal_health_records ORDER BY rowid').all(),
    task: async (title, body = '') => {
      const r = await her(`/portal/f/${id}/steps/new/task`, { title, body, count_from: 'birth', offset_days: '105' });
      assert.equal(r.status, 303);
      return env.DB.raw.prepare('SELECT id FROM portal_timeline_tasks WHERE title = ?').get(title).id;
    },
  };
}

test('the shots a task names, not the ones it only talks about', () => {
  assert.deepEqual(SHOT_TASKS.map(shotsNamed), [['dhpp'], ['dhpp', 'rabies'], ['dhpp'], ['dhpp', 'rabies']]);
  assert.deepEqual(shotsNamed({ title: 'Deworming at 10 weeks' }), ['deworming']);
  assert.deepEqual(shotsNamed({ title: '12 week shots', body: 'Rabies and lepto. Ask about Lyme.' }), ['rabies', 'lepto']);
  assert.ok(isShotTask({ title: '12 week vaccines' }));
  assert.deepEqual(shotsNamed({ title: '12 week vaccines' }), []);
  for (const title of ['Register {name}', 'Six months: spay or neuter and adult teeth', 'Heartworm tablet', 'Book the vet visit']) assert.ok(!isShotTask({ title }), title);
});

test('a family adds, changes and removes their own shots, never hers', async () => {
  const { env, her, fam, id, p, shots } = await setup();
  await her(`/portal/f/${id}/record`, { type: 'vaccine', given_on: ymd(Date.now() - 40 * DAY), name: 'DHPP, first round', notes: '' });
  const hers = shots()[0].id;
  assert.match(await text(fam('/family/records')), /id="shots"[\s\S]*DHPP, first round[\s\S]*Add a shot or deworming/);
  const sent = [['shots', 'rabies'], ['shots', 'deworming'], ['medicine', 'Panacur'], ['other', 'Rattlesnake'], ['given_on', today], ['notes', 'Parkway']];
  assert.equal((await fam('/family/shots', sent)).headers.get('location'), '/family/records#shots');
  assert.equal((await fam('/family/shots', sent)).status, 303, 'sent twice');
  assert.deepEqual(shots().slice(1).map((r) => [r.type, r.name, r.added_by]), [['vaccine', 'Rabies', 'family'], ['deworming', 'Panacur', 'family'], ['vaccine', 'Rattlesnake', 'family']]);
  // It answers nothing in the contract.
  assert.equal(p().proof_uploaded_at, null);
  const page = await text(fam('/family/records'));
  assert.equal(page.match(/Added by you/g).length, 3);
  assert.doesNotMatch(page, new RegExp(`shot=${hers}`));
  const screen = await text(her(`/portal/f/${id}`));
  assert.equal(screen.match(/added by the family/g).length, 3);
  const todayPage = await text(her(''));
  assert.match(todayPage, /Added to the shot list: Rabies</);
  // Changed and removed; hers and a wrong date refused, with what they typed kept.
  const mine = shots()[1].id;
  assert.match(await text(fam(`/family/records?shot=${mine}`)), /action="\/family\/shots\/change"[\s\S]*value="Rabies"/);
  assert.equal((await fam('/family/shots/change', { id: mine, type: 'vaccine', name: 'Rabies, 1 year', given_on: today, notes: '' })).status, 303);
  assert.equal(shots()[1].name, 'Rabies, 1 year');
  for (const path of ['change', 'remove']) assert.equal((await fam(`/family/shots/${path}`, { id: hers, type: 'vaccine', name: 'x', given_on: today })).status, 400);
  assert.equal(shots()[0].name, 'DHPP, first round');
  const bad = await fam('/family/shots', { other: 'Lyme two', given_on: ymd(Date.now() + 3 * DAY) });
  assert.equal(bad.status, 400);
  assert.match(await bad.text(), /<details open>[\s\S]*hasn&#39;t happened yet[\s\S]*value="Lyme two"/);
  assert.equal((await fam('/family/shots', { given_on: today })).status, 400);
  assert.equal((await fam('/family/shots', { shots: 'rabies', given_on: '2026-02-31' })).status, 400);
  assert.equal((await fam('/family/shots/remove', { id: mine })).status, 303);
  assert.equal(shots().length, 3);
  assert.match(await text(her('')), /Added to the shot list: Rattlesnake/);
  // After the puppy is no longer with them, nothing to add.
  env.DB.raw.prepare("UPDATE portal_placements SET life_status = 'rehomed'").run();
  assert.doesNotMatch(await text(fam('/family/records')), /Add a shot|shot=/);
  await fam('/family/shots', { shots: 'lyme', given_on: today });
  assert.equal(shots().length, 3);
});

for (const look of [null, 'forest']) {
  test(`marking a shot task done offers its shots, ticked (${look ?? 'classic'})`, async () => {
    const { fam, shots, task } = await setup({ look });
    const id = await task('14-week shots: DHPP and rabies');
    const plain = await task('Trim nails');
    const res = await fam('/family/step', { kind: 'task', id, done: '1', back: 'home' });
    assert.equal(res.headers.get('location'), `/family/timeline?shots=${id}#t-${id}`);
    const page = await text(fam(`/family/timeline?shots=${id}`));
    assert.match(page, /value="dhpp" checked/); assert.match(page, /value="rabies" checked/); assert.match(page, /value="lepto">/); assert.match(page, /Not now/);
    assert.equal(shots().length, 0, 'offered, not added');
    const bad = await fam('/family/shots', { task: id, given_on: today });
    assert.equal(bad.status, 400);
    assert.match(await bad.text(), /Tick what was given/);
    const ok = await fam('/family/shots', [['task', id], ['shots', 'dhpp'], ['shots', 'rabies'], ['given_on', today]]);
    assert.equal(ok.headers.get('location'), `/family/timeline?added=${id}#t-${id}`);
    assert.match(await text(fam(`/family/timeline?added=${id}`)), /<b>Added\.<\/b>/);
    assert.equal(shots().length, 2);
    assert.match(await text(fam('/family/records')), /Rabies<br><span class="small muted">Added by you/);
    // Undone, or another kind of task: nothing offered.
    assert.equal((await fam('/family/step', { kind: 'task', id, done: '0', back: 'timeline' })).headers.get('location'), `/family/timeline#t-${id}`);
    assert.equal((await fam('/family/step', { kind: 'task', id: plain, done: '1', back: 'timeline' })).headers.get('location'), `/family/timeline#t-${plain}`);
    assert.doesNotMatch(await text(fam(`/family/timeline?shots=${plain}`)), /What was given/);
  });
}

test('a missed vet visit leaves Needs you after its days, or a record declined later', () => {
  const p = { picked_up_at: '2026-12-20T13:30:00Z', pickup_state: 'confirmed', vet_deadline_at: '2026-12-23T13:30:00Z' };
  assert.ok(vetNeedsHer(p, '2026-12-23T12:00:00Z'), 'not booked, nearly out of time');
  assert.ok(vetNeedsHer(p, '2026-12-30T13:29:00Z')); assert.ok(vetListed(p, '2026-12-30T13:29:00Z'));
  assert.ok(!vetNeedsHer(p, '2026-12-30T13:30:00Z')); assert.ok(!vetListed(p, '2026-12-30T13:30:00Z'));
  assert.equal(vetStatus(p, '2027-02-01T00:00:00Z').key, 'missed');
  assert.ok(vetNeedsHer(p, '2027-01-02T00:00:00Z', { ...PORTAL_TIMING, vet_chase_days: 14 }));
  const declined = { ...p, proof_uploaded_at: '2026-12-22T00:00:00Z', proof_declined_at: '2026-12-28T00:00:00Z' };
  assert.ok(vetNeedsHer(declined, '2027-01-03T23:00:00Z')); assert.ok(!vetNeedsHer(declined, '2027-01-04T00:00:00Z'));
  // A record to review stays listed; an accepted one goes with the days.
  assert.ok(vetListed({ ...p, proof_uploaded_at: '2026-12-22T00:00:00Z' }, '2027-03-01T00:00:00Z'));
  assert.ok(vetListed({ ...p, proof_uploaded_at: 'x', proof_accepted_at: 'x' }, '2026-12-25T00:00:00Z'));
  assert.ok(!vetListed({ ...p, proof_uploaded_at: 'x', proof_accepted_at: 'x' }, '2027-01-05T00:00:00Z'));
  assert.deepEqual(vetSettleChoices(p, '2026-12-22T00:00:00Z'), []);
  assert.deepEqual(vetSettleChoices({ ...declined, proof_declined_at: '2026-12-22T01:00:00Z' }, '2026-12-22T02:00:00Z'), ['went']);
});

test('she closes a missed vet visit, takes it back, and a later record brings it up again', async () => {
  const { her, fam, id, p, env } = await setup({ homeDays: 5 });
  const listed = async () => /id="vet-visits"[\s\S]*?Opal[\s\S]*?id="activity"/.test(await text(her('')));
  assert.match(await text(her('')), /Opal: vet visit missed/); assert.ok(await listed());
  const before = await text(fam('/family/vet'));
  assert.match(await text(her(`/portal/f/${id}`)), /They went[\s\S]*Close as missed/);
  assert.equal((await her(`/portal/f/${id}/vet-went`, {})).status, 303);
  assert.equal(p().vet_settled, 'went');
  assert.doesNotMatch(await text(her('')), /Opal: vet visit/); assert.ok(!(await listed()));
  const screen = await text(her(`/portal/f/${id}`));
  assert.match(screen, /Went, no record/); assert.match(screen, /Vet visit closed: Went, no record/); assert.doesNotMatch(screen, /They went/);
  assert.equal(await text(fam('/family/vet')), before, 'the family sees no change');
  assert.equal((await her(`/portal/f/${id}/vet-missed`, {})).status, 400);
  await her(`/portal/f/${id}/vet-reopen`, {});
  assert.match(await text(her('')), /Opal: vet visit missed/);
  await her(`/portal/f/${id}/vet-missed`, {});
  assert.doesNotMatch(await text(her('')), /Opal: vet visit/);
  // A record after all.
  const f = new FormData();
  f.set('file', new Blob([new TextEncoder().encode('%PDF-1.4\n%%EOF')], { type: 'application/pdf' }), 'v.pdf');
  const cookie = cookieOf(await (async () => {
    await call(env, H, '/family/signin', { method: 'POST', body: form({ email: 'sam@example.com' }), headers: { origin: `https://${H}` } });
    return call(env, H, '/family/signin/verify', { method: 'POST', body: form({ email: 'sam@example.com', code: code(env) }), headers: { origin: `https://${H}` } });
  })());
  assert.equal((await call(env, H, '/family/vet/proof', { method: 'POST', body: f, headers: { cookie, origin: `https://${H}` } })).status, 303);
  assert.equal(p().vet_settled, null);
  assert.ok(await listed());
  await her(`/portal/f/${id}/decline`, {});
  assert.match(await text(her('')), /Opal: vet visit record declined<\/b><span>Deadline was/);
  // A corrected pickup that puts the deadline ahead again starts a closed visit over.
  await her(`/portal/f/${id}/vet-missed`, {});
  await her(`/portal/f/${id}/picked-up`, { day: ymd(Date.now() - DAY), time: '10:00' });
  assert.equal(p().vet_settled, null);
});
