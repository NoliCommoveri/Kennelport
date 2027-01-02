// The flag on a dog's card: one at most, showing where its parents were born (the owner,
// 2027-01-02; dogFlags below). Where the dog or its parents live now, or whether the dog was
// imported, doesn't change it. Countries are names, as KennelOS and the editor write them
// (public/_kp/m/editor.js COUNTRIES; any other can be typed), so a name is looked up here,
// with the other ways people write it. A country not here has no flag.
//
// The pictures are public/_kp/t/ak/flags/<code>.webp, 288 by 216, made from flag-icons
// (MIT, github.com/lipis/flag-icons). To add a country, add its picture and its line.
import { ASSET_VERSION } from './version.js';
import { bornIn, importedFrom, norm, pedigreeOf } from '../content/fields.js';
import { escapeHtml as esc } from '../lib/html.js';

export const FLAGS = Object.freeze({
  al: ['Albania'], ar: ['Argentina'], au: ['Australia'], at: ['Austria'], by: ['Belarus'], be: ['Belgium'],
  ba: ['Bosnia and Herzegovina', 'Bosnia-Herzegovina', 'Bosnia'], br: ['Brazil'], bg: ['Bulgaria'], ca: ['Canada'], cl: ['Chile'], cn: ['China'],
  co: ['Colombia'], hr: ['Croatia'], cy: ['Cyprus'], cz: ['Czech Republic', 'Czechia'], dk: ['Denmark'], ee: ['Estonia'],
  fi: ['Finland'], fr: ['France'], ge: ['Georgia'], de: ['Germany'], gr: ['Greece'], hu: ['Hungary'], is: ['Iceland'],
  in: ['India'], ie: ['Ireland', 'Republic of Ireland'], il: ['Israel'], it: ['Italy'], jp: ['Japan'], kz: ['Kazakhstan'],
  lv: ['Latvia'], lt: ['Lithuania'], lu: ['Luxembourg'], mt: ['Malta'], mx: ['Mexico'], md: ['Moldova'], me: ['Montenegro'],
  nl: ['Netherlands', 'The Netherlands', 'Holland'], nz: ['New Zealand'], mk: ['North Macedonia', 'Macedonia'], no: ['Norway'],
  pe: ['Peru'], ph: ['Philippines', 'The Philippines'], pl: ['Poland'], pt: ['Portugal'], pr: ['Puerto Rico'], ro: ['Romania'],
  ru: ['Russia', 'Russian Federation'], rs: ['Serbia'], sk: ['Slovakia'], si: ['Slovenia'], za: ['South Africa'],
  kr: ['South Korea', 'Korea'], es: ['Spain'], se: ['Sweden'], ch: ['Switzerland'], tw: ['Taiwan'], th: ['Thailand'],
  tr: ['Turkey', 'Türkiye'], ua: ['Ukraine'], gb: ['United Kingdom', 'UK', 'U.K.', 'Great Britain', 'Britain'],
  'gb-eng': ['England'], 'gb-sct': ['Scotland'], 'gb-wls': ['Wales'],
  us: ['United States', 'United States of America', 'The United States', 'USA', 'U.S.A.', 'US', 'U.S.', 'America'], uy: ['Uruguay'],
});
const CODE = new Map(Object.entries(FLAGS).flatMap(([code, names]) => names.map((n) => [norm(n), code])));
export const flagOf = (country) => CODE.get(norm(country)) ?? null;

// Whether a tag says what the flag does: one by rule, on for an import or an
// import-descended dog, whatever its words.
const ORIGIN_FIELDS = ['import', 'import_descended'];
export const originTag = (tags, id) => Boolean(tags?.rules.find((t) => t.id === id)?.where.some((c) => ORIGIN_FIELDS.includes(c.field) && c.op === 'yes'));

// One country, however it is written: its code, or for one with no flag here its name.
export const countryKey = (country) => flagOf(country) ?? norm(country);
export const flagSrc = (code) => `/_kp/t/ak/flags/${code}.webp?v=${ASSET_VERSION}`;
const pic = (code, cls = '') => `<img${cls ? ` class="${cls}"` : ''} src="${flagSrc(code)}" alt="" width="72" height="54" loading="lazy">`;
const show = (inner, label, split = false) => `<span class="flags" role="img" aria-label="${esc(label)}"><span class="flag${split ? ' split' : ''}">${inner}</span></span>`;

// A dog's flag, or ''. `label`: its Origin in words.
//   both parents born here: none (its tag and its breakdown tell of anything further back);
//   both in the same other country: that flag, whole;
//   in two countries: one flag in halves, the father's on the left, the mother's the right.
// A parent's country not known: an import has the flag it came from, any other dog none. A
// country with no picture here can't be drawn, so neither can its half.
export function dogFlags(d, rc, label) {
  const parents = pedigreeOf(d, rc, 1);
  const [father, mother] = ['sire', 'dam'].map((role) => {
    const p = parents.find((a) => a.path[0] === role);
    return p ? bornIn(p, rc) : null;
  });
  if (!father || !mother) {
    const code = d.imported ? flagOf(importedFrom(d, rc)) : null;
    return code ? show(pic(code), label) : '';
  }
  const [f, m] = [father, mother].map(countryKey);
  const home = countryKey(rc.homeCountry);
  // With no country set for the breeder, only an imported parent is surely from abroad.
  if (f === m && (home ? f === home : !parents.some((p) => p.imported))) return '';
  if (!FLAGS[f] || !FLAGS[m]) return '';
  return f === m ? show(pic(f), `Both parents: ${FLAGS[f][0]}`) : show(`${pic(m)}${pic(f, 'from')}`, `Father: ${FLAGS[f][0]}. Mother: ${FLAGS[m][0]}`, true);
}
