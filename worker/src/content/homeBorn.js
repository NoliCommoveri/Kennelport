// Dogs in her pedigrees with no country of origin, confirmed all at once as born in the
// breeder's own country (the owner, 2027-01-02). KennelOS has no country on a dog from
// here, only on one from abroad, so a blank usually means "here", but it can also mean
// nobody knows: she says which, with one button (manage/screens/countries.js).
//
// What she confirmed is kept as the ancestors' KennelOS ids with the country they were
// confirmed as (sites.home_born: { country, ids, others: { id: country } }), so a dog a later pedigree brings is asked about, never
// assumed, and a country KennelOS sends later wins. publish.js fills them in; everything
// that reads a pedigree (flags, See breakdown, its page, conditions) then has them.
//
// Left out of the button: an import, and a dog in another country's registry. An American
// kennel's blanks hold both AKC dogs and ones in Hungarian books whose country was never said.
// Those are grouped by the country their registry suggests (SUGGESTED), for her to check and
// confirm a group at a time; `others` keeps them.
import { FLAGS, countryKey, flagOf } from '../render/flags.js';

const json = (t) => { try { return JSON.parse(t ?? 'null'); } catch { return null; } };
const US_REGISTRY = /^(akc|ukc|american kennel club\b.*|united kennel club\b.*)$/i;
function abroadRegistry(registry, country) {
  const r = String(registry ?? '').trim();
  if (!r) return false;
  return US_REGISTRY.test(r) !== (countryKey(country) === 'us');
}

// The country a registry suggests. Only ones sure enough to offer: CKC (Canadian or the American
// Continental) and HKSZ (perhaps Croatia's) are left for her to fill in. KennelOS already sends the
// country for every registry it knows, so this is the rest.
const SUGGESTED = { kcr: 'United Kingdom', kcsb: 'United Kingdom', tkb: 'United Kingdom', meo: 'Hungary', fkk: 'Finland', ccc: 'Colombia' };
const suggested = (registry) => (US_REGISTRY.test(registry.trim()) ? 'United States' : SUGGESTED[registry.trim().toLowerCase()] ?? '');
export const COUNTRIES = Object.values(FLAGS).map((n) => n[0]).sort((a, b) => a.localeCompare(b));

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

// What is confirmed: Map id → country. Ones confirmed as her own country count only while
// it's still her country.
function confirmedOf(site) {
  const h = json(site?.home_born);
  const own = site?.country && h && countryKey(h.country) === countryKey(site.country) ? h.ids ?? [] : [];
  return new Map([...Object.entries(h?.others ?? {}), ...own.map((id) => [id, site.country])]);
}
// For publish.js: an ancestor's country, where she confirmed it.
export function homeBornFill(site, dogs) {
  const done = confirmedOf(site), by = byKennelosId(dogs);
  return (a) => (done.has(a.id) && isBlank(a, by.get(a.id)) ? { country_of_origin: done.get(a.id) } : {});
}

// { country, ask, abroad, confirmed }. `ask`: the blanks the button confirms. `abroad`: those
// it leaves out for their registry, [{ country (suggested, or ''), registries, rows }].
// `confirmed`: [{ country, rows }]. A row, each dog once: { id, name, registry, of }, `of`
// her dogs it is an ancestor of.
export async function homeBornLists(env, siteId) {
  const [s, d] = await env.DB.batch([
    env.DB.prepare('SELECT country, home_born FROM sites WHERE id = ?').bind(siteId),
    env.DB.prepare('SELECT call_name, kennelos_id, kennelos_ancestor_id, country_of_origin, imported, outside, show_on_site, hidden_by_kennelos, ancestors FROM dogs WHERE site_id = ? ORDER BY sort, call_name').bind(siteId),
  ]);
  const site = s.results[0], dogs = d.results;
  const out = { country: site?.country ?? '', ask: [], abroad: [], confirmed: [] };
  if (!out.country) return out;
  const done = confirmedOf(site), by = byKennelosId(dogs), seen = new Map();
  for (const dog of dogs) {
    if (!dog.show_on_site || dog.hidden_by_kennelos) continue;
    for (const a of json(dog.ancestors) ?? []) {
      if (!isBlank(a, by.get(a.id))) continue;
      const had = seen.get(a.id);
      if (had) { if (!had.of.includes(dog.call_name)) had.of.push(dog.call_name); continue; }
      seen.set(a.id, { id: a.id, name: a.registered_name ?? a.call_name, registry: a.registry ?? '', of: [dog.call_name] });
    }
  }
  const abroad = new Map(), confirmed = new Map();
  const into = (map, key, country, row) => { if (!map.has(key)) map.set(key, { country, rows: [] }); map.get(key).rows.push(row); };
  for (const row of [...seen.values()].sort((x, y) => x.name.localeCompare(y.name))) {
    const as = done.get(row.id);
    if (as) into(confirmed, countryKey(as), as, row);
    else if (!abroadRegistry(row.registry, out.country)) out.ask.push(row);
    else { const c = suggested(row.registry); into(abroad, c || `?${row.registry.trim().toLowerCase()}`, c, row); }
  }
  const most = (map) => [...map.values()].sort((x, y) => y.rows.length - x.rows.length);
  // A group to fill in comes after the suggested ones.
  out.abroad = most(abroad).sort((x, y) => !x.country - !y.country).map((g) => ({ ...g, registries: [...new Set(g.rows.map((r) => r.registry))].sort() }));
  out.confirmed = most(confirmed);
  return out;
}

const stored = async (env, siteId) => {
  const site = await env.DB.prepare('SELECT country, home_born FROM sites WHERE id = ?').bind(siteId).first();
  return { site, done: confirmedOf(site) };
};
function save(env, siteId, site, done) {
  const own = (c) => countryKey(c) === countryKey(site.country);
  const value = done.size ? JSON.stringify({ country: site.country, ids: [...done].filter(([, c]) => own(c)).map(([id]) => id), others: Object.fromEntries([...done].filter(([, c]) => !own(c))) }) : null;
  return env.DB.prepare('UPDATE sites SET home_born = ?, draft_changed_at = ? WHERE id = ?').bind(value, new Date().toISOString(), siteId).run();
}
// Confirms the blanks among `ids` (the ones her screen listed): those the button covers as her
// own country, or with `country`, the foreign registries' ones as that. → how many.
export async function confirmHomeBorn(env, siteId, ids, country = null) {
  const lists = await homeBornLists(env, siteId);
  const shown = new Set(ids);
  const add = (country ? lists.abroad.flatMap((g) => g.rows) : lists.ask).filter((a) => shown.has(a.id));
  if (!add.length) return 0;
  const { site, done } = await stored(env, siteId);
  // One spelling a country: "UK" is United Kingdom.
  const as = country ? FLAGS[flagOf(country)]?.[0] ?? country : site.country;
  for (const a of add) done.set(a.id, as);
  await save(env, siteId, site, done);
  return add.length;
}
// Every dog confirmed as `country` is blank again.
export async function undoHomeBorn(env, siteId, country) {
  const { site, done } = await stored(env, siteId);
  for (const [id, c] of [...done]) if (countryKey(c) === countryKey(country)) done.delete(id);
  await save(env, siteId, site, done);
}
