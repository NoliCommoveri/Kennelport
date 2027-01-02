// Display and timing rules (docs/plans/site-builder.md, step 1): how a site shows
// what it holds, set by the owner per site in her admin view of the Site Manager.
// The site stores what KennelOS sends unchanged; these decide how it reads. Every
// default is today's behaviour, so a site is unchanged until the owner changes a
// rule, and a rule added later starts as today's behaviour too (decision 14).
//
// A site keeps only what the owner changed (site_builds.build); rulesFor() lays
// that over the defaults. The published snapshot carries the whole result, so
// rendering stays pure. An older snapshot without it renders with the defaults.

import { pupStatus, PUPPY_STATUSES, PILL_KEYS, pillKey } from './model.js';

// The pup statuses the KennelOS package carries, in its words. A site stores
// `undecided` as 'coming_soon' (kennelos/bundle.js PUPPY_STATUS). There is no
// `reserved`: a pup with an open sale is Placed in KennelOS, and one stored as
// reserved before reads as placed (content/model.js pupStatus).
export const PUP_STATUSES = ['available', 'placed', 'staying', 'undecided', 'hidden'];
export const ruleKey = (status) => (status === 'coming_soon' ? 'undecided' : pupStatus(status));
// The status rows the owner sets: KennelOS's, and `not_open`, worked out here at
// render (render/parts.js pupRuleKey): an available pup in a born litter whose
// deposits don't open yet. It always shows, as an available pup does (whether it
// shows is decided at publish, and it moves on to available on the day by itself),
// and it can't be an older puppy (its litter isn't ready yet).
export const STATUS_ROWS = ['available', 'not_open', ...PUP_STATUSES.filter((k) => k !== 'available')];
export const NOT_OPEN_FIXED = ['show', 'older'];

// What each one stands for in KennelOS (docs/plans/done/linked-sample.md, raw or summary).
export const STATUS_NOTES = {
  available: 'Available, with no open pick',
  not_open: 'Available, in a born litter whose deposits don\'t open yet (worked out here, on the day). {date} is the day they open',
  placed: 'Placed with a family, or sold and not yet home',
  staying: 'Kept: joining the breeder\'s program',
  undecided: 'Undecided, or no plan set',
  hidden: 'Health hold in KennelOS',
};

// A pill's colour is one of its scheme's (content/model.js PILL_KEYS; named per scheme
// in render/schemes.js). A stored Green or Brass outline (avail, res) reads as ok, held.

const st = (words, pill, ribbon, show, price, ask, fullreg, older, order) => ({ words, pill, ribbon, show, price, ask, fullreg, older, order });

