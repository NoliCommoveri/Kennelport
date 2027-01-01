// What a bundle does to the site (plan 5.3). KennelOS's Update website posts one
// to api.kennelport.com/v1/bundle; it lands in the draft, all of it or none, and
// the answer is a summary and the addresses of the pages already published.
//
// The bundle (format 1). Every key is named here; any other is refused, so nothing
// KennelOS adds reaches the site until this list knows it (5.1's allow-list, from
// this side). Ids are KennelOS's own. Lists are capped (MAX).
//
//   { format: 1, bundle_id, kennel_id, waitlist_public_id?,
//     dogs: [{ id, call_name, registered_name, registry, sex, date_of_birth, color,
//              status: puppy | active_breeding | for_sale | retired_breeding | deceased,
//              disposition? (a puppy's: keeping | available | placed | health_hold | undecided),
//              died_on, titles: [..] (abbreviations, or with titles_detail
//              [{ abbr, organization, date }]), health: [{ id, test, result, normal, date, verify_url, type? }],
//              co_owned?, lives_away?, lives_with_kennel_id?, co_owner_kennel_ids?: [..],
//              imported?, import_country? (origin), country_of_origin? (origin_country), breed?, sire_id?, dam_id?,
//              ancestors?: [{ id, path ("sire", "sire.dam"…), call_name, registered_name, titles,
//                             imported?, import_country?, country_of_origin? }] (lineage),
//              outside?, owner_name?, owner_url? (outside_dogs) }],
//     litters: [{ id, pairing_id, heat_id, name, dam_id, sire_id, dam_name, sire_name,
//                 expected_on, born_on, ready_on, deposits_on, status?, prices: { price_female, … },
//                 puppies: [{ id, name, collar, sex, color, registration, registry,
//                             status: available | placed | staying | undecided | hidden,
//                             disposition? }] }],
//     pairings: [{ id, heat_id, dam_id, sire_id, dam_name, sire_name, planned_on, expected_on }],
//     heats: [{ id, dam_id, dam_name, month }],
//     extras?: [{ id, name, group, description, price_from, price_to }],
//     products?: [{ id, name, link_url, code, code_note, website?, transport?, account_type? }],
//     bag_items?: [{ id, name, cost, expense?, origin?, product_id? }] (bag_items),
//     steps?: [{ id, heading, body }],
//     partner_kennels?: [{ id, name, website }],
//     payment?: { application_fee?: {…}, deposit?: {…},
//                 methods?: [{ label, url?, note?, stages: [application_fee | deposit | payments | final_payment],
//                              key?, pays?: { payments?, final_payment?: [price | boarding | transport | extras] }, discount? (pay_charges) }] (pay_methods),
//                 notes?: { application_fee?, deposit?, payments?, final_payment? } (pay_charges) } }
//     (methods and notes replace the site's whole list only when their key comes, [] / {}
//     for none; a bundle without the key leaves them as they are)
//
// Only records she marked Show on website are in it (dogs, litters, pairings; an
// outside dog instead goes with the litters and pairings it's a parent of; a
// heat only for a dam with heats_online), with the statuses she set: KennelOS maps
// a puppy's disposition with isPupAvailable, and does the heat-to-pairing rules,
// so the site works nothing out (decision 30).
//
// Co-owned dogs (docs/plans/done/co-owned-dogs.md) come with partner_kennels: the
// kennels of a dog's co-owners that she ticked Name this kennel on my website in
// KennelOS, by public name and website only. A dog's four co-owned fields count
// only in a bundle that has the section; one without leaves them as they are.
//
// Records are matched by KennelOS id, only within one table: a puppy and a dog may
// share one, since a KennelOS puppy is a Dog. A litter's kind (litter, pairing,
// heat) is part of its match, and a litter that names its pairing (or a pairing or
// litter that names the heat it uses) takes over the website litter made from
// that one, with its photos and wording. Taking over, it becomes what a new one of
// its kind would be: the name, its web address and the planned-litter label follow
// the new kind, unless she has changed them on the website.
import { ApiError } from '../lib/http.js';
import { cleanValue, cleanPayMethods, cleanPayNotes, ContentError, slugify, PAYMENT_FIELDS, LITTER_PRICE_FIELDS } from '../content/model.js';
import { PUBLIC_ID } from '../feed.js';
import { loadSnapshot } from '../publish.js';
import { siteBase, siteFacts } from './link.js';
import { litterClockStatements } from './clock.js';
import { coOwnedRules } from '../content/records.js';
import { sharedBreed } from '../content/breeds.js';
import { DEFAULT_RULES, DOG_PLACES, PUP_DISPOSITIONS, ACCOUNT_TYPES, rulesFor, loadBuild } from '../content/rules.js';
import { sayer, everyWording, siteWording } from '../manage/wording.js';
import { suggestedButtonKey } from '../portal/bag.js';

// A litter's KennelOS statuses (litter_status): only live litters are sent.
export const LITTER_KOS_STATUSES = ['expected', 'whelped', 'weaning', 'ready'];

export const BUNDLE_FORMAT = 1;
// Room for every dog she may show with five full generations of ancestors.
export const MAX_BUNDLE_BYTES = 6 * 1024 * 1024;
export const MAX = { ancestors: 62, dogs: 200, litters: 100, puppies: 30, pairings: 50, heats: 50, health: 60, extras: 100, products: 50, bag_items: 50, steps: 20, titles: 20, partner_kennels: 50, co_owner_kennels: 10 };

// The optional sections this Worker takes. Each answer lists them (siteFacts), so
// KennelOS sends a new section only to a Worker that knows it, instead of having
// the whole bundle refused.
// 'heat_id': a pairing's and a litter's heat_id, the heat it uses.
// 'partner_kennels': the list, and the co-owned fields on each dog.
// 'transport': a product's website and transport flag (her KennelOS transport
// accounts, for the Getting your pup home page).
// 'disposition': a puppy-status dog's disposition (keeping, available…), for the
// owner's rule on which puppies go on the site (rules.landing pup_*).
// KennelOS's raw values (docs/plans/kennelos-contract.md Part C, step 4), each kept as
// sent for the site's rules and blocks:
// 'pup_disposition': a litter pup's disposition; its site status is then the owner's
// rule for it (rules.landing pupst_*), not KennelOS's word.
// 'litter_status': a litter's KennelOS status (expected, whelped, weaning, ready).
// 'health_detail': a health result's KennelOS test type.
// 'account_type': a product's KennelOS account type; where it goes is then the owner's
// rule for it (rules.landing acct_*), and a new one starts in that type's group.
// 'titles_detail': a dog's titles as { abbr, organization, date }, kept as rows
// (dog_titles); its titles line is their abbreviations, as before.
// Origin and lineage (step 6, C4 and C7):
// 'origin': on a dog and on each of its ancestors, imported and import_country, as
// she set them (the country only while Imported is ticked). Nothing worked out.
// 'lineage': on a dog, its breed, sire_id and dam_id (KennelOS ids) and its ancestors,
// up to four generations by role path, pedigree-only dogs included, by name only.
// Import-descended is worked out here from them (content/fields.js).
// 'origin_country': on a dog and on each ancestor, country_of_origin (a country name,
// or null), apart from Imported: for Foreign bloodlines (content/fields.js).
// 'bag_items': her go-home bag's items (docs/plans/portal-go-home-bag.md 4a): name,
// cost in dollars (12.5), expense (default yes with a cost), where it comes from and
// the product (a KennelOS Account id from products) it's tied to.
// 'pay_methods': payment.methods, her payment methods in her order, each once with the
// stages of a sale she takes it for (Website Contract C11); kept in pay_methods.
// 'pay_charges': on each of those methods its key (KennelOS's stable id for it),
// `pays`, the kinds of charge it may pay on the payments and the final payment, and
// `discount`, her payment-method discount's name on a method she discounts; and
// payment.notes, her words under each stage's choices (Website Contract C13); kept in
// pay_methods.method_key / pays and pay_notes. No amounts and no due dates.
// 'outside_dogs': dogs that aren't hers, sent while they're the sire or dam of a litter
// or pairing she shows: `outside`, and the owner's kennel and website where she names it.
// 'not_home': on a dog of hers, not_home_yet: bought and still with its breeder or a
// trainer. It leaves the Dogs page's own groups (dogs.not_home, migration 0053).
// 'registration_numbers': registration_number on a dog, and registry and
// registration_number on each ancestor. Only a pedigree page shows them.
// 'lineage_five': this Worker takes a fifth generation of ancestors (lineage), which only
// a pedigree page shows.
// 'registry_names': this Worker takes a registry up to 80 letters, a club's full name (30
// before).
export const SECTIONS = ['products', 'registry', 'heat_id', 'partner_kennels', 'transport', 'disposition', 'pup_disposition', 'litter_status', 'health_detail', 'account_type', 'titles_detail', 'origin', 'lineage', 'origin_country', 'bag_items', 'pay_methods', 'pay_charges', 'outside_dogs', 'not_home', 'registration_numbers', 'lineage_five', 'registry_names'];

// ---------- checking ----------

const S = (max, req = false) => ({ type: 'text', max, required: req });
const ML = (max) => ({ type: 'text', max, multiline: true });
const ID = { type: 'text', max: 80, required: true };
const REF = { type: 'text', max: 80 };
const DATE = { type: 'date' };
const INT = { type: 'int', min: 0, max: 100000 };
const ENUM = (values, req = false) => ({ type: 'enum', values, required: req });
const SEX = ENUM(['female', 'male'], true);

