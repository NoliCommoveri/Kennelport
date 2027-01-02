// "Where Juno's pedigree comes from": the countries behind a dog, as a ring (or a filled
// chart) and a row for each, in a pop-up (the owner, 2027-01-02). See breakdown opens it,
// beside Origin on a dog's page and on a card that shows its Origin; only for a dog with
// Show its pedigree on.
//
// It counts one generation: the furthest whole one (fullGenerations), each of its dogs an
// equal share, one there twice counted twice. Adding generations together would count the
// same ancestry again in each. It is an average from the pedigree, not DNA: no line may say
// a dog "is" a share of a country. Not shown where most of that generation's countries
// aren't known, or
// where all of them are the breeder's own.
//
// The pop-up is made by site.js ("Where a pedigree comes from") from the <template> beside
// the button; the colours are classes (site.css), as the site allows no inline styles.
import { escapeHtml as esc } from '../lib/html.js';
import { attr, rulesOf, snapCtx, word } from './parts.js';
import { FLAGS, countryKey, flagSrc } from './flags.js';
import { PEDIGREE_GENERATIONS, bornIn, pedigreeOf } from '../content/fields.js';
import { fullGenerations, hasPedigree } from './pages/pedigree.js';

// A country's colour (site.css .bd-c0 on) is the same for every dog. Any other country takes
// the first its chart isn't using; past them all they come round again.
const COLOURS = 8;
const COLOUR = { us: 0, hu: 1, rs: 2, pl: 3, ro: 4, ru: 5, gb: 6, ca: 7 };
const COUNT = ['', 'one', 'two', 'three', 'four', 'five'];

// What an ancestor is to the dog: Mother, Grandfather, Great-Grandmother.
export function relation(path) {
  const w = path.at(-1) === 'dam' ? 'mother' : 'father';
  const t = path.length === 1 ? w : `${'Great-'.repeat(path.length - 2)}Grand${w}`;
  return t[0].toUpperCase() + t.slice(1);
}

// { deep, total, list: [{ key, name, n, kin: [[relationship, how many]] }], also: [the same] },
// or null. `list` is the counted generation's countries, most dogs first, not known (key '')
// last; `kin` is a country's ancestors in every whole generation, nearest first, a mother
// before a father. `also`: countries nearer the dog that the counted generation doesn't have.
export function breakdownOf(snap, d) {
  if (!hasPedigree(snap, d)) return null;
  const rc = snapCtx(snap);
  const known = pedigreeOf(d, rc, PEDIGREE_GENERATIONS);
  const deep = fullGenerations(known);
  const by = new Map();
  for (const a of known) {
    if (a.path.length > deep) continue;
    const country = bornIn(a, rc), key = countryKey(country);
    if (!by.has(key)) by.set(key, { key, name: FLAGS[key]?.[0] ?? country ?? word(snap, 'breakdown_unknown'), n: 0, dogs: [] });
    const c = by.get(key);
    c.dogs.push(a.path);
    if (a.path.length === deep) c.n++;
  }
  // Nothing to tell where every one is from her own country.
  const home = countryKey(rc.homeCountry);
  if ([...by.keys()].every((k) => k === home)) return null;
  const total = 2 ** deep;
  if ((by.get('')?.n ?? 0) > total / 2) return null;
  const all = [...by.values()].map(({ dogs, ...c }) => {
    const kin = new Map();
    const order = (p) => p.length * 2 + (p.at(-1) === 'dam' ? 0 : 1);
    for (const p of dogs.sort((a, b) => order(a) - order(b))) kin.set(relation(p), (kin.get(relation(p)) ?? 0) + 1);
    return { ...c, kin: [...kin] };
  });
  return {
    deep, total,
    list: all.filter((c) => c.n).sort((a, b) => (a.key === '') - (b.key === '') || b.n - a.n || a.name.localeCompare(b.name)),
    also: all.filter((c) => !c.n && c.key),
  };
}

// A parent needs no number: there is only one of each.
const kinWords = ([r, n]) => (r === 'Mother' || r === 'Father' ? r : `${r} (${n})`);
const percent = (n, total) => `${+((n / total) * 100).toFixed(1)}%`;