// Fixed wording on the site (plan decision 15), by screen and group: [key, today's
// words, what it is]. Where the breeder rewords one today (the co-owned heading,
// the safe-payment notice), hers still wins; this is the default under hers.
export const WORDS = [
  ['dogs', 'The Dogs page', [
    ['dogs_all', 'All dogs', 'The filter: everyone'], ['girls', 'Girls', 'The filter and menu: girls'], ['boys', 'Boys', 'The filter and menu: boys'],
    ['flip_hint', 'Tap a card to turn it over; tap again to turn it back.', 'Under the cards'],
  ]],
  ['dogs', 'Up and coming', [
    ['upcoming_eyebrow', 'Our next generation', 'Eyebrow'], ['upcoming_heading', 'Up and coming', 'Heading'],
    ['upcoming_lede', 'Young dogs we have kept, growing up with us.', 'Line under it'],
  ]],
  ['dogs', 'Looking for a home', [
    ['for_sale_eyebrow', 'Ready for a family', 'Eyebrow'], ['for_sale_heading', 'Looking for a home', 'Heading'],
    ['for_sale_lede', 'Grown dogs we are placing in a loving pet home.', 'Line under it'],
    ['for_sale_status', 'Looking for a home', 'On the dog\'s own page'], ['ask_dog', 'Ask about {name}', 'Its button ({name} is the dog\'s)'],
  ]],
  ['dogs', 'Co-owned', [
    ['co_owned_eyebrow', 'Co-owned', 'Eyebrow'], ['co_owned_heading', 'Shared with friends', 'Heading (the breeder can reword)'],
    ['co_owned_lede', 'Dogs we co-own, living with partner kennels.', 'Line under it (the breeder can reword)'],
    ['co_with', 'with {kennel}', 'On a card: the kennel a co-owned dog lives with ({kennel})'],
    ['co_unnamed', 'Lives with a partner kennel', 'On a card: a co-owned dog living with a kennel not named'],
  ]],
  ['dogs', 'Outside dogs', [
    ['outside_owner', 'Owned by {kennel}', 'On a card: an outside dog\'s owner ({kennel})'],
    ['outside_fact', 'Owned by', 'On an outside dog\'s page, in its facts'],
  ]],
  ['dogs', 'Family', [
    ['sire_fact', 'Sire', 'On a dog\'s page, in its facts'], ['dam_fact', 'Dam', 'On a dog\'s page, in its facts'],
    ['offspring_1', 'Offspring', 'On a dog\'s page: its sons and daughters on the site'],
    ['offspring_2', 'Grand offspring', 'On a dog\'s page: their sons and daughters'],
    ['offspring_3', 'Great-grand offspring', 'On a dog\'s page: the next generation'],
    ['offspring_4', 'Great-great-grand offspring', 'On a dog\'s page: the one after'],
  ]],
  // A dog's health results on its page; grouped by kind with the breeder's Group health
  // results by kind (sites.group_health), from KennelOS's test type (contract C5). A result
  // with no type (typed by her, or from a KennelOS before it sent types) goes under
  // the first line.
  ['dogs', 'Health results', [
    ['health_heading', 'Health testing', 'On a dog\'s page, over its health results'],
    ['health_genetic', 'Genetic testing', 'Grouped by kind: over its genetic results'],
    ['health_ofa', 'OFA / PennHIP', 'Grouped by kind: over its OFA and PennHIP results'],
    ['health_breed', 'Breed-specific testing', 'Grouped by kind: over its other tests (eyes, hearing, heart…)'],
  ]],
  // A dog's origin and pedigree (contract C4, C7): its Origin item on cards, and
  // its pedigree page.
  ['dogs', 'Origin and pedigree', [
    ['origin_label', 'Origin', 'On a card with the Origin item: its label'],
    ['origin_import', 'Import', 'Its words for an imported dog (then • and the country)'],
    ['origin_foreign', 'Foreign', 'For a dog that lives in another country (then • and the country)'],
    ['origin_ancestry', 'Import Ancestry', 'For a dog with an imported ancestor (then • and their countries)'],
    ['breakdown_link', 'See breakdown', 'Beside a dog\'s Origin: opens the countries its pedigree comes from'],
    ['breakdown_heading', 'Where {name}\'s pedigree comes from', 'Over that breakdown ({name} is the dog\'s)'],
    ['breakdown_based', 'Based on {name}\'s {count} ancestors {generations} generations back.', 'Under it ({count} and {generations} are filled in: 32, five)'],
    ['breakdown_parents', 'Based on {name}\'s parents.', 'Under it, where only the parents are known'],
    ['breakdown_also', 'Also in the pedigree', 'In it, before a country found only among nearer ancestors'],
    ['breakdown_unknown', 'Not known', 'In it, for ancestors whose country isn\'t known'],
    ['pedigree_heading', 'Pedigree', 'The link to a dog\'s pedigree, and over it'],
    ['pedigree_key', 'Highlighted dogs have titled or championed in their country', 'The key under a pedigree with a titled dog in it'],
  ]],
  ['dogs', 'Featured', [
    ['featured_meet', 'Meet {name}', 'A Featured block\'s button to the dog\'s or pup\'s own page ({name} is its name)'],
  ]],
  ['wording', 'Litter cards', [
    ['litter_current', 'Current litter', 'A current litter'], ['litter_coming', 'Coming up', 'Born, deposits not open yet'],
    ['litter_older', 'Older puppies', 'Past its going-home date'], ['litter_planned', 'Planned litter', 'Planned, with no label'],
    ['litter_past', 'Past litter', 'A past litter'], ['meet_puppies', 'Meet the puppies', 'Its link'], ['see_waitlist', 'See the waitlist', 'A planned litter\'s link'],
    ['ready_now', 'Ready now', 'Going home, once it has passed'],
    ['outside_litter', 'Bred by {kennel}', "On another kennel's litter (an outside litter): the kennel that bred it ({kennel})"],
    ['outside_litter_fact', 'Bred by', "On an outside litter's page, in its facts"],
  ]],
  // A litter card's small line by the litter's status in KennelOS (contract C2), in
  // place of the lines above. Empty (the default): the lines above, as before.
  ['wording', 'Litter cards, by status in KennelOS', [
    ['litter_kos_expected', '', 'Expected (empty: its plan label, else Planned litter)'],
    ['litter_kos_whelped', '', 'Whelped (empty: as above)'],
    ['litter_kos_weaning', '', 'Weaning (empty: as above)'],
    ['litter_kos_ready', '', 'Ready (empty: as above)'],
  ]],
  ['wording', 'The Puppies page', [
    ['older_eyebrow', 'Ready now', 'Over the older puppies'], ['upcoming_band_eyebrow', 'Coming up', 'Over upcoming litters'],
    ['upcoming_band_heading', 'Upcoming litters', 'Their heading'], ['upcoming_band_lede', 'Plans can change. Heat dates are estimates.', 'Their line'],
    ['soon_eyebrow', 'Born', 'Over litters available soon'], ['soon_heading', 'Available soon', 'Their heading'],
    ['soon_lede', 'Deposits open on the date on each litter.', 'Their line'],
    ['no_litters', 'No litters to show right now.', 'With nothing to show'], ['ask_puppy', 'Ask about this puppy', 'On a pup card'],
    ['ask_pup', 'Ask about {name}', 'On a puppy\'s own page ({name} is the pup\'s)'],
  ]],
  // The Family login page (/family-login): its two buttons and the line under each.
  ['wording', 'The Family login page', [
    ['login_waitlist', 'Waitlist Status Page', 'The button to the waitlist status page'],
    ['login_waitlist_line', 'For families waiting for their turn to bring home a puppy', 'Its line'],
    ['login_portal', 'Puppy Families', 'The button to the family portal'],
    ['login_portal_line', 'For families with one of our puppies; a lifetime of support beyond the sale', 'Its line'],
  ]],
  ['wording', 'Elsewhere', [
    ['swipe', 'Swipe or use the arrows.', 'Under How it works'], ['more_detail', 'More detail', 'A step\'s fold'],
    ['whats_included', 'What\'s included', 'An extras package\'s fold'], ['most_complete', 'most complete', 'The featured package'],
    ['ask_package', 'Ask about this package', 'A package\'s link'], ['ask_item', 'Ask about this', 'An extra\'s link'],
    ['more_details', 'More details', 'An extra\'s fold, on an Extras block'], ['weeks', 'weeks', 'After a package\'s weeks'],
    ['pay_fee', 'Application fee', 'Payment card, unless the breeder titles it'], ['pay_deposit', 'Puppy deposit', 'Payment card, unless the breeder titles it'],
    ['pay_payments', 'Payments', 'The payments between deposit and final payment (her payment methods)'], ['pay_final', 'Final payment', 'The last payment (her payment methods)'],
    ['family_login', 'Family login', 'The menu link'], ['copyright', '© {year} {kennel}', 'The footer ({year}, {kennel})'],
    ['safe_notice', "We'll never ask you to pay by gift card, wire transfer or into anyone else's account, and we only contact you from the details on this website. If someone asks you to, please tell us.", 'The safe-payment notice (the breeder can reword)'],
  ]],
];
const WORD_LIST = WORDS.flatMap(([, , rows]) => rows);