const SHAPES = {
  dog: { id: ID, call_name: S(40, true), registered_name: S(120), registry: S(80), sex: SEX, date_of_birth: DATE, color: S(40),
    status: ENUM(['puppy', 'active_breeding', 'for_sale', 'retired_breeding', 'deceased'], true), died_on: DATE,
    // A puppy's disposition, for the owner's rule on which go in Up and coming
    // (rules.landing pup_*). Text, not a fixed list: a disposition KennelOS adds
    // later reads as undecided rather than refusing the bundle.
    disposition: S(30),
    titles: { titles: true, list: 'title', max: MAX.titles }, health: { list: 'health', max: MAX.health },
    co_owned: { type: 'bool' }, lives_away: { type: 'bool' }, lives_with_kennel_id: REF, co_owner_kennel_ids: { type: 'list', max: MAX.co_owner_kennels, itemMax: 80 },
    // origin
    imported: { type: 'bool' }, import_country: S(60),
    // origin_country
    country_of_origin: S(60),
    // lineage
    breed: S(60), sire_id: REF, dam_id: REF, ancestors: { ancestors: true, max: MAX.ancestors },
    // outside_dogs
    outside: { type: 'bool' }, owner_name: S(80), owner_url: { type: 'url' },
    // not_home
    not_home_yet: { type: 'bool' },
    // registration_numbers
    registration_number: S(40) },
  // An ancestor in a dog's pedigree (lineage): by name only, whether or not it is a dog
  // KennelOS sends. Its path is its place: "sire", "dam", "sire.dam"…, four deep at most.
  ancestor: { id: REF, path: S(40, true), call_name: S(40), registered_name: S(120), titles: { titles: true, max: MAX.titles },
    registry: S(80), registration_number: S(40),
    imported: { type: 'bool' }, import_country: S(60), country_of_origin: S(60) },
  // A title with its organization and date (titles_detail).
  title: { abbr: S(30, true), organization: S(60), date: DATE },
  // A partner kennel: its public name and website, never a person.
  partner_kennel: { id: ID, name: S(80, true), website: { type: 'url' } },
  // type: KennelOS's test type (genetic_test, ofa_pennhip…). Text, not a fixed list,
  // as a disposition: one KennelOS adds later is kept, not refused.
  health: { id: ID, test: S(60, true), result: S(60, true), normal: { type: 'bool' }, date: DATE, verify_url: { type: 'url' }, type: S(30) },
  litter: { id: ID, pairing_id: REF, heat_id: REF, name: S(80), dam_id: REF, sire_id: REF, dam_name: S(60), sire_name: S(60),
    expected_on: DATE, born_on: DATE, ready_on: DATE, deposits_on: DATE, status: ENUM(LITTER_KOS_STATUSES),
    prices: { object: 'prices' }, puppies: { list: 'puppy', max: MAX.puppies } },
  prices: Object.fromEntries(LITTER_PRICE_FIELDS.map((k) => [k, INT])),
  puppy: { id: ID, name: S(40, true), collar: S(30), sex: SEX, color: S(40), registration: ENUM(['limited', 'full']), registry: S(80),
    status: ENUM(['available', 'placed', 'staying', 'undecided', 'hidden'], true),
    // Her disposition as she set it, null when none (pup_disposition section).
    disposition: S(30) },
  pairing: { id: ID, heat_id: REF, dam_id: REF, sire_id: REF, dam_name: S(60), sire_name: S(60), planned_on: DATE, expected_on: DATE },
  heat: { id: ID, dam_id: REF, dam_name: S(60), month: { type: 'month', required: true } },
  extra: { id: ID, name: S(80, true), group: S(40), description: ML(600), price_from: INT, price_to: INT },
  step: { id: ID, heading: S(80, true), body: ML(400) },
  // A Recommended product from one of her KennelOS Accounts she marked Show on
  // website: its referral link and code (meant to be handed out), never a login.
  // A transport account (flight nanny, ground transport) comes as one too, flagged
  // `transport`, with its website for the address under its badge.
  product: { id: ID, name: S(80, true), link_url: { type: 'url' }, code: S(40), code_note: S(120), website: { type: 'url' }, transport: { type: 'bool' },
    account_type: S(30) },
  // An item of her go-home bag, for the family portal (bag_items): cost to her in
  // dollars and cents, never shown to families.
  bag_item: { id: ID, name: S(80, true), cost: { type: 'money' }, expense: { type: 'bool' }, origin: S(120), product_id: REF },
  pay: Object.fromEntries(Object.entries(PAYMENT_FIELDS).filter(([k]) => k !== 'show_on_site' && k !== 'show_methods')),
};

const bad = (path, message) => new ApiError(400, 'bad_bundle', { path, message: `${path}: ${message}` });

function cleanShape(shape, obj, path) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw bad(path, 'must be an object');
  const fields = SHAPES[shape];
  for (const k of Object.keys(obj)) if (!(k in fields)) throw bad(`${path}.${k}`, 'not a field KennelPort takes');
  const out = {};
  // Which keys came (not enumerable, so it never lands): a section's key sent as null
  // ("none set") is told apart from one an older KennelOS doesn't send.
  Object.defineProperty(out, 'sent', { value: new Set(Object.keys(obj)), enumerable: false });
  for (const [k, f] of Object.entries(fields)) {
    if (f.titles) Object.assign(out, cleanTitles(obj[k] ?? [], `${path}.${k}`, f.max));
    else if (f.ancestors) out[k] = k in obj && obj[k] != null ? cleanAncestors(obj[k], `${path}.${k}`, f.max) : null;
    else if (f.list) out[k] = cleanList(f.list, obj[k] ?? [], `${path}.${k}`, f.max);
    else if (f.object) out[k] = obj[k] == null ? null : cleanShape(f.object, obj[k], `${path}.${k}`);
    else if (f.type === 'money') out[k] = cleanMoney(obj[k], `${path}.${k}`);
    else {
      try { out[k] = cleanValue(f, obj[k], `${path}.${k}`) ?? (f.type === 'list' ? [] : null); } catch (err) {
        if (err instanceof ContentError) throw bad(`${path}.${k}`, err.message.replace(/^[^:]*: /, ''));
        throw err;
      }
    }
  }
  return out;
}

// A sum of money in dollars (12.5, "12.50") → whole cents; null when not sent.
function cleanMoney(v, path) {
  if (v === undefined || v === null || v === '') return null;
  const n = typeof v === 'number' ? v : /^\d+(\.\d{1,2})?$/.test(String(v).trim()) ? Number(String(v).trim()) : NaN;
  if (!Number.isFinite(n) || n < 0 || n > 10000) throw bad(path, 'a sum of money from 0 to 10000');
  return Math.round(n * 100);
}

// A dog's titles: abbreviations (as before), or with titles_detail each one as
// { abbr, organization, date }. → { titles: [abbr…], title_rows: [{…}] | null }; null
// rows: an older KennelOS, whose titles leave a dog's rows as they are.
function cleanTitles(v, path, max) {
  if (!Array.isArray(v)) throw bad(path, 'must be a list');
  if (v.length > max) throw bad(path, `at most ${max}`);
  if (!v.some((x) => x && typeof x === 'object')) {
    return { titles: cleanValue({ type: 'list', max, itemMax: 30 }, v, path) ?? [], title_rows: null };
  }
  const rows = v.map((x, i) => cleanShape('title', x, `${path}[${i}]`));
  return { titles: rows.map((r) => r.abbr), title_rows: rows };
}

// A dog's ancestors (lineage): each once at its place, at most five generations back
// (the fifth from a KennelOS with lineage_five), named. → [{ path, id, call_name, registered_name, titles: [abbr…], imported,
// import_country }], nearest first; null when the key isn't sent (an older KennelOS).
export const ANCESTOR_PATH = /^(sire|dam)(\.(sire|dam)){0,4}$/;
function cleanAncestors(v, path, max) {
  if (!Array.isArray(v)) throw bad(path, 'must be a list');
  if (v.length > max) throw bad(path, `at most ${max}`);
  const seen = new Set();
  const rows = v.map((x, i) => {
    const a = cleanShape('ancestor', x, `${path}[${i}]`);
    if (!ANCESTOR_PATH.test(a.path)) throw bad(`${path}[${i}].path`, 'a place like sire, dam or sire.dam, five generations at most');
    if (seen.has(a.path)) throw bad(`${path}[${i}].path`, `"${a.path}" is sent twice`);
    if (!a.call_name && !a.registered_name) throw bad(`${path}[${i}]`, 'needs a call name or a registered name');
    seen.add(a.path);
    const origin = a.sent.has('imported') || a.sent.has('import_country');
    return {
      path: a.path, id: a.id, call_name: a.call_name, registered_name: a.registered_name, titles: a.titles,
      // Its origin, from a KennelOS that sends it (origin); null: not said.
      imported: origin ? Boolean(a.imported) : null, import_country: origin && a.imported ? a.import_country : null,
      // Where it's from, imported or not (origin_country).
      country_of_origin: a.country_of_origin ?? null,
      // Its registration (registration_numbers).
      ...(a.registry ? { registry: a.registry } : {}), ...(a.registration_number ? { registration_number: a.registration_number } : {}),
    };
  });
  const depth = (a) => a.path.split('.').length;
  return rows.sort((a, b) => depth(a) - depth(b));
}

function cleanList(shape, v, path, max) {
  if (!Array.isArray(v)) throw bad(path, 'must be a list');
  if (v.length > max) throw bad(path, `at most ${max}`);
  const rows = v.map((x, i) => cleanShape(shape, x, `${path}[${i}]`));
  const seen = new Set();
  for (const [i, r] of rows.entries()) {
    if (seen.has(r.id)) throw bad(`${path}[${i}].id`, `"${r.id}" is sent twice`);
    seen.add(r.id);
  }
  return rows;
}

const TOP = ['format', 'bundle_id', 'kennel_id', 'sent_at', 'waitlist_public_id', 'dogs', 'litters', 'pairings', 'heats', 'extras', 'products', 'bag_items', 'steps', 'payment', 'partner_kennels'];

