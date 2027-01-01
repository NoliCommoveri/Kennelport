// A dog's pedigree page, /dogs/<dog>/pedigree (docs/plans/done/pedigree-page.md; its look:
// docs/reference/pedigree-mockup.html). Only for a dog with Show its pedigree on
// (dogs.show_pedigree) and both parents known. Only whole generations are drawn: a few
// dogs of the next one back read as missing information (the owner, 2027-01-01). The dog, then a column a generation, sire over
// dam, drawn as nested lists and lines in CSS (site.css "Pedigree"). Each box opens the
// pop-up with what its <template> holds (site.js "A pedigree"); a phone shows three
// generations, and the fourth and fifth on a tap. A dog with a title is highlighted, with
// a key under the chart (the owner, 2027-01-01).
import { escapeHtml as esc } from '../../lib/html.js';
import { attr, label, pagePath, sexWord, snapCtx, word } from '../parts.js';
import { PEDIGREE_GENERATIONS, pedigreeOf } from '../../content/fields.js';
import { isChampionship } from '../../content/champions.js';

// How many generations back every dog is known: both parents, then all four grandparents…
// Stops at the first with one missing.
export function fullGenerations(rows) {
  let g = 0;
  while (rows.filter((r) => r.path.length === g + 1).length === 2 ** (g + 1)) g++;
  return g;
}
export const hasPedigree = (snap, d) => Boolean(d.show_pedigree) && fullGenerations(pedigreeOf(d, snapCtx(snap), 1)) > 0;
export const pedigreePath = (d) => `/dogs/${d.slug}/pedigree`;
// The link on a card and a dog's page; '' for a dog with none to show.
export const pedigreeLink = (snap, d, cls = 'more') => (hasPedigree(snap, d)
  ? `<a class="${cls}" href="${attr(pedigreePath(d))}"${cls === 'more' ? ` aria-label="${attr(`${d.call_name}'s pedigree`)}"` : ''}>${esc(word(snap, 'pedigree_heading'))}</a>` : '');

// A registered name with its titles: championships in front, the rest after. One the
// name already has isn't said twice.
function titled(a) {
  const has = new Set(String(a.registered_name ?? '').toUpperCase().split(/[\s,]+/));
  const ts = a.titles.filter((t) => !String(t).toUpperCase().split(/\s+/).every((w) => has.has(w)));
  return [...ts.filter(isChampionship), a.registered_name, ...ts.filter((t) => !isChampionship(t))].filter(Boolean).join(' ');
}

const rowsOf = (a) => [
  ['Sex', a.sex && sexWord(a.sex)], ['Titles', a.titles.join(', ')], ['Country of origin', a.country_of_origin ?? a.import_country],
  ['Registry', a.registry], ['Registration #', a.registration_number],
].filter(([, x]) => x);

function box(a, cls) {
  const main = a.call_name || a.registered_name;
  const named = a.registered_name && a.registered_name !== main;
  const sub = named ? titled(a) : a.titles.join(' ');
  const info = `<h3 id="ped-name">${esc(main)}</h3>${named ? `<p class="reg">${esc(a.registered_name)}</p>` : ''}
    <dl class="kv">${rowsOf(a).map(([k, x]) => `<dt>${esc(k)}</dt><dd>${esc(x)}</dd>`).join('')}</dl>${a.dog ? `<a class="btn solid" href="/dogs/${attr(a.dog.slug)}">See profile</a>` : ''}`;
  return `<button type="button" class="ped-box ${cls}${a.titles.length ? ' titled' : ''}" data-ped aria-haspopup="dialog"><b>${esc(main)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</button><template>${info}</template>`;
}

export function pedigreePage(snap, ctx, slug) {
  const d = snap.dogs.find((x) => x.slug === slug);
  if (!d || !hasPedigree(snap, d)) return null;
  const known = pedigreeOf(d, snapCtx(snap), PEDIGREE_GENERATIONS);
  const deep = fullGenerations(known);
  const rows = known.filter((r) => r.path.length <= deep);
  const at = new Map(rows.map((r) => [r.path.join('.'), r]));
  const self = { ...d, dog: d, titles: d.title_rows?.length ? d.title_rows.map((t) => t.abbr) : String(d.titles ?? '').split(/[\s,;/]+/).filter(Boolean) };
  const node = (path) => {
    const role = path.at(-1);
    const a = path.length ? at.get(path.join('.')) : self;
    const sex = role ? (role === 'sire' ? 'male' : 'female') : d.sex;
    return `<li class="g${path.length}">${box({ ...a, sex }, sex === 'female' ? 'dam' : 'sire')}${path.length < deep ? `<ul>${node([...path, 'sire'])}${node([...path, 'dam'])}</ul>` : ''}</li>`;
  };
  const title = word(snap, 'pedigree_heading');
  // The key, where a highlighted dog is drawn. A phone draws neither the dog itself nor, until
  // the tap, the generations past the third (site.css .ped-key): no key for those alone.
  const titledAt = rows.filter((r) => r.titles.length).map((r) => r.path.length);
  const keyCls = titledAt.some((g) => g <= 3) ? '' : titledAt.length ? ' late' : self.titles.length ? ' self' : null;
  const key = word(snap, 'pedigree_key');
  return {
    title: `${d.call_name}: ${title}`, section: pagePath(snap, 'dogs'), description: `${d.call_name}, ${deep} generation${deep === 1 ? '' : 's'} back.`, image: d.photo_id,
    body: `<section class="section tight"><div class="wrap">
      <p class="breadcrumb"><a href="${attr(pagePath(snap, 'dogs'))}">${esc(label(snap, 'dogs'))}</a> / <a href="/dogs/${attr(d.slug)}">${esc(d.call_name)}</a></p>
      <div class="head ped-head"><span class="eyebrow">${esc(title)}</span><h1>${esc(d.call_name)}</h1>${d.registered_name ? `<p class="reg">${esc(d.registered_name)}</p>` : ''}</div>
      <div class="ped-wrap"><ul class="ped gens-${deep}">${node([])}</ul></div>
      ${deep > 3 ? `<p class="ped-more"><button type="button" class="btn line" data-ped-more>Show ${deep > 4 ? 'two more generations' : 'one more generation'}</button></p>` : ''}
      ${key && keyCls !== null ? `<p class="ped-key${keyCls}"><i aria-hidden="true"></i>${esc(key)}</p>` : ''}
    </div></section>
    <dialog class="ped-card" id="ped-card" aria-labelledby="ped-name"><button type="button" class="x" aria-label="Close">×</button><div data-ped-in></div></dialog>`,
  };
}