// How KennelOS's dog statuses sit on the site: [site status, up and coming, for sale].
export const DOG_PLACES = {
  breeding: ['active', 0, 0], upcoming: ['active', 1, 0], for_sale: ['active', 0, 1], retired: ['retired', 0, 0], remembered: ['remembered', 0, 0],
};
export const DOG_PLACE_WORDS = { breeding: 'Breeding dog', upcoming: 'Up and coming', for_sale: 'Looking for a home', retired: 'Retired', remembered: 'In memory' };
export const KOS_DOG_STATUSES = ['puppy', 'active_breeding', 'for_sale', 'retired_breeding', 'deceased'];
// A KennelOS puppy's disposition: which ones go on the site (rules.landing pup_*), the
// rest left off. Today's default is every one, as before KennelOS sent it.
export const PUP_DISPOSITIONS = ['keeping', 'available', 'placed', 'health_hold', 'undecided'];
export const PUP_DISPOSITION_WORDS = { keeping: 'Keeping', available: 'Available', placed: 'Placed', health_hold: 'Health hold', undecided: 'Undecided (or none set)' };
// A litter pup's status on the site from its KennelOS disposition (the pup_disposition
// section; rules.landing pupst_*). The defaults are what KennelOS worked out before it
// sent the disposition itself. A pup stored by status, as before.
export const PUP_STATUS_FROM = { keeping: 'staying', available: 'available', placed: 'placed', health_hold: 'hidden', undecided: 'coming_soon' };
export const PUPPY_STATUS_WORDS = { available: 'Available', placed: 'Placed (shows as Reserved)', staying: 'Joining the program', coming_soon: 'Still deciding', hidden: 'Hidden' };
// A KennelOS account's type (the account_type section): where a product of that type
// goes (rules.landing acct_*: Recommended products, or Getting your pup home), and the
// group a new one starts in (acct_group_*, empty for none; the group is hers after).
export const ACCOUNT_TYPES = ['registry', 'marketplace', 'supplier', 'health', 'insurance', 'software', 'form_service', 'payment_service', 'transport'];
export const ACCOUNT_TYPE_WORDS = {
  registry: 'Registry / club', marketplace: 'Puppy marketplace', supplier: 'Supplier / store', health: 'Health / testing lab', insurance: 'Insurance',
  software: 'Software / service', form_service: 'Form service', payment_service: 'Payment service', transport: 'Transport (flight nanny, ground)',
};
export const ACCOUNT_PLACES = { products: 'Recommended products', pickup: 'Getting your pup home' };