// For the linked sample's coverage test (tests/fixtures/linked-sample).
export { SHAPES as BUNDLE_SHAPES, TOP as BUNDLE_TOP };

export function cleanBundle(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw bad('bundle', 'must be an object');
  if (body.format !== BUNDLE_FORMAT) {
    throw new ApiError(400, 'unknown_format', { message: 'This website can\'t read what KennelOS sent. Let KennelOS update itself (close and reopen it), then press Update website again.' });
  }
  for (const k of Object.keys(body)) if (!TOP.includes(k)) throw bad(k, 'not a section KennelPort takes');
  const id = String(body.bundle_id ?? '');
  if (!/^[\w-]{8,80}$/.test(id)) throw bad('bundle_id', 'missing');
  const out = {
    bundle_id: id,
    kennel_id: String(body.kennel_id ?? ''),
    waitlist_public_id: body.waitlist_public_id == null ? null : String(body.waitlist_public_id),
    dogs: cleanList('dog', body.dogs ?? [], 'dogs', MAX.dogs),
    litters: cleanList('litter', body.litters ?? [], 'litters', MAX.litters),
    pairings: cleanList('pairing', body.pairings ?? [], 'pairings', MAX.pairings),
    heats: cleanList('heat', body.heats ?? [], 'heats', MAX.heats),
    extras: 'extras' in body ? cleanList('extra', body.extras, 'extras', MAX.extras) : null,
    products: 'products' in body ? cleanList('product', body.products, 'products', MAX.products) : null,
    bag_items: 'bag_items' in body ? cleanList('bag_item', body.bag_items, 'bag_items', MAX.bag_items) : null,
    steps: 'steps' in body ? cleanList('step', body.steps, 'steps', MAX.steps) : null,
    partner_kennels: 'partner_kennels' in body ? cleanList('partner_kennel', body.partner_kennels, 'partner_kennels', MAX.partner_kennels) : null,
    payment: null,
    // Her payment methods (pay_methods): null when the bundle has no payment.methods
    // (a KennelOS build from before them, or one not asked for them), so the site's
    // list is left as it is; [] when the key came empty: she has none.
    pay_methods: null,
    // Her words per stage (pay_charges): null when payment.notes didn't come, {} for none.
    pay_notes: null,
  };
  // Titles as rows: a bundle with any dog's titles as { abbr, … } is from a KennelOS
  // that sends them so, and there a dog's empty list means none (its rows cleared).
  if (out.dogs.some((d) => d.title_rows)) for (const d of out.dogs) d.title_rows ??= [];
  // A dog names only kennels this bundle sends.
  if (out.partner_kennels) {
    const sent = new Set(out.partner_kennels.map((x) => x.id));
    out.dogs.forEach((d, i) => {
      for (const id of [d.lives_with_kennel_id, ...d.co_owner_kennel_ids].filter(Boolean)) {
        if (!sent.has(id)) throw bad(`dogs[${i}]`, `names kennel "${id}", which partner_kennels doesn't send`);
      }
    });
  }
  if (out.waitlist_public_id !== null && !PUBLIC_ID.test(out.waitlist_public_id)) throw bad('waitlist_public_id', 'not a KennelOS kennel id');
  if ('payment' in body && body.payment != null) {
    if (typeof body.payment !== 'object' || Array.isArray(body.payment)) throw bad('payment', 'must be an object');
    out.payment = {};
    for (const [k, v] of Object.entries(body.payment)) {
      if (k === 'methods' || k === 'notes') continue;
      if (!['application_fee', 'deposit'].includes(k)) throw bad(`payment.${k}`, 'not a kind of payment');
      if (v != null) out.payment[k] = cleanShape('pay', v, `payment.${k}`);
    }
    // Her payment methods (pay_methods), apart from the kinds: each once, with its stages.
    try {
      if ('methods' in body.payment) out.pay_methods = cleanPayMethods(body.payment.methods, 'payment.methods');
      if ('notes' in body.payment) out.pay_notes = cleanPayNotes(body.payment.notes, 'payment.notes');
    } catch (err) {
      if (err instanceof ContentError) throw bad(err.path, err.message.replace(/^[^:]*: /, ''));
      throw err;
    }
  }
  for (const x of out.extras ?? []) if (x.price_from != null && x.price_to != null && x.price_to < x.price_from) throw bad('extras', `${x.name}: highest price below the lowest`);
  return out;
}

// ---------- what KennelOS owns (plan 5.3, "Who owns which field") ----------
// Read-only in the manage app while linked, and replaced by each bundle. Stored
// fields are KennelOS's blanks included; derived ones (titles, health results,
// upcoming items) only overwrite when they have something.
export const OWNED = {
  dogs: ['call_name', 'registered_name', 'registry', 'sex', 'date_of_birth', 'color', 'status', 'upcoming', 'for_sale', 'died_on', 'titles', 'co_owned', 'lives_away', 'lives_with_kennel_id', 'co_owned_with_ids', 'not_home', 'registration_number'],
  partners: ['name', 'url'],
  litters: ['stage', 'dam_id', 'sire_id', 'dam_name', 'sire_name', 'born_on', 'ready_on', 'deposits_on', 'expected_label', 'kennelos_status'],
  puppies: ['name', 'collar', 'sex', 'color', 'status', 'registration', 'registry', 'disposition'],
  health: ['test', 'result', 'normal', 'date', 'verify_url', 'test_type'],
  extras: ['name', 'grp', 'description'],
  products: ['name', 'link_url', 'code', 'code_note', 'website_url', 'transport', 'account_type'],
  // Her go-home bag: KennelOS is where she sets these; her switch, order and button words stay hers.
  bag_items: ['name', 'cost_cents', 'expense', 'origin', 'product_id'],
  // Steps: none. KennelOS's wording only starts a step; her edits and order stay.
  steps: [],
};
export const OWNED_PRICES = { litters: LITTER_PRICE_FIELDS, extras: ['price_from', 'price_to'] };
// A dog's origin and lineage are KennelOS's only once it sends them (step 6): its
// origin with the origin section (kennelos_origin); its breed with lineage; a parent
// with lineage that names it (an ancestor at "sire" or "dam"). A parent KennelOS
// doesn't know stays hers.
// kennelos_origin's bits: 1 origin, 2 origin_country, 4 outside, 8 the outside dog's
// owner, 16 its breed.
const OUTSIDE_BIT = 4;
const OWNER_BIT = 8;
// 16: its breed (migration 0051). KennelOS's only where it sent one: a dog it sent with
// no breed keeps the one it has here, and that one is hers to change.
const BREED_BIT = 16;
export function ownedLineage(rec) {
  const out = [];
  if (rec?.kennelos_origin & 1) out.push('imported', 'import_country');
  if (rec?.kennelos_origin & 2) out.push('country_of_origin');
  // An outside dog KennelOS sent as one (outside_dogs), and its owner where it named one.
  if (rec?.kennelos_origin & OUTSIDE_BIT) out.push('outside');
  if (rec?.kennelos_origin & OWNER_BIT) out.push('owner_name', 'owner_url');
  if (rec?.kennelos_origin & BREED_BIT) out.push('breed');
  let anc = null;
  try { anc = rec?.ancestors ? JSON.parse(rec.ancestors) : null; } catch { anc = null; }
  if (Array.isArray(anc)) {
    for (const role of ['sire', 'dam']) if (anc.some((a) => a.path === role)) out.push(`${role}_id`, `${role}_name`);
  }
  return out;
}

// How the site's rules land KennelOS data (content/rules.js, rules.landing; today's
// by default): where each dog status sits, a new record's switches, the names and
// labels a litter gets when KennelOS sends none, and where new records go.
export const landingFor = async (env, siteId) => rulesFor(await loadBuild(env, siteId)).rules.landing;
const dogPlace = (L, status) => {
  const [s, upcoming, forSale] = DOG_PLACES[L[`dog_${status}`]] ?? DOG_PLACES.breeding;
  return { status: s, upcoming, for_sale: forSale };
};
// Does this dog go on the site? Any dog but a puppy; a puppy by its disposition, where
// KennelOS sends one (one it doesn't send shows, as before).
export const pupShown = (L, d) => d.status !== 'puppy' || !d.disposition || L[`pup_${PUP_DISPOSITIONS.includes(d.disposition) ? d.disposition : 'undecided'}`] !== false;
// A new website litter's label for a planned litter, by its KennelOS kind.
const planLabel = (L, kind) => (kind === 'heat' ? L.label_heat : kind === 'pairing' ? L.label_pairing : null);
const DEFAULT_LABELS = [DEFAULT_RULES.landing.label_heat, DEFAULT_RULES.landing.label_pairing];
const PUPPY_STATUS = { available: 'available', placed: 'placed', staying: 'staying', undecided: 'coming_soon', hidden: 'hidden' };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthOf = (ymd) => (ymd ? `${MONTHS[Number(ymd.slice(5, 7)) - 1]} ${ymd.slice(0, 4)}` : null);

// ---------- applying ----------

const lower = (s) => String(s ?? '').trim().toLowerCase();
const same = (a, b) => (a ?? null) === (b ?? null) || String(a ?? '') === String(b ?? '');

