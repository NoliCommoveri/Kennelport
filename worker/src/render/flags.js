// Flags on a dog's card (the owner, 2027-01-01): an imported dog has its country's; an
// import-descended one has a flag cut corner to corner, half the imported ancestor's
// country and half its own. Countries are names, as KennelOS and the editor write them
// (public/_kp/m/editor.js COUNTRIES; any other can be typed), so a name is looked up here,
// with the other ways people write it. A country not here has no flag.
//
// The pictures are public/_kp/t/ak/flags/<code>.webp, 288 by 216, made from flag-icons
// (MIT, github.com/lipis/flag-icons). To add a country, add its picture and its line.
import { ASSET_VERSION } from './version.js';
import { norm, originOf } from '../content/fields.js';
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

// At most this many flags on a card: a dog with imported ancestors from two countries
// has one for each, the nearest ancestor's first.
export const FLAGS_MAX = 2;
const pic = (code, cls = '') => `<img${cls ? ` class="${cls}"` : ''} src="/_kp/t/ak/flags/${code}.webp?v=${ASSET_VERSION}" alt="" width="72" height="54" loading="lazy">`;

// A dog's flags, or ''. `label`: its Origin in words, for someone who can't see them.
// The half that's its own is its country of origin, else the breeder's country; with
// neither known there's no split flag, as a whole one would say the dog was imported.
// A dog that lives abroad and was never imported has none.
export function dogFlags(d, rc, label) {
  const o = originOf(d, rc);
  if (!o || o.kind === 'foreign') return '';
  const codes = [...new Set(o.countries.map(flagOf).filter(Boolean))];
  let flags = codes.map((c) => `<span class="flag">${pic(c)}</span>`);
  if (o.kind === 'ancestry') {
    const own = flagOf(d.country_of_origin) ?? flagOf(rc.homeCountry);
    flags = own ? codes.filter((c) => c !== own).map((c) => `<span class="flag split">${pic(own)}${pic(c, 'from')}</span>`) : [];
  }
  return flags.length ? `<span class="flags" role="img" aria-label="${esc(label)}">${flags.slice(0, FLAGS_MAX).join('')}</span>` : '';
}