export const DEFAULT_RULES = {
  status: {
    available: st('Available', 'ok', false, true, true, true, true, true, 1),
    not_open: st('Available on {date}', 'ok', false, true, true, true, true, true, 1),
    placed: st('Reserved', 'held', true, true, false, false, false, false, 2),
    staying: st('Joining our program', 'held', false, true, false, false, false, false, 1),
    undecided: st('Still deciding', 'held', false, true, false, false, false, false, 1),
    hidden: st('', 'held', false, false, false, false, true, false, 1),
  },
  reg: { unset: 'Limited', limited: 'Limited', full: 'Full', ask: 'Ask about full registration' },
  price: { off: 'Contact us for pricing', style: 'range', price_label: 'Price', deposit_label: 'Deposit' },
  // An adult for sale's price: 'site' follows the breeder's "Show prices of extras
  // and adults"; 'always' or 'never' whatever that says.
  // The order of a dog's health result headings when she groups them by kind
  // (sites.group_health): four places, each one of HEALTH_KINDS, each used once.
  // sale_pill: the colour of a dog's "Looking for a home" pill on its page.
  // import_generations: how many generations back an imported ancestor makes a dog
  // import-descended (contract C4; at most the five KennelOS sends).
  // champion_generations: likewise for a champion ancestor (content/champions.js).
  // breakdown_chart: See breakdown's chart, a ring with words in the middle or filled.
  dogs: { sale_price: 'site', sale_pill: 'ok', health_kind_1: 'other', health_kind_2: 'genetic', health_kind_3: 'ofa', health_kind_4: 'breed', import_generations: 5,
    champion_generations: 5, breakdown_chart: 'ring',
    // How far back a foreign ancestor counts. home_country was the breeder's country, set
    // here by the owner until it became hers (sites.country, migration 0051): read only
    // from a snapshot published before that.
    home_country: '', foreign_generations: 3 },
  words: Object.fromEntries(WORD_LIST.map(([k, d]) => [k, d])),
  // Short names for health tests, on cards only (render/parts.js testName): the test's
  // name in lower case, to what a card shows (JHC for Juvenile Hereditary Cataract
  // (DNA)). Keyed by name, not by result, so KennelOS rewriting a result's name at
  // every update leaves them be; the result itself keeps its full name everywhere
  // else. Empty: every card shows the full name, as before.
  short: {},
  // Short names for registries, on cards only, the same way (AKC for American Kennel
  // Club (AKC)): keyed by the registry as written, in lower case (testKey).
  regshort: {},
  format: { date: 'mdy', day: 'md', sex: 'female_male', counts: 'girls_boys', currency: '$', currency_after: false, cents: false },
  // How KennelOS data lands (kennelos/bundle.js), for each new record.
  landing: {
    health_display: 'normal_only', show_placed: true, show_prices: 'kos_prices',
    // A dog's health results: kept in her order ('hers'), or KennelOS's at every update.
    health_order: 'hers',
    name_pair: '{dam} × {sire}', name_dam: "{dam}'s litter", name_heat: "{dam}'s next litter", name_none: 'Our next litter', name_upcoming: 'Upcoming litter',
    label_heat: 'Upcoming heat', label_pairing: 'Planned pairing',
    dog_puppy: 'upcoming', dog_active_breeding: 'breeding', dog_for_sale: 'for_sale', dog_retired_breeding: 'retired', dog_deceased: 'remembered',
    pup_keeping: true, pup_available: true, pup_placed: true, pup_health_hold: true, pup_undecided: true,
    ...Object.fromEntries(PUP_DISPOSITIONS.map((k) => [`pupst_${k}`, PUP_STATUS_FROM[k]])),
    ...Object.fromEntries(ACCOUNT_TYPES.map((k) => [`acct_${k}`, k === 'transport' ? 'pickup' : 'products'])),
    ...Object.fromEntries(ACCOUNT_TYPES.map((k) => [`acct_group_${k}`, ''])),
    new_at: 'end',
  },
};