// Everything a bundle (or a confirmed match) writes, built as statements for one
// batch, against what the site holds now.
export class Writer {
  constructor(env, site, state, landing = DEFAULT_RULES.landing) {
    this.env = env;
    this.L = landing;
    this.db = env.DB;
    this.site = site;
    this.siteId = site.id;
    this.t = new Date().toISOString();
    this.s = [];
    this.st = state;
    this.prices = Boolean(site.use_kennelos_prices);
    this.counts = { updated: 0, created: 0, needs_photos: 0, off: 0, back: 0, waiting: 0 };
    this.dogSlugs = new Set(state.dogs.map((d) => d.slug));
    this.litterSlugs = new Set(state.litters.map((l) => l.slug));
    this.puppySlugs = new Map();
    for (const p of state.puppies) {
      if (!this.puppySlugs.has(p.litter_id)) this.puppySlugs.set(p.litter_id, new Set());
      this.puppySlugs.get(p.litter_id).add(p.slug);
    }
    // KennelOS dog id → website dog id, for parents.
    this.dogByKos = new Map(state.dogs.filter((d) => d.kennelos_id).map((d) => [d.kennelos_id, d.id]));
    // A record she made from a KennelOS ancestor known by name (its pedigree card).
    this.dogByAncestor = new Map(state.dogs.filter((d) => d.kennelos_ancestor_id).map((d) => [d.kennelos_ancestor_id, d.id]));
    // Dogs whose lineage lands once every dog of the bundle has its website id.
    this.lineageLater = [];
    this.counted = new Set();
    this.sort = { dogs: Math.max(-1, ...state.dogs.map((d) => d.sort)), litters: Math.max(-1, ...state.litters.map((l) => l.sort)) };
    this.first = { dogs: Math.min(0, ...state.dogs.map((d) => d.sort)), litters: Math.min(0, ...state.litters.map((l) => l.sort)) };
  }

  // Where a new dog or litter goes in her order: at the end, or first.
  nextSort(kind) {
    if (this.L.new_at === 'start') { this.first[kind] -= 1; return this.first[kind]; }
    this.sort[kind] += 1;
    return this.sort[kind];
  }

  slug(taken, wanted) {
    const base = slugify(wanted) || 'item';
    for (let n = 1; n < 1000; n++) {
      const s = n === 1 ? base : `${base.slice(0, 56)}-${n}`;
      if (!taken.has(s)) { taken.add(s); return s; }
    }
    throw new ApiError(400, 'bad_bundle', { message: 'Could not find a free web address.' });
  }

