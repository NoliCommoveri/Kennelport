// The shots and deworming a family adds to their puppy's records (the owner, 2026-12-31),
// from Records or when they mark a shot task done on the Timeline. They sit in the same
// list as the breeder's and KennelOS's (portal_health_records), marked added_by 'family':
// the family can change or remove those, never the others. Adding one never answers the
// contract's vet visit: only the uploaded record does. The box: family/shots.js.
import { PortalError, RECORD_TYPES, historyStatements } from './store.js';

// The ones with a tick box: the name put in the record, and the words a task's title or
// line may use for it (hers are free text).
export const SHOTS = Object.freeze([
  { key: 'dhpp', type: 'vaccine', name: 'Distemper-parvo (DHPP)', re: /distemper|\bparvo|\bd(h|a|a2)l?p{1,2}[iv]?\b|\b5[- ]in[- ]1\b/i },
  { key: 'rabies', type: 'vaccine', name: 'Rabies', re: /\brabies\b/i },
  { key: 'lepto', type: 'vaccine', name: 'Leptospirosis', re: /\blepto/i },
  { key: 'bordetella', type: 'vaccine', name: 'Bordetella (kennel cough)', re: /\bbordetella\b|kennel cough/i },
  { key: 'lyme', type: 'vaccine', name: 'Lyme', re: /\blyme\b/i },
  { key: 'flu', type: 'vaccine', name: 'Canine influenza', re: /\binfluenza\b|\b(dog|canine) flu\b/i },
  { key: 'deworming', type: 'deworming', name: 'Deworming', re: /\bde-?worm/i },
]);
const SHOT_WORD = /\bshots?\b|\bvaccin|\bboosters?\b|\bimmuni[sz]/i;
// "Ask your vet about lepto", "lepto if Opal has it": talked about, not given.
const MAYBE = /\b(if|ask|or|unless|optional|might|wasn't|isn't)\b/i;

const named = (words) => {
  const sure = String(words ?? '').split(/[.,;:!?]+/).filter((x) => !MAYBE.test(x));
  return SHOTS.filter((s) => sure.some((x) => s.re.test(x))).map((s) => s.key);
};

// Whether a timeline task is about shots or deworming, by its title.
export const isShotTask = (t) => SHOT_WORD.test(t?.title ?? '') || SHOTS.some((s) => s.re.test(t?.title ?? ''));
// The shots a task names, to tick for them: its title's, else its line's.
export function shotsNamed(t) {
  const title = named(t?.title);
  return title.length ? title : named(t?.body);
}

const MAX_THEIRS = 200;
const line = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max) || null;
const label = (r) => `${RECORD_TYPES[r.type]}: ${r.name}, ${r.given_on}`;

function dayGiven(v, today) {
  const d = String(v ?? '');
  const at = /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T12:00:00Z`) : null;
  if (!at || Number.isNaN(at.getTime()) || at.toISOString().slice(0, 10) !== d || d < '2000-01-01') throw new PortalError('Give the date it was given.');
  if (d > today) throw new PortalError('That date hasn\'t happened yet. Add it once it\'s been given.');
  return d;
}

const same = (a, b) => a.type === b.type && a.given_on === b.given_on && a.name.trim().toLowerCase() === b.name.trim().toLowerCase();

// Everything ticked or typed, given on one day. One already on the list for that day
// isn't added twice (a form sent again).
export async function addShots(env, siteId, placementId, { shots = [], other, medicine, given_on, notes }, today) {
  const picked = SHOTS.filter((s) => shots.includes(s.key)).map((s) => ({ type: s.type, name: s.key === 'deworming' ? line(medicine, 120) ?? s.name : s.name }));
  // A medicine typed with Deworming left unticked is still a deworming.
  if (!shots.includes('deworming') && line(medicine, 120)) picked.push({ type: 'deworming', name: line(medicine, 120) });
  if (line(other, 120)) picked.push({ type: 'vaccine', name: line(other, 120) });
  if (!picked.length) throw new PortalError('Tick what was given, or type it in.');
  const day = dayGiven(given_on, today);
  const { results: have } = await env.DB.prepare('SELECT type, name, given_on, added_by FROM portal_health_records WHERE site_id = ? AND placement_id = ?').bind(siteId, placementId).all();
  const fresh = [];
  for (const x of picked.map((r) => ({ ...r, given_on: day }))) if (![...have, ...fresh].some((h) => same(h, x))) fresh.push(x);
  if (have.filter((h) => h.added_by === 'family').length + fresh.length > MAX_THEIRS) throw new PortalError('There\'s no room for more. Remove one you don\'t need first.');
  const at = new Date().toISOString();
  if (fresh.length) {
    await env.DB.batch(fresh.flatMap((r) => [
      env.DB.prepare("INSERT INTO portal_health_records (id, site_id, placement_id, type, given_on, name, notes, added_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'family', ?)")
        .bind(crypto.randomUUID(), siteId, placementId, r.type, r.given_on, r.name, line(notes, 400), at),
      ...historyStatements(env, siteId, 'portal_placements', placementId, { health_record: [null, label(r)] }, 'family', at),
    ]));
  }
  return fresh.length;
}

// One of theirs, or an error: never hers or KennelOS's.
async function theirs(env, siteId, placementId, id) {
  const r = await env.DB.prepare("SELECT * FROM portal_health_records WHERE id = ? AND site_id = ? AND placement_id = ? AND added_by = 'family'").bind(String(id ?? ''), siteId, placementId).first();
  if (!r) throw new PortalError('That one isn\'t here any more, or isn\'t yours to change.');
  return r;
}

export async function changeShot(env, siteId, placementId, id, input, today) {
  const r = await theirs(env, siteId, placementId, id);
  const type = input.type === 'deworming' ? 'deworming' : 'vaccine';
  const name = line(input.name, 120);
  if (!name) throw new PortalError('Say what was given.');
  const next = { type, name, given_on: dayGiven(input.given_on, today), notes: line(input.notes, 400) };
  await env.DB.batch([
    env.DB.prepare("UPDATE portal_health_records SET type = ?, name = ?, given_on = ?, notes = ? WHERE id = ? AND added_by = 'family'").bind(next.type, next.name, next.given_on, next.notes, r.id),
    ...(label(next) === label(r) ? [] : historyStatements(env, siteId, 'portal_placements', placementId, { health_record: [label(r), label(next)] }, 'family')),
  ]);
}

export async function removeShot(env, siteId, placementId, id) {
  const r = await theirs(env, siteId, placementId, id);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM portal_health_records WHERE id = ? AND added_by = 'family'").bind(r.id),
    ...historyStatements(env, siteId, 'portal_placements', placementId, { health_record: [label(r), null] }, 'family'),
  ]);
}