export const DEFAULT_TIMING = {
  // Days a litter off the site is kept before it is deleted (kennelos/clock.js).
  litter_days: 30,
  // An available pup becomes an older puppy this many days after its litter's
  // going-home date (1: the day after).
  older_after: 1,
  // "Available on {date}" becomes "Available" this many days after the litter's
  // deposits date (0: on the day).
  deposits_after: 0,
};

// What a value may be, for checking the editor's form and stored builds.
const TEXT = (max, req = false) => ({ t: 'text', max, req });
const STATUS_FIELDS = {
  words: TEXT(40), pill: { t: 'enum', values: PILL_KEYS }, ribbon: { t: 'bool' }, show: { t: 'bool' }, price: { t: 'bool' },
  ask: { t: 'bool' }, fullreg: { t: 'bool' }, older: { t: 'bool' }, order: { t: 'int', min: 1, max: 4 },
};
const REG_FIELDS = { unset: TEXT(30), limited: TEXT(30, true), full: TEXT(30, true), ask: TEXT(60, true) };
const PRICE_FIELDS = {
  off: TEXT(60, true), style: { t: 'enum', values: ['range', 'from'] }, price_label: TEXT(30, true), deposit_label: TEXT(30, true),
};
// Its words were the price rules' `before` ("Available on {date}"), so they may be as long.
const NOT_OPEN_WORDS = TEXT(60);
// A health result heading by kind: its words key (rules.words) and KennelOS's test
// type ('other': a result with no type).
export const HEALTH_KINDS = { other: ['health_heading', null], genetic: ['health_genetic', 'genetic_test'], ofa: ['health_ofa', 'ofa_pennhip'], breed: ['health_breed', 'breed_specific_test'] };
export const HEALTH_KIND_PLACES = ['health_kind_1', 'health_kind_2', 'health_kind_3', 'health_kind_4'];
const DOG_FIELDS = {
  sale_price: { t: 'enum', values: ['site', 'always', 'never'] },
  sale_pill: { t: 'enum', values: PILL_KEYS },
  ...Object.fromEntries(HEALTH_KIND_PLACES.map((k) => [k, { t: 'enum', values: Object.keys(HEALTH_KINDS) }])),
  import_generations: { t: 'int', min: 1, max: 5 },
  champion_generations: { t: 'int', min: 1, max: 5 },
  breakdown_chart: { t: 'enum', values: ['ring', 'pie'] },
  home_country: TEXT(60), foreign_generations: { t: 'int', min: 1, max: 5 },
};
// A litter card's line by KennelOS status may be empty: the usual line then.
const WORD_FIELDS = Object.fromEntries(WORD_LIST.map(([k, d]) => [k, { t: 'text', max: k === 'safe_notice' ? 400 : 120, req: !k.startsWith('litter_kos_'),
  needs: d.includes('{name}') ? '{name}' : null }]));