  insert(table, row) {
    const cols = Object.keys(row);
    this.s.push(this.db.prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).bind(...cols.map((c) => row[c])));
  }

  // Write only what differs. Returns whether anything did.
  update(table, current, values) {
    const cols = Object.keys(values).filter((c) => !same(current[c], values[c]));
    if (!cols.length) return false;
    const stamp = ['dogs', 'litters', 'puppies'].includes(table) ? ', updated_at = ?' : '';
    this.s.push(this.db.prepare(`UPDATE ${table} SET ${cols.map((c) => `${c} = ?`).join(', ')}${stamp} WHERE id = ? AND site_id = ?`)
      .bind(...cols.map((c) => values[c]), ...(stamp ? [this.t] : []), current.id, this.siteId));
    return true;
  }

  // ----- dogs -----
  // `cur`: the website dog it lands on, for what KennelOS set on it before.
  dogValues(bd, cur = null) {
    const v = {
      call_name: bd.call_name, registered_name: bd.registered_name, registry: bd.registry, sex: bd.sex, date_of_birth: bd.date_of_birth, color: bd.color,
      ...dogPlace(this.L, bd.status), died_on: bd.status === 'deceased' ? bd.died_on : null,
    };
    // A derived line: it overwrites only with something, unless KennelOS sends its
    // titles as rows (titles_detail), where an empty list clears.
    if (bd.titles.length || bd.title_rows) v.titles = bd.titles.length ? bd.titles.join(' ').slice(0, 120) : null;
    // Its origin, from a KennelOS that sends it (origin): KennelOS's from then on.
    // kennelos_origin: 1 origin, 2 origin_country (ownedLineage).
    const origin = bd.sent?.has('imported') || bd.sent?.has('import_country');
    const country = bd.sent?.has('country_of_origin');
    if (origin) Object.assign(v, { imported: bd.imported ? 1 : 0, import_country: bd.imported ? bd.import_country : null });
    if (country) v.country_of_origin = bd.country_of_origin;
    if (origin || country) v.kennelos_origin = (origin ? 1 : 0) | (country ? 2 : 0);
    if (bd.sent?.has('breed') && bd.breed) v.breed = bd.breed;
    // Co-owned, only from a bundle with partner_kennels (this.partnerByKos).
    if (this.partnerByKos) {
      const kennel = (kos) => (kos ? this.partnerByKos.get(kos) ?? null : null);
      const c = coOwnedRules({
        co_owned: bd.co_owned ? 1 : 0, lives_away: bd.lives_away ? 1 : 0, lives_with_kennel_id: kennel(bd.lives_with_kennel_id),
        co_owned_with_ids: bd.co_owner_kennel_ids.map(kennel).filter(Boolean),
      });
      Object.assign(v, c, { co_owned_with_ids: c.co_owned_with_ids.length ? JSON.stringify(c.co_owned_with_ids) : null });
    }
    if (bd.sent?.has('registration_number')) v.registration_number = bd.registration_number;
    if (bd.sent?.has('not_home_yet')) v.not_home = bd.not_home_yet ? 1 : 0;
    // An outside dog (outside_dogs): always at the breeding stage, so it is in none of
    // her groups, In memory included. Its owner is KennelOS's only when it names one;
    // else one she typed stays. KennelOS sends `outside` on outside dogs only, so one it
    // sent as outside that comes without it is hers now; her own Not my dog mark on a
    // dog KennelOS never called outside is left alone.
    const was = cur?.kennelos_origin ?? 0;
    let bits = v.kennelos_origin ?? (was & 3);
    if (bd.sent?.has('breed') ? bd.breed : was & BREED_BIT) bits |= BREED_BIT;
    if (bd.outside) {
      bits |= OUTSIDE_BIT;
      Object.assign(v, { outside: 1, status: 'active', upcoming: 0, for_sale: 0, died_on: null, co_owned: 0, lives_away: 0, lives_with_kennel_id: null, co_owned_with_ids: null, not_home: 0 });
      if (bd.owner_name) { bits |= OWNER_BIT; Object.assign(v, { owner_name: bd.owner_name, owner_url: bd.owner_url }); }
      else if (was & OWNER_BIT) Object.assign(v, { owner_name: null, owner_url: null });
    } else if (was & OUTSIDE_BIT) Object.assign(v, { outside: 0, owner_name: null, owner_url: null });
    if (v.kennelos_origin !== undefined || bits !== was) v.kennelos_origin = bits;
    return v;
  }

  // ----- partner kennels -----
  // Matched by KennelOS id, else one she made by hand with the same name (taken
  // over, keeping its logo); the rest are new. One no longer sent is hidden, not
  // deleted: its logo lives only here. Name and website are KennelOS's.
  partners(list, existing) {
    this.partnerByKos = new Map();
    const byKos = new Map(existing.filter((x) => x.kennelos_id).map((x) => [x.kennelos_id, x]));
    const free = existing.filter((x) => !x.kennelos_id);
    let sort = Math.max(-1, ...existing.map((x) => x.sort));
    for (const x of list) {
      const values = { name: x.name, url: x.website, source: 'kennelos', kennelos_id: x.id, hidden_by_kennelos: 0 };
      let cur = byKos.get(x.id);
      if (!cur) {
        const j = free.findIndex((r) => lower(r.name) === lower(x.name));
        if (j >= 0) [cur] = free.splice(j, 1);
      }
      if (cur) {
        if (cur.hidden_by_kennelos) this.counts.back++;
        if (this.update('partner_kennels', cur, values)) this.counts.updated++;
        this.partnerByKos.set(x.id, cur.id);
        continue;
      }
      const id = crypto.randomUUID();
      this.insert('partner_kennels', { id, site_id: this.siteId, ...values, sort: ++sort, created_at: this.t });
      this.partnerByKos.set(x.id, id);
      this.counts.created++;
    }
    const sent = new Set(list.map((x) => x.id));
    for (const x of existing) {
      if (x.source === 'kennelos' && x.kennelos_id && !sent.has(x.kennelos_id) && !x.hidden_by_kennelos) {
        this.s.push(this.db.prepare('UPDATE partner_kennels SET hidden_by_kennelos = 1 WHERE id = ?').bind(x.id));
        this.counts.off++;
      }
    }
  }

  createDog(bd, extra = {}) {
    const id = crypto.randomUUID();
    const sort = this.nextSort('dogs');
    const display = this.L.health_display;
    this.insert('dogs', {
      id, site_id: this.siteId, slug: this.slug(this.dogSlugs, bd.call_name), breed: sharedBreed(this.st.dogs) || null, ...this.dogValues(bd), health_display: display, show_on_site: 1,
      sort, source: 'kennelos', kennelos_id: bd.id, hidden_by_kennelos: 0, created_at: this.t, updated_at: this.t, ...extra,
    });
    this.dogByKos.set(bd.id, id);
    this.health(id, display, bd.health);
    this.titleRows(id, bd.title_rows);
    if (Array.isArray(bd.ancestors)) this.lineageLater.push({ id, cur: null, bd });
    return id;
  }

  // A website dog for a KennelOS id: one KennelOS sends, or one she made from an
  // ancestor of that id.
  dogFor(kos) { return kos ? this.dogByKos.get(kos) ?? this.dogByAncestor.get(kos) ?? null : null; }

  // Lineage (C7), once every dog of the bundle has its website id. Its ancestors are
  // kept as KennelOS sent them; its sire and dam fill the dog's own parents: a dog on
  // the site, else the ancestor's name. A parent KennelOS knows nothing of (no id, no
  // ancestor) is left as she has it, and stays hers. A parent on the site that isn't
  // among the ancestors is added to them by its name, so the pedigree has it.
  lineage() {
    for (const { id, cur, bd } of this.lineageLater) {
      const anc = bd.ancestors.map((a) => ({ ...a }));
      const v = {};
      for (const role of ['sire', 'dam']) {
        const kos = bd[`${role}_id`];
        let a = anc.find((x) => x.path === role);
        let dog = this.dogFor(kos) ?? this.dogFor(a?.id);
        if (dog === id) dog = null;
        if (!a && dog) {
          const name = this.kosDogs?.get(kos)?.call_name ?? this.st.dogs.find((d) => d.id === dog)?.call_name;
          if (name) anc.unshift(a = { path: role, id: kos, call_name: name, registered_name: null, titles: [], imported: null, import_country: null, country_of_origin: null });
        }
        if (!a) continue;
        v[`${role}_id`] = dog;
        v[`${role}_name`] = dog ? null : (a.call_name ?? a.registered_name ?? null);
      }
      const depth = (a) => a.path.split('.').length;
      v.ancestors = JSON.stringify(anc.sort((x, y) => depth(x) - depth(y)));
      if (cur) { if (this.update('dogs', cur, v)) this.counts.updated += this.counted.has(id) ? 0 : 1; continue; }
      const cols = Object.keys(v);
      this.s.push(this.db.prepare(`UPDATE dogs SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ? AND site_id = ?`).bind(...cols.map((c) => v[c]), id, this.siteId));
    }
    this.lineageLater = [];
  }

  // A dog's titles as rows (titles_detail): replaced with what KennelOS sent; none
  // sent (an older KennelOS) leaves them be.
  titleRows(dogId, rows) {
    if (!rows) return;
    this.s.push(this.db.prepare('DELETE FROM dog_titles WHERE site_id = ? AND dog_id = ?').bind(this.siteId, dogId));
    rows.forEach((r, i) => this.insert('dog_titles', { id: crypto.randomUUID(), site_id: this.siteId, dog_id: dogId, abbr: r.abbr, organization: r.organization, earned_on: r.date, sort: i }));
  }

  // Health results as data (plan 3.7): her own (typed) results stay; KennelOS's
  // are replaced with what it sent, when it sent any. A new one's Show on site is
  // set once from the dog's Health results choice, and is hers from then on, save
  // one kept off as not normal, which follows the choice again once it is. A
  // result KennelOS leaves unmarked (normal: null) counts as normal.
  // Their order (rules.landing health_order): 'hers' keeps where each result is in
  // her order and puts a new one after her last; 'kennelos' takes KennelOS's order
  // at every update. A dog sent with no results (its health key came, as []) has
  // none now (`keyed`): KennelOS's results come off it (review finding 01-2), hers stay.
  // One of hers that says just what KennelOS sends (the same test, result and date)
  // is taken over rather than shown twice: what an Unlink left of KennelOS's own,
  // once the dog is matched again (review finding 02-2), or the same result typed by hand.
  health(dogId, display, list, existing = [], keyed = false) {
    if (!list.length && !keyed) return;
    const mine = existing.filter((h) => h.dog_id === dogId && h.source === 'kennelos');
    const byKos = new Map(mine.map((h) => [h.kennelos_id, h]));
    const free = existing.filter((h) => h.dog_id === dogId && !h.kennelos_id);
    const twin = (h) => {
      const j = free.findIndex((f) => lower(f.test) === lower(h.test) && lower(f.result) === lower(h.result) && (f.date ?? null) === (h.date ?? null));
      return j >= 0 ? free.splice(j, 1)[0] : null;
    };
    const hers = this.L.health_order === 'hers';
    let next = Math.max(99, ...existing.filter((h) => h.dog_id === dogId).map((h) => Number(h.sort) || 0)) + 1;
    list.forEach((h, i) => {
      let cur = byKos.get(h.id);
      const values = { test: h.test, result: h.result, normal: h.normal ?? 1, date: h.date, verify_url: h.verify_url, sort: 100 + i };
      if (!cur && (cur = twin(h))) Object.assign(values, { source: 'kennelos', kennelos_id: h.id });
      if (h.sent?.has('type')) values.test_type = h.type;
      if (hers) { if (cur) delete values.sort; else values.sort = next++; }
      // A result Normal results only kept off for not being normal shows once it
      // is (KennelOS sends an unmarked result as normal now): the dog's rule, again.
      if (cur && display === 'normal_only' && !cur.normal && !cur.show && values.normal) values.show = 1;
      if (cur) { this.update('health_results', cur, values); return; }
      const show = display === 'all' ? 1 : display === 'normal_only' ? values.normal : 0;
      this.insert('health_results', { id: crypto.randomUUID(), site_id: this.siteId, dog_id: dogId, ...values, show, source: 'kennelos', kennelos_id: h.id });
    });
    const sent = new Set(list.map((h) => h.id));
    for (const h of mine) if (!sent.has(h.kennelos_id)) this.s.push(this.db.prepare('DELETE FROM health_results WHERE id = ?').bind(h.id));
  }

  updateDog(cur, bd, keep = []) {
    const values = this.dogValues(bd, cur);
    for (const k of keep) delete values[k];
    values.hidden_by_kennelos = 0;
    if (cur.hidden_by_kennelos) this.counts.back++;
    if (this.update('dogs', cur, values)) { this.counts.updated++; this.counted.add(cur.id); }
    this.health(cur.id, cur.health_display, bd.health, this.st.health, bd.sent?.has('health'));
    this.titleRows(cur.id, bd.title_rows);
    if (Array.isArray(bd.ancestors)) this.lineageLater.push({ id: cur.id, cur, bd });
  }

  // ----- litters -----
  // A litter's Show prices starts on with Use my KennelOS prices, unless the site's
  // rule leaves it for the breeder to switch on.
  pricesOn(kind) { return this.prices && kind === 'litter' && this.L.show_prices === 'kos_prices'; }

  parent(kosId) { return kosId ? this.dogByKos.get(kosId) ?? null : null; }

  litterValues(e, kind) {
    const planned = kind !== 'litter' || !e.born_on;
    // A parent that is one of her website dogs is that dog; the typed name ("if not
    // one of your dogs") is only for one that isn't, like an outside stud.
    const damId = this.parent(e.dam_id);
    const sireId = this.parent(e.sire_id);
    const v = {
      dam_id: damId, sire_id: sireId, dam_name: damId ? null : e.dam_name ?? null, sire_name: sireId ? null : e.sire_name ?? null,
      stage: planned ? 'planned' : 'current',
      born_on: kind === 'litter' ? e.born_on : null, ready_on: kind === 'litter' ? e.ready_on : null, deposits_on: kind === 'litter' ? e.deposits_on : null,
      expected_label: kind === 'heat' ? monthOf(`${e.month}-01`) : planned ? monthOf(e.expected_on ?? e.planned_on ?? null) : null,
    };
    if (this.prices && kind === 'litter') for (const k of LITTER_PRICE_FIELDS) v[k] = e.prices?.[k] ?? null;
    // Its KennelOS status, from a KennelOS that sends it (litter_status); a planned
    // litter from a pairing or heat has none.
    if (e.sent?.has('status')) v.kennelos_status = kind === 'litter' ? e.status : null;
    return v;
  }

  litterName(e, kind, L = this.L) {
    if (e.name) return e.name;
    const dam = e.dam_name; const sire = e.sire_name;
    const fill = (t) => t.replace('{dam}', dam ?? '').replace('{sire}', sire ?? '');
    if (kind === 'heat') return dam ? fill(L.name_heat) : L.name_none;
    return dam && sire ? fill(L.name_pair) : dam ? fill(L.name_dam) : L.name_upcoming;
  }

  // A litter's name as KennelOS gave it, and whether the website one is still
  // that (not changed by her). One made before kennelos_name was kept counts as
  // KennelOS's while it reads like a name the site would have made for it.
  namedByKennelos(cur, e) {
    if (cur.kennelos_name != null) return cur.name === cur.kennelos_name;
    if (cur.source !== 'kennelos') return false;
    const plain = { ...e, name: null };
    return [this.L, DEFAULT_RULES.landing].some((L) => ['heat', 'pairing', 'litter'].some((k) => cur.name === this.litterName(plain, k, L)));
  }

  // Is this address the one slug() made from that name (with or without a -2)?
  slugFromName(slug, name) {
    const base = slugify(name) || 'item';
    return slug === base || (slug.startsWith(`${base.slice(0, 56)}-`) && /^\d+$/.test(slug.slice(base.slice(0, 56).length + 1)));
  }

  createLitter(e, kind) {
    const id = crypto.randomUUID();
    const name = this.litterName(e, kind);
    const sort = this.nextSort('litters');
    this.insert('litters', {
      id, site_id: this.siteId, slug: this.slug(this.litterSlugs, name), name, kennelos_name: name, ...this.litterValues(e, kind),
      plan_label: planLabel(this.L, kind),
      show_on_site: 1, show_prices: this.pricesOn(kind) ? 1 : 0, show_placed: this.L.show_placed ? 1 : 0, sort, source: 'kennelos', kennelos_id: e.id, kennelos_kind: kind,
      hidden_by_kennelos: 0, created_at: this.t, updated_at: this.t,
    });
    this.puppySlugs.set(id, new Set());
    if (kind === 'litter') this.puppies(id, e.puppies, []);
    return id;
  }

  updateLitter(cur, e, kind, keep = []) {
    const values = this.litterValues(e, kind);
    for (const k of keep) delete values[k];
    values.hidden_by_kennelos = 0;
    values.kennelos_kind = kind;
    values.kennelos_id = e.id;
    // Its name follows KennelOS's (a nickname set, or a heat becoming a pairing)
    // while it is still the one KennelOS gave; and its label for a planned litter
    // follows its kind while it is still one the site gave. Her own wording stays.
    // (A matched one already has KennelOS's name: matching goes by it.)
    const named = this.namedByKennelos(cur, e);
    const name = this.litterName(e, kind);
    if (named) values.name = name;
    values.kennelos_name = named ? name : cur.kennelos_name ?? name;
    // Its address follows a new name while it is still the one the site made from
    // the old (her own stays). Publish keeps the old address working (redirects).
    if (named && name !== cur.name && this.slugFromName(cur.slug, cur.name)) {
      this.litterSlugs.delete(cur.slug);
      values.slug = this.slug(this.litterSlugs, name);
    }
    if (cur.plan_label == null || [...DEFAULT_LABELS, this.L.label_heat, this.L.label_pairing].includes(cur.plan_label)) values.plan_label = planLabel(this.L, kind);
    // With Use my KennelOS prices, Show prices starts on the first time a litter's
    // prices arrive; from then on the switch is hers.
    if (this.pricesOn(kind) && !cur.show_prices && LITTER_PRICE_FIELDS.every((k) => cur[k] == null) && LITTER_PRICE_FIELDS.some((k) => values[k] != null)) values.show_prices = 1;
    if (cur.hidden_by_kennelos) this.counts.back++;
    if (this.update('litters', cur, values)) this.counts.updated++;
    if (kind === 'litter') this.puppies(cur.id, e.puppies, this.st.puppies.filter((p) => p.litter_id === cur.id));
  }

  // A litter's puppies come with it: matched by KennelOS id, else (one not yet
  // linked) by name within the litter; the rest are new. Ones KennelOS no longer
  // sends leave the site.
  puppies(litterId, list, existing) {
    const byKos = new Map(this.st.puppies.filter((p) => p.kennelos_id).map((p) => [p.kennelos_id, p]));
    const free = existing.filter((p) => !p.kennelos_id);
    const taken = this.puppySlugs.get(litterId) ?? new Set();
    this.puppySlugs.set(litterId, taken);
    list.forEach((bp, i) => {
      const values = { name: bp.name, collar: bp.collar, sex: bp.sex, color: bp.color, status: PUPPY_STATUS[bp.status], registration: bp.registration, registry: bp.registry };
      // With her disposition (pup_disposition), the owner's rule gives its status; none
      // set, or one KennelOS adds later, reads as undecided.
      if (bp.sent?.has('disposition')) {
        const disp = PUP_DISPOSITIONS.includes(bp.disposition) ? bp.disposition : 'undecided';
        values.disposition = disp;
        values.status = this.L[`pupst_${disp}`];
      }
      let cur = byKos.get(bp.id);
      if (cur && cur.litter_id !== litterId) cur = null;
      if (!cur) {
        const j = free.findIndex((p) => lower(p.name) === lower(bp.name));
        if (j >= 0) [cur] = free.splice(j, 1);
      }
      if (cur) {
        this.update('puppies', cur, { ...values, source: 'kennelos', kennelos_id: bp.id, hidden_by_kennelos: 0 });
        return;
      }
      this.insert('puppies', {
        id: crypto.randomUUID(), site_id: this.siteId, litter_id: litterId, slug: this.slug(taken, bp.name), ...values, sort: existing.length + i,
        source: 'kennelos', kennelos_id: bp.id, hidden_by_kennelos: 0, created_at: this.t, updated_at: this.t,
      });
    });
    const sent = new Set(list.map((p) => p.id));
    for (const p of existing) {
      if (p.source === 'kennelos' && p.kennelos_id && !sent.has(p.kennelos_id) && !p.hidden_by_kennelos) {
        this.s.push(this.db.prepare('UPDATE puppies SET hidden_by_kennelos = 1, updated_at = ? WHERE id = ?').bind(this.t, p.id));
      }
    }
  }
}

