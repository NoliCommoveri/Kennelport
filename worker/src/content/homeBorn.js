// Dogs in her pedigrees with no country of origin, confirmed all at once as born in the
// breeder's own country (the owner, 2027-01-02). KennelOS has no country on a dog from
// here, only on one from abroad, so a blank usually means "here", but it can also mean
// nobody knows: she says which, with one button (manage/screens/countries.js).
//
// What she confirmed is kept as the ancestors' KennelOS ids with the country they were
// confirmed as (sites.home_born), so a dog a later pedigree brings is asked about, never
// assumed, and a country KennelOS sends later wins. publish.js fills them in; everything
// that reads a pedigree (flags, See breakdown, its page, conditions) then has them.
//
// Left out of the button: an import, and a dog in another country's registry. An American
// kennel's blanks hold both AKC dogs and ones in Hungarian books whose country was never said.
import { countryKey } from '../render/flags.js';

const json = (t) => { try { return JSON.parse(t ?? 'null'); } catch { return null; } };
const US_REGISTRY = /^(akc|ukc|american kennel club\b.*|united kennel club\b.*)$/i;
function abroadRegistry(registry, country) {
  const r = String(registry ?? '').trim();
  if (!r) return false;
  return US_REGISTRY.test(r) !== (countryKey(country) === 'us');
}

// The dog on file each KennelOS id is.
export function byKennelosId(dogs) {
  const by = new Map();
  for (const d of dogs) for (const k of [d.kennelos_ancestor_id, d.kennelos_id]) if (k) by.set(k, d);
  return by;
}
// Whether an ancestor's country is blank. `rec`: its own dog record, which may say; one of
// her own dogs on the site with none written was born here already (fields.js bornIn).
const isBlank = (a, rec) => Boolean(a.id) && !a.country_of_origin && !a.imported
  && !(rec && (rec.country_of_origin || rec.imported || (!rec.outside && rec.show_on_site && !rec.hidden_by_kennelos)));

// The ids confirmed for the country she has now.
export function confirmedIds(site) {
  const h = json(site.home_born);
  return new Set(site.country && h && countryKey(h.country) === countryKey(site.country) ? h.ids : []);
}
// For publish.js: an ancestor's country, hers where she confirmed it.
export function homeBornFill(site, dogs) {
  const ids = confirmedIds(site), by = byKennelosId(dogs);
  return (a) => (ids.has(a.id) && isBlank(a, by.get(a.id)) ? { country_of_origin: site.country } : {});
}

// { country, ask, abroad, confirmed }: the blanks the button confirms, those it leaves out
// for their registry, and those already confirmed, each once: [{ id, name, registry, of }]. `of`: her dogs it is an ancestor of.
export async function homeBornLists(env, siteId) {
  const [s, d] = await env.DB.batch([
    env.DB.prepare('SELECT country, home_born FROM sites WHERE id = ?').bind(siteId),
    env.DB.prepare('SELECT call_name, kennelos_id, kennelos_ancestor_id, country_of_origin, imported, outside, show_on_site, hidden_by_kennelos, ancestors FROM dogs WHERE site_id = ? ORDER BY sort, call_name').bind(siteId),
  ]);
  const site = s.results[0], dogs = d.results;
  const out = { country: site?.country ?? '', ask: [], abroad: [], confirmed: [] };
  if (!out.country) return out;
  const done = confirmedIds(site), by = byKennelosId(dogs), seen = new Map();
  for (const dog of dogs) {
    if (!dog.show_on_site || dog.hidden_by_kennelos) continue;
    for (const a of json(dog.ancestors) ?? []) {
      if (!isBlank(a, by.get(a.id))) continue;
      const had = seen.get(a.id);
      if (had) { if (!had.of.includes(dog.call_name)) had.of.push(dog.call_name); continue; }
      const row = { id: a.id, name: a.registered_name ?? a.call_name, registry: a.registry ?? '', of: [dog.call_name] };
      seen.set(a.id, row);
      out[done.has(a.id) ? 'confirmed' : abroadRegistry(a.registry, out.country) ? 'abroad' : 'ask'].push(row);
    }
  }
  for (const k of ['ask', 'abroad', 'confirmed']) out[k].sort((x, y) => x.name.localeCompare(y.name));
  return out;
}

const save = (env, siteId, value) => env.DB.prepare('UPDATE sites SET home_born = ?, draft_changed_at = ? WHERE id = ?').bind(value, new Date().toISOString(), siteId).run();
// Confirms the blanks among `ids` (the ones her screen listed). → how many.
export async function confirmHomeBorn(env, siteId, ids) {
  const { country, ask, confirmed } = await homeBornLists(env, siteId);
  const shown = new Set(ids);
  const add = ask.filter((a) => shown.has(a.id));
  if (add.length) await save(env, siteId, JSON.stringify({ country, ids: [...confirmed, ...add].map((a) => a.id) }));
  return add.length;
}
export const undoHomeBorn = (env, siteId) => save(env, siteId, null);