export const DATE_STYLES = { mdy: 'December 12, 2026', dmy: '12 December 2026', short: 'Dec 12, 2026' };
export const DAY_STYLES = { md: 'December 12', dm: '12 December', short: 'Dec 12' };
export const SEX_STYLES = { female_male: 'Female and Male', girl_boy: 'Girl and Boy' };
export const COUNT_STYLES = { girls_boys: '2 girls, 1 boy', females_males: '2 females, 1 male' };
const FORMAT_FIELDS = {
  date: { t: 'enum', values: Object.keys(DATE_STYLES) }, day: { t: 'enum', values: Object.keys(DAY_STYLES) },
  sex: { t: 'enum', values: Object.keys(SEX_STYLES) }, counts: { t: 'enum', values: Object.keys(COUNT_STYLES) }, currency: TEXT(4, true), currency_after: { t: 'bool' }, cents: { t: 'bool' },
};
const PLACE = { t: 'enum', values: Object.keys(DOG_PLACES) };
const LANDING_FIELDS = {
  health_display: { t: 'enum', values: ['normal_only', 'all', 'none'] }, health_order: { t: 'enum', values: ['hers', 'kennelos'] }, show_placed: { t: 'bool' }, show_prices: { t: 'enum', values: ['kos_prices', 'off'] },
  name_pair: { t: 'text', max: 60, req: true, needs: '{dam}' }, name_dam: { t: 'text', max: 60, req: true, needs: '{dam}' },
  name_heat: { t: 'text', max: 60, req: true, needs: '{dam}' }, name_none: TEXT(60, true), name_upcoming: TEXT(60, true),
  label_heat: TEXT(40, true), label_pairing: TEXT(40, true),
  ...Object.fromEntries(KOS_DOG_STATUSES.map((k) => [`dog_${k}`, PLACE])),
  ...Object.fromEntries(PUP_DISPOSITIONS.map((k) => [`pup_${k}`, { t: 'bool' }])),
  ...Object.fromEntries(PUP_DISPOSITIONS.map((k) => [`pupst_${k}`, { t: 'enum', values: PUPPY_STATUSES }])),
  ...Object.fromEntries(ACCOUNT_TYPES.map((k) => [`acct_${k}`, { t: 'enum', values: Object.keys(ACCOUNT_PLACES) }])),
  ...Object.fromEntries(ACCOUNT_TYPES.map((k) => [`acct_group_${k}`, TEXT(40)])),
  new_at: { t: 'enum', values: ['end', 'start'] },
};
const PARTS = { dogs: DOG_FIELDS, words: WORD_FIELDS, format: FORMAT_FIELDS, landing: LANDING_FIELDS };

const TIMING_FIELDS = {
  litter_days: { t: 'int', min: 1, max: 365 }, older_after: { t: 'int', min: 0, max: 365 }, deposits_after: { t: 'int', min: 0, max: 90 },
};

export class RuleError extends Error {}