// The site's records, as a bundle needs them.
export async function siteState(env, siteId) {
  const all = async (sql) => (await env.DB.prepare(sql).bind(siteId).all()).results;
  return {
    dogs: await all('SELECT * FROM dogs WHERE site_id = ?'),
    litters: await all('SELECT * FROM litters WHERE site_id = ?'),
    puppies: await all('SELECT * FROM puppies WHERE site_id = ?'),
    health: await all('SELECT * FROM health_results WHERE site_id = ?'),
    extras: await all('SELECT * FROM extras WHERE site_id = ?'),
    steps: await all("SELECT * FROM steps WHERE site_id = ? AND page = 'how_it_works'"),
    declines: await all('SELECT * FROM link_declines WHERE site_id = ?'),
    partners: await all('SELECT * FROM partner_kennels WHERE site_id = ?'),
  };
}

export async function applyBundle(env, device, body) {
  const clean = cleanBundle(body);
  if (clean.kennel_id !== device.kennelos_kennel_id) {
    throw new ApiError(409, 'other_kennel', { message: 'This website is linked to another of your kennels. Each kennel links to its own website.' });
  }
  const site = await env.DB.prepare('SELECT * FROM sites WHERE id = ?').bind(device.site_id).first();
  // A retry over a bad connection: answered with its first summary, not applied twice.
  if (device.last_bundle_id === clean.bundle_id) {
    return { summary: JSON.parse(device.last_bundle_summary ?? '{}'), addresses: await publishedAddresses(env, site), site: await siteFacts(env, site), repeat: true };
  }

  const st = await siteState(env, site.id);
  const w = new Writer(env, site, st, await landingFor(env, site.id));
  const declined = (kind, kos, kp) => st.declines.some((d) => d.kind === kind && d.kennelos_id === kos && d.kennelport_id === kp);
  const pending = [];
  const claimed = new Set();
  // A KennelOS record with no match, whose name matches a website one not yet
  // linked: wait for her to confirm or decline the pair (plan 5.2 step 4).
  // An outside litter (another kennel's, made by hand: docs/plans/done/outside-litters.md)
  // is never taken over by one of hers, nor an outside dog by a dog of hers. An outside
  // dog KennelOS sends may be one she added by hand: the record she made from that very
  // ancestor on a pedigree card first, else by name.
  const candidate = (kind, rows, name, kos, outside = false) => rows.find((r) => !r.kennelos_id && (outside || !r.outside) && !claimed.has(r.id) && lower(r[kind === 'dogs' ? 'call_name' : 'name']) === lower(name) && !declined(kind, kos, r.id));

  // Partner kennels first: dogs name them.
  if (clean.partner_kennels) w.partners(clean.partner_kennels, st.partners);

  // Dogs. A puppy whose disposition the owner leaves out of Up and coming (rules.landing
  // pup_*) is as if not sent: off the site, kept in her draft under Not on your site.
  const dogsIn = clean.dogs.filter((d) => pupShown(w.L, d));
  w.kosDogs = new Map(dogsIn.map((d) => [d.id, d]));
  const sentDogs = new Set(dogsIn.map((d) => d.id));
  for (const bd of dogsIn) {
    const cur = st.dogs.find((d) => d.kennelos_id === bd.id);
    if (cur) { w.updateDog(cur, bd); continue; }
    // The hand-over (5.3): a kept puppy becomes a dog, taking its photos with it at
    // once, so the litter's deletion can't take the only pictures of her.
    const pup = st.puppies.find((p) => p.kennelos_id === bd.id);
    if (pup) {
      const id = w.createDog(bd, { photo_id: pup.photo_id ?? null, bio: pup.bio ?? null });
      w.s.push(env.DB.prepare("INSERT OR IGNORE INTO photo_tags (site_id, photo_id, subject) SELECT site_id, photo_id, ? FROM photo_tags WHERE site_id = ? AND subject = ?").bind(`dog:${id}`, site.id, `puppy:${pup.id}`));
      w.counts.created++;
      if (!pup.photo_id && !bd.outside) w.counts.needs_photos++;
      continue;
    }
    const made = bd.outside ? st.dogs.find((d) => !d.kennelos_id && d.kennelos_ancestor_id === bd.id && !claimed.has(d.id) && !declined('dogs', bd.id, d.id)) : null;
    const match = made ?? candidate('dogs', st.dogs, bd.call_name, bd.id, Boolean(bd.outside));
    if (match) { claimed.add(match.id); pending.push({ kind: 'dogs', kennelos_id: bd.id, kennelport_id: match.id, data: bd }); continue; }
    w.createDog(bd);
    w.counts.created++;
    if (!bd.outside) w.counts.needs_photos++;
  }
  w.lineage();
  for (const d of st.dogs) {
    if (d.source === 'kennelos' && d.kennelos_id && !sentDogs.has(d.kennelos_id) && !d.hidden_by_kennelos) {
      w.s.push(env.DB.prepare('UPDATE dogs SET hidden_by_kennelos = 1, updated_at = ? WHERE id = ?').bind(w.t, d.id));
      w.counts.off++;
    }
  }

  // Litters, pairings and heats: all website litters, each matched within its kind.
  const entries = [
    ...clean.litters.map((e) => ['litter', e]),
    ...clean.pairings.map((e) => ['pairing', e]),
    ...clean.heats.map((e) => ['heat', e]),
  ];
  // A dog waiting to be matched: the litters it's a parent of, so her answer links them
  // to it at once (match.js) rather than at her next Update website.
  for (const p of pending) {
    p.data.parent_of = entries.flatMap(([kind, e]) => ['dam', 'sire'].filter((r) => e[`${r}_id`] === p.kennelos_id).map((role) => ({ kind, id: e.id, role })));
  }
  const kept = new Set();
  for (const [kind, e] of entries) {
    let cur = st.litters.find((l) => l.kennelos_kind === kind && l.kennelos_id === e.id);
    // Pairing to litter: the website litter made from the pairing moves onto the
    // litter's id, keeping its photos, wording and address.
    if (!cur && kind === 'litter' && e.pairing_id) cur = st.litters.find((l) => l.kennelos_kind === 'pairing' && l.kennelos_id === e.pairing_id && !kept.has(l.id));
    // Heat to pairing (or to litter, when the pairing never showed): the one made
    // from the heat it uses, likewise.
    if (!cur && kind !== 'heat' && e.heat_id) cur = st.litters.find((l) => l.kennelos_kind === 'heat' && l.kennelos_id === e.heat_id && !kept.has(l.id));
    if (cur) { kept.add(cur.id); w.updateLitter(cur, e, kind); continue; }
    const name = w.litterName(e, kind);
    const match = candidate('litters', st.litters, name, `${kind}:${e.id}`);
    if (match) { claimed.add(match.id); pending.push({ kind: 'litters', kennelos_id: `${kind}:${e.id}`, kennelport_id: match.id, data: { ...e, kind } }); continue; }
    w.createLitter(e, kind);
    w.counts.created++;
    if (kind === 'litter') w.counts.needs_photos++;
  }
  for (const l of st.litters) {
    if (l.source === 'kennelos' && l.kennelos_id && !kept.has(l.id) && !l.hidden_by_kennelos) {
      w.s.push(env.DB.prepare('UPDATE litters SET hidden_by_kennelos = 1, updated_at = ? WHERE id = ?').bind(w.t, l.id));
      w.counts.off++;
    }
  }

  // Extras (3.4): names, groups and descriptions; prices with Use my KennelOS prices.
  // One of hers with the same name is taken over, as products are (5.2), keeping
  // its photo, checklist and portal settings: so a link after an Unlink (or KennelOS
  // re-keying its records) doesn't make each extra twice (review finding 02-2).
  if (clean.extras) {
    const byKos = new Map(st.extras.filter((x) => x.kennelos_id).map((x) => [x.kennelos_id, x]));
    const free = st.extras.filter((x) => !x.kennelos_id);
    let sort = Math.max(-1, ...st.extras.map((x) => x.sort));
    for (const x of clean.extras) {
      const values = { name: x.name, grp: x.group, description: x.description, ...(w.prices ? { price_from: x.price_from, price_to: x.price_to } : {}) };
      let cur = byKos.get(x.id);
      if (!cur) {
        const j = free.findIndex((e) => lower(e.name) === lower(x.name));
        if (j >= 0) [cur] = free.splice(j, 1);
      }
      if (cur) {
        if (cur.hidden_by_kennelos) w.counts.back++;
        if (w.update('extras', cur, { ...values, source: 'kennelos', kennelos_id: x.id, hidden_by_kennelos: 0 })) w.counts.updated++;
        continue;
      }
      w.insert('extras', { id: crypto.randomUUID(), site_id: site.id, kind: 'item', ...values, featured: 0, sort: ++sort, source: 'kennelos', kennelos_id: x.id });
      w.counts.created++;
    }
    const sent = new Set(clean.extras.map((x) => x.id));
    // One KennelOS stops sending is hidden, not deleted: its photo, wording and portal
    // stay settings are hers, and it comes back whole if sent again (finding 01-1).
    for (const x of st.extras) {
      if (x.source === 'kennelos' && x.kennelos_id && !sent.has(x.kennelos_id) && !x.hidden_by_kennelos) {
        w.s.push(env.DB.prepare('UPDATE extras SET hidden_by_kennelos = 1 WHERE id = ?').bind(x.id));
        w.counts.off++;
      }
    }
  }

  // Recommended products from her Accounts: name, link, code and its note, and
  // (transport section) its website and whether it's a transport service. The
  // picture, its badges, button wording, group, description and order stay hers. A
  // product she made by hand with the same name is taken over (extras and products
  // match by name, 5.2), keeping its picture. One KennelOS stops sending is hidden,
  // not deleted (finding 01-1): off the public site, still a program in the family
  // portal (families' statuses and codes point at its id), and the same row comes
  // back if KennelOS sends it again.
  // KennelOS Account id → her product, for the go-home bag's items below.
  const productByKos = new Map();
  if (clean.products) {
    const products = (await env.DB.prepare('SELECT * FROM products WHERE site_id = ?').bind(site.id).all()).results;
    const byKos = new Map(products.filter((x) => x.kennelos_id).map((x) => [x.kennelos_id, x]));
    const free = products.filter((x) => !x.kennelos_id);
    let sort = Math.max(-1, ...products.map((x) => x.sort));
    for (const x of clean.products) {
      // Its website and transport flag are KennelOS's too (OWNED); a KennelOS from
      // before the 'transport' section sends neither, and never a transport account.
      const values = { name: x.name, link_url: x.link_url, code: x.code, code_note: x.code_note, website_url: x.website, transport: x.transport ? 1 : 0 };
      // With its account type (account_type), the owner's rule says where it goes.
      const type = x.sent?.has('account_type') && ACCOUNT_TYPES.includes(x.account_type) ? x.account_type : null;
      if (x.sent?.has('account_type')) values.account_type = type;
      if (type) values.transport = w.L[`acct_${type}`] === 'pickup' ? 1 : 0;
      let cur = byKos.get(x.id);
      if (!cur) {
        const j = free.findIndex((p) => lower(p.name) === lower(x.name));
        if (j >= 0) [cur] = free.splice(j, 1);
      }
      if (cur) {
        productByKos.set(x.id, cur);
        if (cur.hidden_by_kennelos) w.counts.back++;
        if (w.update('products', cur, { ...values, source: 'kennelos', kennelos_id: x.id, hidden_by_kennelos: 0 })) w.counts.updated++;
        continue;
      }
      const productId = crypto.randomUUID();
      productByKos.set(x.id, { id: productId, portal_type: null });
      w.insert('products', { id: productId, site_id: site.id, ...values, grp: (type && w.L[`acct_group_${type}`]) || null, home_badge: 0, sort: ++sort, source: 'kennelos', kennelos_id: x.id });
      w.counts.created++;
    }
    const sent = new Set(clean.products.map((x) => x.id));
    for (const x of products) {
      if (x.source === 'kennelos' && x.kennelos_id && !sent.has(x.kennelos_id) && !x.hidden_by_kennelos) {
        w.s.push(env.DB.prepare('UPDATE products SET hidden_by_kennelos = 1 WHERE id = ?').bind(x.id));
        w.counts.off++;
      }
    }
  }

  // Her go-home bag's items (bag_items; docs/plans/portal-go-home-bag.md 4a): name,
  // cost, expense, where it comes from and its program are KennelOS's (OWNED); her
  // switch, order and button words stay hers. The first time, one of hers with the
  // same name is taken over. One KennelOS stops sending is hidden, never deleted, and
  // what families already went home with is untouched (portal/bag.js). Hers, with no
  // KennelOS id, are never touched. A product it names that this bundle doesn't send
  // (nor an earlier one) is dropped from the item, not refused.
  if (clean.bag_items) {
    const bag = (await env.DB.prepare('SELECT * FROM portal_bag_items WHERE site_id = ?').bind(site.id).all()).results;
    if (!clean.products) {
      for (const x of (await env.DB.prepare('SELECT id, kennelos_id, portal_type FROM products WHERE site_id = ? AND kennelos_id IS NOT NULL').bind(site.id).all()).results) productByKos.set(x.kennelos_id, x);
    }
    const byKos = new Map(bag.filter((x) => x.kennelos_id).map((x) => [x.kennelos_id, x]));
    const free = bag.filter((x) => !x.kennelos_id);
    let sort = Math.max(-1, ...bag.map((x) => x.sort));
    let say = null;
    const buttonFor = async (product) => {
      say ??= sayer({ every: await everyWording(env).catch(() => ({})), site: siteWording(await loadBuild(env, site.id)) });
      return say(suggestedButtonKey(product.portal_type));
    };
    for (const x of clean.bag_items) {
      const product = x.product_id ? productByKos.get(x.product_id) ?? null : null;
      const cost = x.cost ?? 0;
      const values = { name: x.name, cost_cents: cost, expense: cost > 0 && (x.sent.has('expense') && x.expense !== null ? x.expense : true) ? 1 : 0, origin: x.origin, product_id: product?.id ?? null };
      let cur = byKos.get(x.id);
      if (!cur) {
        const j = free.findIndex((e) => lower(e.name) === lower(x.name));
        if (j >= 0) [cur] = free.splice(j, 1);
      }
      if (cur) {
        if (cur.hidden_by_kennelos) w.counts.back++;
        const button = !cur.button && product && product.id !== cur.product_id ? { button: await buttonFor(product) } : {};
        if (w.update('portal_bag_items', cur, { ...values, ...button, source: 'kennelos', kennelos_id: x.id, hidden_by_kennelos: 0 })) {
          w.s.push(env.DB.prepare('UPDATE portal_bag_items SET updated_at = ? WHERE id = ?').bind(w.t, cur.id));
          w.counts.updated++;
        }
        continue;
      }
      w.insert('portal_bag_items', { id: crypto.randomUUID(), site_id: site.id, ...values, button: product ? await buttonFor(product) : null, shown: 1, sort: ++sort, source: 'kennelos', kennelos_id: x.id, created_at: w.t, updated_at: w.t });
      w.counts.created++;
    }
    const sent = new Set(clean.bag_items.map((x) => x.id));
    for (const x of bag) {
      if (x.source === 'kennelos' && x.kennelos_id && !sent.has(x.kennelos_id) && !x.hidden_by_kennelos) {
        w.s.push(env.DB.prepare('UPDATE portal_bag_items SET hidden_by_kennelos = 1, updated_at = ? WHERE id = ?').bind(w.t, x.id));
        w.counts.off++;
      }
    }
  }

  // The waitlist steps behind How it works (3.11): only when KennelOS sends some.
  // KennelOS's wording only starts a step: once it's on her site, its heading, body
  // and place are hers, so her edits, her own steps and her order stay through every
  // update. The first time, KennelOS's steps go first and hers follow; a step
  // KennelOS adds later goes last. One KennelOS stops sending leaves. A step of hers
  // with the same heading is taken over with her wording, not made again, so a link
  // after an Unlink doesn't repeat her steps (review finding 02-2): the first time it
  // takes KennelOS's place in that order, later it keeps its own. Linking again
  // after an Unlink (a device was stopped on this site before) isn't a first time:
  // her steps, KennelOS's old ones among them, keep her order.
  if (clean.steps?.length) {
    const byKos = new Map(st.steps.filter((x) => x.kennelos_id).map((x) => [x.kennelos_id, x]));
    const free = st.steps.filter((x) => !x.kennelos_id && lower(x.heading));
    const taken = new Map();
    for (const x of clean.steps) {
      if (byKos.has(x.id)) continue;
      const j = free.findIndex((f) => lower(f.heading) === lower(x.heading));
      if (j >= 0) taken.set(x.id, free.splice(j, 1)[0]);
    }
    const before = await env.DB.prepare('SELECT 1 FROM links WHERE site_id = ? AND revoked_at IS NOT NULL LIMIT 1').bind(site.id).first();
    const first = !st.steps.some((x) => x.source === 'kennelos') && !before;
    let sort = first ? -1 : Math.max(-1, ...st.steps.map((x) => x.sort ?? 0));
    for (const x of clean.steps) {
      if (byKos.has(x.id)) continue;
      if (taken.has(x.id)) {
        w.s.push(first
          ? env.DB.prepare("UPDATE steps SET source = 'kennelos', kennelos_id = ?, sort = ? WHERE id = ?").bind(x.id, ++sort, taken.get(x.id).id)
          : env.DB.prepare("UPDATE steps SET source = 'kennelos', kennelos_id = ? WHERE id = ?").bind(x.id, taken.get(x.id).id));
        continue;
      }
      w.insert('steps', { id: crypto.randomUUID(), site_id: site.id, page: 'how_it_works', heading: x.heading, body: x.body, sort: ++sort, pay_link: 0, source: 'kennelos', kennelos_id: x.id });
    }
    const sent = new Set(clean.steps.map((x) => x.id));
    for (const x of st.steps) if (x.source === 'kennelos' && !sent.has(x.kennelos_id)) w.s.push(env.DB.prepare('DELETE FROM steps WHERE id = ?').bind(x.id));
    // The first time only: her own steps follow KennelOS's, in her order.
    const takenIds = new Set([...taken.values()].map((x) => x.id));
    if (first) st.steps.filter((x) => !takenIds.has(x.id)).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)).forEach((x, i) => w.s.push(env.DB.prepare('UPDATE steps SET sort = ? WHERE id = ?').bind(sort + 1 + i, x.id)));
  }

  // How to pay (3.9): filled from her waitlist settings; whether it shows is hers.
  for (const [kind, c] of Object.entries(clean.payment ?? {})) {
    const content = Object.fromEntries(Object.entries(c).filter(([, v]) => v !== null && !(Array.isArray(v) && !v.length)));
    if (!Object.keys(content).length) continue;
    w.s.push(env.DB.prepare(`INSERT INTO payment_info (site_id, kind, show_on_site, content, source) VALUES (?, ?, 0, ?, 'kennelos')
      ON CONFLICT (site_id, kind) DO UPDATE SET source = 'kennelos',
        content = CASE WHEN json_extract(payment_info.content, '$.show_methods') = 0 THEN json_set(excluded.content, '$.show_methods', json('false')) ELSE excluded.content END`).bind(site.id, kind, JSON.stringify(content)));
  }

  // Her payment methods (C11): a bundle that carries payment.methods replaces the site's
  // list whole, so one she stops offering drops out; one without it (an older KennelOS
  // build, say on a second device) leaves the list as it is. Rows kept as hers by an
  // unlink are replaced too, so a link after an unlink doesn't show each method twice.
  // Her own name for one (own_label) follows its key (C13), so it survives a rename in
  // KennelOS; a row kept before keys came follows its label.
  if (clean.pay_methods) {
    const old = (await env.DB.prepare('SELECT label, own_label, method_key FROM pay_methods WHERE site_id = ? ORDER BY sort').bind(site.id).all()).results ?? [];
    const named = old.filter((r) => r.own_label);
    const byKey = new Map(named.filter((r) => r.method_key).map((r) => [r.method_key, r.own_label]));
    const byLabel = new Map(named.filter((r) => !r.method_key).map((r) => [r.label.toLowerCase(), r.own_label]).reverse());
    const own = (m) => (m.key && byKey.get(m.key)) ?? byLabel.get(m.label.toLowerCase()) ?? null;
    w.s.push(env.DB.prepare('DELETE FROM pay_methods WHERE site_id = ?').bind(site.id));
    clean.pay_methods.forEach((m, i) => w.s.push(env.DB.prepare(`INSERT INTO pay_methods (id, site_id, sort, label, url, note, stages, own_label, method_key, pays, discount, source)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'kennelos')`).bind(crypto.randomUUID(), site.id, i, m.label, m.url, m.note, JSON.stringify(m.stages), own(m), m.key, m.pays ? JSON.stringify(m.pays) : null, m.discount)));
  }
  // Her words under each stage's choices (C13): replaced whole when payment.notes came.
  if (clean.pay_notes) {
    w.s.push(env.DB.prepare('DELETE FROM pay_notes WHERE site_id = ?').bind(site.id));
    for (const [stage, note] of Object.entries(clean.pay_notes)) {
      w.s.push(env.DB.prepare("INSERT INTO pay_notes (site_id, stage, note, source) VALUES (?, ?, ?, 'kennelos')").bind(site.id, stage, note));
    }
  }

  // Her public list (3.8): Connect website sets the feed up, so she never pastes it.
  if (clean.waitlist_public_id && clean.waitlist_public_id !== site.kennelos_public_id) {
    w.s.push(env.DB.prepare('UPDATE sites SET kennelos_public_id = ? WHERE id = ?').bind(clean.waitlist_public_id, site.id));
    w.s.push(env.DB.prepare('DELETE FROM feed_cache WHERE site_id = ?').bind(site.id));
  }

  // Waiting matches are rebuilt from each bundle.
  w.s.push(env.DB.prepare('DELETE FROM link_pending WHERE site_id = ?').bind(site.id));
  for (const p of pending) {
    w.s.push(env.DB.prepare('INSERT INTO link_pending (site_id, kind, kennelos_id, kennelport_id, data, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(site.id, p.kind, p.kennelos_id, p.kennelport_id, JSON.stringify(p.data), w.t));
  }
  w.counts.waiting = pending.length;

  const summary = { ...w.counts, text: summaryText(w.counts), at: w.t };
  w.s.push(...litterClockStatements(env, site.id, w.t));
  w.s.push(env.DB.prepare('UPDATE sites SET draft_changed_at = ? WHERE id = ?').bind(w.t, site.id));
  w.s.push(env.DB.prepare('UPDATE links SET last_bundle_id = ?, last_bundle_at = ?, last_bundle_summary = ? WHERE id = ?').bind(clean.bundle_id, w.t, JSON.stringify(summary), device.id));
  // Only the demo's home screen shows this (manage/index.js): a real site's changes are
  // in its one notice of what's unpublished (manage/unpublished.js).
  if (site.demo_step != null) w.s.push(env.DB.prepare('INSERT INTO notices (id, site_id, kind, message, created_at) VALUES (?, ?, ?, ?, ?)').bind(crypto.randomUUID(), site.id, 'bundle', summary.text, w.t));
  await env.DB.batch(w.s);
  return { summary, addresses: await publishedAddresses(env, site), site: await siteFacts(env, site) };
}

export function summaryText(c) {
  const parts = [];
  if (c.updated) parts.push(`${c.updated} updated`);
  if (c.created) parts.push(`${c.created} new${c.needs_photos ? ` (${c.needs_photos === c.created ? '' : `${c.needs_photos} `}needs photos)` : ''}`);
  if (c.back) parts.push(`${c.back} back on the site`);
  if (c.off) parts.push(`${c.off} off the site`);
  if (c.waiting) parts.push(`${c.waiting} to match`);
  const head = parts.length ? `From KennelOS: ${parts.join(', ')}.` : 'From KennelOS: nothing new.';
  return `${head}${c.waiting ? ' Check the matches under KennelOS.' : ''} Preview, then Publish.`;
}

// The addresses of pages the published site carries (plan 5.4), so KennelOS
// fills dog.url and litter.photos_url only with pages that answer. A dog's own
// page wins over its puppy page. Any address KennelOS wrote that isn't here any
// more has left the site.
export async function publishedAddresses(env, site) {
  const out = { dogs: {}, litters: {} };
  const snap = await loadSnapshot(env, site.id, site.published_snapshot_id);
  if (!snap) return out;
  const kos = async (table, extra = '') => new Map((await env.DB.prepare(`SELECT id, kennelos_id FROM ${table} WHERE site_id = ? AND kennelos_id IS NOT NULL${extra}`).bind(site.id).all()).results.map((r) => [r.id, r.kennelos_id]));
  const dogs = await kos('dogs');
  const litters = await kos('litters', " AND kennelos_kind = 'litter'");
  const pups = await kos('puppies');
  const base = await siteBase(env, site);
  const siteAddress = (_env, _sub, path) => `${base}${path}`;
  for (const d of snap.dogs) if (dogs.has(d.id)) out.dogs[dogs.get(d.id)] = siteAddress(env, site.subdomain, `/dogs/${d.slug}`);
  if (snap.pages?.litters?.enabled) {
    for (const l of snap.litters) {
      if (litters.has(l.id)) out.litters[litters.get(l.id)] = siteAddress(env, site.subdomain, `/litters/${l.slug}`);
      for (const p of l.puppies) {
        const k = pups.get(p.id);
        if (k && !out.dogs[k]) out.dogs[k] = siteAddress(env, site.subdomain, `/litters/${l.slug}/${p.slug}`);
      }
    }
  }
  return out;
}