function chart(b, colour, pie) {
  const at = (r, a) => `${(110 + r * Math.sin(a)).toFixed(2)} ${(110 - r * Math.cos(a)).toFixed(2)}`;
  const one = b.list.length === 1;
  let from = 0;
  const pieces = b.list.map((c) => {
    const a0 = from;
    const a1 = from += (c.n / b.total) * 2 * Math.PI;
    const big = a1 - a0 > Math.PI ? 1 : 0;
    const shape = one ? `<circle cx="110" cy="110" r="${pie ? 104 : 85}"`
      : pie ? `<path d="M110 110L${at(104, a0)}A104 104 0 ${big} 1 ${at(104, a1)}Z"`
        : `<path d="M${at(85, a0 + 1 / 85)}A85 85 0 ${big} 1 ${at(85, a1 - 1 / 85)}"`;
    // Where it is round the chart (radians), for the bubble a tap opens.
    return `${shape} class="${colour.get(c.key)}" data-bd-piece data-from="${a0.toFixed(4)}" data-to="${a1.toFixed(4)}" data-name="${attr(c.name)}" data-share="${percent(c.n, b.total)}" tabindex="0" role="button" aria-pressed="false" aria-label="${attr(`${c.name}, ${percent(c.n, b.total)}`)}"/>`;
  }).join('');
  const middle = b.deep === 1 ? 'parents' : `${COUNT[b.deep]} generations<br>back`;
  return `<div class="bd-ring${pie ? ' pie' : ''}"><svg viewBox="6 6 208 208" role="group" aria-label="${attr(b.list.map((c) => `${c.name} ${percent(c.n, b.total)}`).join(', '))}">${pieces}<line class="bd-lead" hidden/></svg>${pie ? '' : `<div><b>${b.total}</b><span>${middle}</span></div>`}<p class="bd-bub" aria-hidden="true" hidden><strong></strong><em></em></p></div>`;
}

// The button and what it opens; '' for a dog with none.
export function breakdownLink(snap, d) {
  const b = breakdownOf(snap, d);
  if (!b) return '';
  const colour = new Map(b.list.map((c) => [c.key, c.key === '' ? 'bd-none' : c.key in COLOUR ? `bd-c${COLOUR[c.key]}` : null]));
  const used = new Set(colour.values());
  let next = 0;
  for (const [key, cls] of colour) {
    if (cls) continue;
    const free = Array.from({ length: COLOURS }, (_, i) => `bd-c${i}`).find((c) => !used.has(c)) ?? `bd-c${next++ % COLOURS}`;
    used.add(free);
    colour.set(key, free);
  }
  const name = d.call_name;
  const rows = b.list.map((c) => `<details><summary><i class="${colour.get(c.key)}"></i>${FLAGS[c.key] ? `<img src="${flagSrc(c.key)}" alt="" width="32" height="24">` : `<span class="q">${c.key ? '' : '?'}</span>`}<span>${esc(c.name)} <small>${c.n} of ${b.total}</small></span><b>${percent(c.n, b.total)}</b></summary><ul>${c.kin.map((k) => `<li>${kinWords(k)}</li>`).join('')}</ul></details>`).join('');
  const also = b.also.map((c) => `${c.name}: ${c.kin.map(kinWords).join(', ')}`).join('; ');
  const based = b.deep === 1 ? word(snap, 'breakdown_parents', { name }) : word(snap, 'breakdown_based', { name, count: b.total, generations: COUNT[b.deep] });
  const pie = rulesOf(snap).dogs?.breakdown_chart === 'pie';
  return `<button type="button" class="seebd" data-bd aria-haspopup="dialog" aria-label="${attr(`${word(snap, 'breakdown_link')}: ${name}`)}">${esc(word(snap, 'breakdown_link'))}</button><template><h3 id="bd-title">${esc(word(snap, 'breakdown_heading', { name }))}</h3><div class="bd-in">${chart(b, colour, pie)}<div>${rows}${also ? `<p class="bd-also"><b>${esc(word(snap, 'breakdown_also'))}</b> ${esc(also)}</p>` : ''}<p class="bd-based">${esc(based)}</p></div></div></template>`;
}