function clean(f, v, name) {
  switch (f.t) {
    case 'bool': return v === true || v === 'on' || v === '1' || v === 1;
    case 'int': {
      const n = Number(String(v ?? '').trim());
      if (!Number.isInteger(n) || n < f.min || n > f.max) throw new RuleError(`${name}: a whole number from ${f.min} to ${f.max}.`);
      return n;
    }
    case 'enum':
      if (!f.values.includes(v)) throw new RuleError(`${name}: not one of the choices.`);
      return v;
    default: {
      const s = String(v ?? '').replace(/\s+/g, ' ').trim();
      if (s.length > f.max) throw new RuleError(`${name}: at most ${f.max} characters.`);
      if (f.req && !s) throw new RuleError(`${name}: can't be empty.`);
      if (f.needs && !s.includes(f.needs)) throw new RuleError(`${name}: needs ${f.needs} in it.`);
      return s;
    }
  }
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Only what differs from the defaults, so a later default for a new setting still
// reaches the site.
function diff(full, base) {
  const out = {};
  for (const [k, v] of Object.entries(full)) {
    if (v && typeof v === 'object') {
      const d = diff(v, base[k]);
      if (Object.keys(d).length) out[k] = d;
    } else if (!same(v, base[k])) out[k] = v;
  }
  return out;
}

function over(base, changes) {
  const out = {};
  for (const [k, v] of Object.entries(base)) {
    const c = changes?.[k];
    out[k] = v && typeof v === 'object' ? over(v, c) : (c === undefined ? v : c);
  }
  return out;
}

// The site's rules: its changes over the defaults. Unknown keys are dropped.
export function rulesFor(build) {
  const b = build ?? {};
  const rules = over(DEFAULT_RULES, carried(b.rules));
  // Short names are an open list (any test name), not fixed keys: over() would drop them.
  rules.short = shortNames(b.rules?.short);
  rules.regshort = shortNames(b.rules?.regshort);
  return { rules, timing: over(DEFAULT_TIMING, b.timing) };
}

// A test's key in rules.short: its name, spaces evened and in lower case, so "BAER
// hearing" and "BAER Hearing" share one short name.
export const testKey = (name) => String(name ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
export const SHORT_MAX = 16;
const shortNames = (o) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {})
  .map(([k, v]) => [testKey(k), String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, SHORT_MAX)]).filter(([k, v]) => k && v));

// A rule that moved: the price rules' `before` became the not_open row's words; and a
// status row's Green or Brass outline is the scheme's ok or held.
function carried(r) {
  if (r?.status) r = { ...r, status: Object.fromEntries(Object.entries(r.status).map(([k, v]) => [k, v?.pill ? { ...v, pill: pillKey(v.pill) } : v])) };
  const before = r?.price?.before;
  if (!before || r.status?.not_open?.words !== undefined) return r;
  return { ...r, status: { ...r.status, not_open: { ...r.status?.not_open, words: before } } };
}

// One screen's parts from its form (names like words.girls), laid over the site's
// rules as they stand; a switch missing from the form is off. The Pups screen is
// rulesFromForm, below.
export const SCREEN_PARTS = { dogs: ['dogs', 'words'], wording: ['words'], formats: ['format'], kennelos: ['landing'] };
export function partsFromForm(screen, current, get) {
  const out = structuredClone(current);
  const wordsHere = new Set(WORDS.filter(([sc]) => sc === screen).flatMap(([, , rows]) => rows.map(([k]) => k)));
  for (const part of SCREEN_PARTS[screen]) {
    for (const [f, spec] of Object.entries(PARTS[part])) {
      if (part === 'words' && !wordsHere.has(f)) continue;
      out[part][f] = clean(spec, get(`${part}.${f}`), WORD_LIST.find(([k]) => k === f)?.[2] ?? f);
    }
  }
  // Dogs: each test's short name, from rows of a hidden test name (short_test.N) and
  // its box (short_name.N); an empty box has none. The whole list comes from the form.
  if (screen === 'dogs') {
    out.short = {};
    for (let i = 0; get(`short_test.${i}`) != null; i++) {
      const key = testKey(get(`short_test.${i}`));
      const s = String(get(`short_name.${i}`) ?? '').replace(/\s+/g, ' ').trim();
      if (s.length > SHORT_MAX) throw new RuleError(`Short name for ${get(`short_test.${i}`)}: at most ${SHORT_MAX} characters.`);
      if (key && s) out.short[key] = s;
    }
    // Registries' short names, the same way (short_reg.N, reg_short.N).
    out.regshort = {};
    for (let i = 0; get(`short_reg.${i}`) != null; i++) {
      const key = testKey(get(`short_reg.${i}`));
      const s = String(get(`reg_short.${i}`) ?? '').replace(/\s+/g, ' ').trim();
      if (s.length > SHORT_MAX) throw new RuleError(`Short name for ${get(`short_reg.${i}`)}: at most ${SHORT_MAX} characters.`);
      if (key && s) out.regshort[key] = s;
    }
  }
  if (out.dogs && new Set(HEALTH_KIND_PLACES.map((k) => out.dogs[k])).size !== HEALTH_KIND_PLACES.length) {
    throw new RuleError('Health result headings: put each heading in one place only.');
  }
  return out;
}
export const wordsOn = (screen) => WORDS.filter(([sc]) => sc === screen);

// The editor's form, as names like status.placed.words or timing.litter_days,
// to the full rules; a switch missing from the form is off.
export function rulesFromForm(get, current = DEFAULT_RULES) {
  const rules = { ...structuredClone(current), status: {}, reg: {}, price: {} };
  for (const k of STATUS_ROWS) {
    rules.status[k] = {};
    for (const [f, spec] of Object.entries(STATUS_FIELDS)) {
      if (k === 'not_open' && NOT_OPEN_FIXED.includes(f)) { rules.status[k][f] = DEFAULT_RULES.status.not_open[f]; continue; }
      rules.status[k][f] = clean(k === 'not_open' && f === 'words' ? NOT_OPEN_WORDS : spec, get(`status.${k}.${f}`), `${k}: ${f}`);
    }
    if (rules.status[k].show && !rules.status[k].words) throw new RuleError(`${k}: a pup that shows needs words.`);
  }
  for (const [f, spec] of Object.entries(REG_FIELDS)) rules.reg[f] = clean(spec, get(`reg.${f}`), `Registration: ${f}`);
  for (const [f, spec] of Object.entries(PRICE_FIELDS)) rules.price[f] = clean(spec, get(`price.${f}`), `Prices: ${f}`);
  return rules;
}

export function timingFromForm(get) {
  return Object.fromEntries(Object.entries(TIMING_FIELDS).map(([f, spec]) => [f, clean(spec, get(`timing.${f}`), f)]));
}

// The stored build after a change to one part ('rules' or 'timing').
export function withPart(build, part, full) {
  const base = part === 'rules' ? DEFAULT_RULES : DEFAULT_TIMING;
  const out = { ...(build ?? {}) };
  const d = diff(full, base);
  if (Object.keys(d).length) out[part] = d; else delete out[part];
  return out;
}

// How many settings differ from today's behaviour, for the admin's lists.
export function changedCount(build) {
  const count = (o) => Object.values(o ?? {}).reduce((n, v) => n + (v && typeof v === 'object' ? count(v) : 1), 0);
  return { rules: count(build?.rules), timing: count(build?.timing) };
}

// ---------- reading them, for the renderer and the litter clock ----------

const DAY = 86400000;
export const addDays = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

export async function loadBuild(env, siteId) {
  const row = await env.DB.prepare('SELECT build FROM site_builds WHERE site_id = ?').bind(siteId).first();
  if (!row?.build) return {};
  try { return JSON.parse(row.build); } catch { return {}; }
}

// draft: false for a change only the family portal reads (it reads the build live,
// portal/timing.js), so the website shows no change waiting to be published.
export async function saveBuild(env, siteId, build, { draft = true } = {}) {
  const t = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO site_builds (site_id, build, updated_at) VALUES (?, ?, ?)
      ON CONFLICT (site_id) DO UPDATE SET build = excluded.build, updated_at = excluded.updated_at`).bind(siteId, JSON.stringify(build), t),
    // A rule changes what the site shows: Publish carries it.
    ...(draft ? [env.DB.prepare('UPDATE sites SET draft_changed_at = ? WHERE id = ?').bind(t, siteId)] : []),
  ]);
}

export async function litterDaysFor(env, siteId) {
  return rulesFor(await loadBuild(env, siteId)).timing.litter_days;
}
