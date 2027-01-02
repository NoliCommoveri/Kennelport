// The content model: every field a breeder (or, in phase 1, the operator) can
// set, with its type and limits. One list, used by:
// - the content import and export in /ops (phase 1, content/io.js);
// - the snapshot builder (publish.js), which copies only these fields;
// - later, the manage app's forms (phase 2).
// A field not named here is never stored or published.

const S = (max, extra = {}) => ({ type: 'text', max, ...extra });
// Words the site shows only as typed (headings and the lines round them): left
// empty, nothing shows. Never set at all, the site's own words show (HOME_WORDS,
// blocks.js PAGE_HEADS, the owner's starting words), so no site changes the day
// this ships; an emptied one is kept as "" (cleanValue).
const CLR = { clear: true };
const ML = (max) => ({ type: 'text', max, multiline: true });
const DATE = { type: 'date' };
const URL_ = { type: 'url' };
const INT = (min, max) => ({ type: 'int', min, max });
const BOOL = { type: 'bool' };
const ENUM = (...values) => ({ type: 'enum', values });
// The colour schemes' ids (render/schemes.js holds the schemes themselves).
export const SCHEME_IDS = ['lawn', 'harbor', 'heather', 'clay', 'slate', 'midnight', 'tuxedo'];
// Pills on her site (a pup's status, tags, a dog looking for a home): how they're drawn,
// one style for the site (sites.pill_style), and the colour each one has: one of its
// scheme's colours, by palette key (render/schemes.js names them per scheme).
export const PILL_STYLES = Object.freeze({ dot: 'Dot', ribbon: 'Ribbon tag', capsule: 'Outlined capsule', chip: 'Soft chip', wave: 'Wavy ribbon', satin: 'Wavy ribbon, satin' });
export const PILL_KEYS = Object.freeze(['accent', 'brass', 'ok', 'held', 'ink', 'muted']);
// Before colours were the scheme's: Green and Brass outline (they drew as ok and held).
const PILL_WAS = { avail: 'ok', res: 'held' };
export const pillKey = (v, fallback = 'held') => (PILL_KEYS.includes(v) ? v : PILL_WAS[v] ?? fallback);

export const SITE_FIELDS = {
  kennel_name: S(80, { required: true }),
  tagline: S(80),
  blurb: ML(300),
  breed: S(60),
  // Her own country, as KennelOS writes countries (English names): a dog from anywhere
  // else reads Foreign. Starts as United States (migration 0051).
  country: S(60),
  monogram: S(3),
  logo_photo_id: { type: 'photo' },
  town: S(60),
  region: S(60),
  contact_email: { type: 'email' },
  contact_phone: S(30),
  facebook_url: URL_,
  facebook_label: S(80),
  instagram_url: URL_,
  scheme: { ...ENUM(...SCHEME_IDS), ui: 'scheme' },
  dark_mode: ENUM('auto', 'light_only'),
  show_other_prices: BOOL,
  // A dog's health results grouped by kind on its page (KennelOS's test type).
  group_health: BOOL,
  // The flag on a dog's card (render/flags.js): on unless she turns it off (migration 0054).
  show_flags: BOOL,
  // How her site draws its pills (PILL_STYLES); the owner sets it in the build tools.
  pill_style: ENUM(...Object.keys(PILL_STYLES)),
};

export const PARTNERS_PER_DOG = 10;
export const PARTNER_FIELDS = {
  name: S(80, { required: true }),
  url: { type: 'url' },
  photo_id: { type: 'photo' },
};

export const DOG_FIELDS = {
  slug: { type: 'slug', required: true },
  call_name: S(40, { required: true }),
  registered_name: S(120),
  registry: S(80),
  sex: { ...ENUM('female', 'male'), required: true },
  role: S(30),
  color: S(40),
  weight: S(20),
  date_of_birth: DATE,
  titles: S(120),
  bio: ML(600),
  photo_id: { type: 'photo' },
  status: ENUM('active', 'retired', 'remembered'),
  upcoming: BOOL,
  for_sale: BOOL,
  price: INT(0, 100000),
  died_on: DATE,
  health_display: ENUM('normal_only', 'all', 'none'),
  show_on_site: BOOL,
  // Co-owned (docs/plans/done/co-owned-dogs.md): lives_away, living with one of its
  // co-owners, puts it in the Dogs page's Co-owned section only. Its partner
  // kennels by name here (the import's way, like a litter's dam by slug); the
  // forms name them by id (records.js).
  co_owned: BOOL,
  lives_away: BOOL,
  // Hers, but not home yet (migration 0053): still with its breeder or a trainer. In none
  // of the Dogs page's groups; a Dog cards block asks for it by Lives.
  not_home: BOOL,
  lives_with: S(80),
  co_owned_with: { type: 'list', max: PARTNERS_PER_DOG, itemMax: 80 },
  // An outside dog (migration 0029): another kennel's, like a stud she bred to.
  // Never in her own groups or on Home; a litter can name it as dam or sire.
  outside: BOOL,
  owner_name: S(80),
  owner_url: URL_,
  // Its parents (migration 0030): a dog on the site by slug here (the forms use ids,
  // records.js), or a name typed for one that isn't.
  sire: { type: 'dogref' },
  dam: { type: 'dogref' },
  sire_name: S(60),
  dam_name: S(60),
  // Its origin (migration 0034, docs/plans/kennelos-contract.md C4): KennelOS's with
  // the origin section, else hers. The country only while Imported is ticked.
  imported: BOOL,
  import_country: S(60),
  // Where it's from, imported or not (the origin_country section, else hers).
  country_of_origin: S(60),
  // Its breed: KennelOS's where it sent one (the lineage section, C7), else hers.
  breed: S(60),
  // Hers: leave this dog out of Import-descended, for a pedigree known only in part.
  import_descended_off: BOOL,
  // Hers: leave this dog out of Champion-descended, likewise.
  champion_descended_off: BOOL,
  // Its pedigree page on, and its registration number, shown only there (migration 0053).
  show_pedigree: BOOL,
  registration_number: S(40),
};

// A partner kennel (docs/plans/done/co-owned-dogs.md): one her co-owned dogs are shared
// with. Its logo is a photo on the site, uploaded or copied from its badge code.
export const PARTNERS_MAX = 50;

export const HEALTH_FIELDS = {
  test: S(60, { required: true }),
  result: S(60, { required: true }),
  normal: BOOL,
  date: DATE,
  verify_url: URL_,
  // KennelOS's test type, or the breeder's choice on a result of its own; what Group
  // health results by kind sorts by. `open`: one KennelOS adds later is kept.
  test_type: { ...ENUM('genetic_test', 'ofa_pennhip', 'breed_specific_test'), open: 30 },
  show: BOOL,
};

export const LITTER_FIELDS = {
  slug: { type: 'slug', required: true },
  name: S(80, { required: true }),
  stage: { ...ENUM('planned', 'current', 'past'), required: true },
  plan_label: S(40),
  dam: { type: 'dogref' },
  sire: { type: 'dogref' },
  dam_name: S(60),
  sire_name: S(60),
  // Hers, over the breed its parents give (content/breeds.js); empty: the parents'.
  breed: S(60),
  born_on: DATE,
  ready_on: DATE,
  expected_label: S(60),
  ready_label: S(60),
  deposits_on: DATE,
  summary: ML(400),
  price_female: INT(0, 100000),
  price_male: INT(0, 100000),
  full_reg_female: INT(0, 100000),
  full_reg_male: INT(0, 100000),
  deposit_female: INT(0, 100000),
  deposit_male: INT(0, 100000),
  price_note: S(200),
  show_prices: BOOL,
  show_placed: BOOL,
  ask_full_reg: BOOL,
  show_puppy_photos: BOOL,
  show_on_site: BOOL,
  // An outside litter (migration 0048, docs/plans/done/outside-litters.md): another
  // kennel's, like foster puppies she raises. Only where a block asks for it; bred by
  // outside_name (its website outside_url); its waitlist buttons open
  // outside_waitlist_url.
  outside: BOOL,
  outside_name: S(80),
  outside_url: URL_,
  outside_waitlist_url: URL_,
};
// The litter's figures (plan 3.2): KennelOS's while Use my KennelOS prices is on.
export const LITTER_PRICE_FIELDS = ['price_female', 'price_male', 'full_reg_female', 'full_reg_male', 'deposit_female', 'deposit_male'];

export const PUPPY_STATUSES = ['available', 'placed', 'staying', 'coming_soon', 'hidden'];
// A status no longer offered, read as the one that replaced it: `reserved` became
// `placed` (docs/plans/kennelos-contract.md, "No reserved"). Stored pups aren't
// rewritten; each reads as placed and is saved as placed the next time.
export const PUPPY_STATUS_WAS = { reserved: 'placed' };
export const pupStatus = (s) => (Object.hasOwn(PUPPY_STATUS_WAS, s ?? '') ? PUPPY_STATUS_WAS[s] : s);

export const PUPPY_FIELDS = {
  slug: { type: 'slug', required: true },
  name: S(40, { required: true }),
  collar: S(30),
  sex: { ...ENUM('female', 'male'), required: true },
  color: S(40),
  status: { ...ENUM(...PUPPY_STATUSES), was: PUPPY_STATUS_WAS },
  registration: ENUM('limited', 'full'),
  registry: S(80),
  price: INT(0, 100000),
  bio: ML(400),
  photo_id: { type: 'photo' },
  more_photos_url: URL_,
};

export const REVIEW_FIELDS = {
  quote: { ...ML(1500), required: true },
  rating: INT(1, 5),
  first_name: S(60, { required: true }),
  town: S(60),
  puppy_name: S(40),
  home_month: { type: 'month' },
  topic: S(30),
  photo_id: { type: 'photo' },
  status: ENUM('approved', 'hidden'),
};

export const STEP_FIELDS = {
  heading: S(80, CLR),
  body: ML(400),
  detail: ML(800),
  pay_link: BOOL,
};

export const EXPANDER_PAGES = ['policies', 'faq', 'waitlist_help'];
export const EXPANDER_FIELDS = {
  heading: S(120, { required: true }),
  body: { ...ML(2000), required: true },
  start_open: BOOL,
};

// Where else a question from the FAQ shows (plan 3.9): the same question, drawn
// the same way, at the top of the pages she picks, as well as on the FAQ page.
// Her first use was "What is the difference between limited and full
// registration?" at the top of every litter's page. The key is the page or the
// kind of page; the words are what the manage app calls it.
export const FAQ_PLACES = {
  home: 'Home page',
  dogs: 'All our dogs page',
  dog: "Every dog's profile",
  litters: 'Puppies page',
  litter: "Every litter's page",
  puppy: "Every puppy's profile",
  extras: 'Extras page',
  how_it_works: 'The steps page',
  waitlist: 'Waitlist page',
  contact: 'Contact page',
  pickup: 'Getting your pup home page',
};
export const FAQ_PLACE_KEYS = Object.keys(FAQ_PLACES);
// Since site builder 3.6 (docs/plans/site-builder.md) the owner can put a FAQ spot or
// a badge row on any page, a page of hers included, and on each kind of profile
// page; a question or a badge can go to any of them. These are the code's pages and
// profiles, in the order the breeder's tick boxes list them; a page of the owner's
// is its own key (CUSTOM_KEY, below). Which of them a site offers is the owner's
// (content/blocks.js spotPlaces): FAQ_PLACES and BADGE_PLACES are today's.
export const PLACE_KEYS = ['home', 'about', 'reviews', 'contact', 'dogs', 'litters', 'older', 'albums', 'how_it_works', 'extras', 'products', 'pickup', 'policies', 'faq', 'waitlist', 'waitlist_help', 'dog', 'litter', 'puppy'];
export const PLACES_MAX = 60;
// A question she has placed everywhere still fits in one list; the cap is only
// there so a bad import can't store an endless one.
export const FAQ_FIELDS = {
  ...EXPANDER_FIELDS,
  places: { type: 'list', item: 'place', spot: 'faq', max: PLACES_MAX },
};

export const EXTRA_FIELDS = {
  kind: { ...ENUM('item', 'homegoing'), required: true },
  grp: S(40),
  name: S(80, { required: true }),
  description: ML(600),
  // Hers (migration 0038): her description on the website, over KennelOS's; and
  // the words behind "More details" on an Extras block.
  site_description: ML(600),
  details: ML(2000),
  photo_id: { type: 'photo' },
  price_from: INT(0, 100000),
  price_to: INT(0, 100000),
  weeks: INT(1, 52),
  lead_in: S(120),
  checklist: { type: 'list', max: 30, itemMax: 120 },
  closing: ML(400),
  featured: BOOL,
  // Hers (migration 0037): off, it leaves the public site and stays in the portal.
  show_on_site: BOOL,
};

// Recommended products (the /recommended page): food, gear and the like she
// suggests, each with an optional referral link and code. Up to HOME_BADGES_MAX
// with home_badge on also show as a logo right under the banner on Home, linked
// the same way.
//
// image_url: the brand's own picture, shown straight from the brand (hotlinked,
// as its referral program intends), only from these addresses; every page lets
// browsers load pictures from them and nowhere else (site.js SITE_CSP). A
// picture from anywhere else is copied onto the site as photo_id (badgeCode.js).
// Adding a brand means adding its address here.
export const HOME_BADGES_MAX = 2;
// Badges on other pages (her ask, 2026-11-05): a product's logo, with its web
// address under it, in a badge row on the pages she ticks. At most
// HOME_BADGES_MAX per page, like Home. The key is the page or the kind of page;
// the words are what the manage app calls it. Where each page puts its row is
// in render/pages.js (badgeRow).
export const BADGE_PLACES = {
  pickup: 'Getting your pup home page',
  litters: 'Puppies page',
  litter: "Every litter's page",
  puppy: "Every puppy's profile",
  extras: 'Extras page',
  how_it_works: 'The steps page',
  waitlist: 'Waitlist page',
  about: 'Our story page',
  contact: 'Contact page',
};
export const BADGE_PLACE_KEYS = Object.keys(BADGE_PLACES);
export const BRAND_IMAGE_ORIGINS = ['https://tlcpetpro.com'];
export const brandImageOk = (url) => {
  try { return BRAND_IMAGE_ORIGINS.includes(new URL(url).origin); } catch { return false; }
};
export const PRODUCT_FIELDS = {
  name: S(80, { required: true }),
  grp: S(40),
  description: ML(600),
  photo_id: { type: 'photo' },
  image_url: URL_,
  link_url: URL_,
  link_label: S(40),
  code: S(40),
  code_note: S(120),
  website_url: URL_,
  home_badge: { ...BOOL, spot: 'home' },
  badge_places: { type: 'list', item: 'place', spot: 'badges', max: PLACES_MAX },
  transport: BOOL,
  // Hers (migration 0037): off, it leaves the public site and stays in the portal.
  show_on_site: BOOL,
};
// A product's address under its badge: its website, else its link, as a bare
// host ("skynanny.com"). null when neither reads as a web address.
export function badgeAddress(x) {
  for (const v of [x?.website_url, x?.link_url]) {
    try { if (v) return new URL(v).hostname.replace(/^www\./, ''); } catch { /* next */ }
  }
  return null;
}

// The Home collage (top of the page): pre-drawn layouts, each a list of box
// shapes in box order. The breeder picks a layout, then a photo for each box, so
// a wide photo goes in a wide box and isn't cut off at both sides. With fewer
// photos than boxes, the site uses the layout for that many (collageLayout).
export const BOX_SHAPES = { wide: 'wide', tall: 'tall', square: 'square' };
export const COLLAGE_LAYOUTS = {
  one_wide: { label: 'One wide photo', boxes: ['wide'] },
  one_tall: { label: 'One tall photo', boxes: ['tall'] },
  two_tall: { label: 'Two tall, side by side', boxes: ['tall', 'tall'] },
  two_wide: { label: 'Two wide, one above the other', boxes: ['wide', 'wide'] },
  tall_two_wide: { label: 'One tall, two wide beside it', boxes: ['tall', 'wide', 'wide'] },
  wide_two_square: { label: 'One wide, two square below', boxes: ['wide', 'square', 'square'] },
  four_square: { label: 'Four square', boxes: ['square', 'square', 'square', 'square'] },
};
export const FOCUS = ['top', 'middle', 'bottom'];
// How the collage's boxes are framed, in the scheme's own colours: a soft mat, the
// mat with a brass inner rule, a leafy vine round each photo ('sprig'), or
// bare photos.
export const FRAMES = ['mat', 'double', 'sprig', 'none'];

// The layout the site draws for `count` photos: the chosen one when it has that
// many boxes, else one for that many (keeping the chosen first box's shape where
// it can), else none.
export function collageLayout(layout, count) {
  const chosen = COLLAGE_LAYOUTS[layout];
  if (chosen && chosen.boxes.length === count) return layout;
  const first = chosen?.boxes[0];
  switch (count) {
    case 0: return null;
    case 1: return first === 'tall' ? 'one_tall' : 'one_wide';
    case 2: return chosen && chosen.boxes.slice(0, 2).every((b) => b === 'wide') ? 'two_wide' : 'two_tall';
    case 3: return first === 'wide' ? 'wide_two_square' : 'tall_two_wide';
    default: return 'four_square';
  }
}

// Home blocks (plan 3.12): fixed order; each has an On switch and these keys.
export const HOME_BLOCKS = {
  hero: {
    banner_photo_id: { type: 'photo' }, banner_focus: { ...ENUM(...FOCUS), default: 'middle' },
    eyebrow: S(60, CLR), headline: S(80, CLR), script: S(60, CLR), intro: ML(400),
    layout: { type: 'layout', values: Object.keys(COLLAGE_LAYOUTS) },
    frame: { ...ENUM(...FRAMES), default: 'mat' },
    photos: { type: 'list', max: 4, item: 'photo', boxes: true },
    focus: { type: 'list', max: 4, item: 'focus' },
    primary_label: S(30), secondary_label: S(30),
  },
  facts: { items: { type: 'pairs', max: 3, keyMax: 12, valueMax: 30 } },
  story: {
    photo_id: { type: 'photo' }, photo_frame: { ...ENUM(...FRAMES), default: 'none' }, eyebrow: S(60, CLR), heading: S(80, CLR), script: S(40, CLR), text: ML(800),
    features: { type: 'features', max: 3 }, link_label: S(40),
  },
  dogs: { eyebrow: S(60, CLR), heading: S(80, CLR), lede: S(200, CLR), link_label: S(40) },
  litters: { eyebrow: S(60, CLR), heading: S(80, CLR), link_label: S(40) },
  reviews: { eyebrow: S(60, CLR), heading: S(80, CLR), link_label: S(40) },
  waitlist: { heading: S(80, CLR), line: { ...ML(240), ...CLR }, button_label: S(30) },
};
// Home's blocks' own words, where she has set none (the hero's headline is her
// kennel's name). Her forms show them, so what's in the box is what shows.
export const HOME_WORDS = {
  dogs: { eyebrow: 'Our dogs', heading: 'Meet our dogs' },
  litters: { eyebrow: 'Litters', heading: 'Current and upcoming' },
  reviews: { eyebrow: 'Families', heading: 'What our families say' },
  waitlist: { heading: 'Hoping for a puppy of your own?' },
};
export const HOME_BLOCK_ORDER = Object.keys(HOME_BLOCKS);

// How to pay (plan 3.9): the application fee and the deposit, each its own card on
// the waitlist page, off until the breeder turns it on. Methods are [method,
// details] pairs ("Venmo", "@ak-bostons"). Amounts aren't fields: they follow the
// prices rule (3.2) and appear only if typed into the wording.
export const PAYMENT_KINDS = ['application_fee', 'deposit'];
export const PAYMENT_FIELDS = {
  show_on_site: BOOL,
  // Her KennelOS payment methods for this card's stage (C11) on the card; on unless she
  // switches it off (records.js getPayment), when the card shows its link and note as before.
  show_methods: BOOL,
  title: S(60),
  due_note: ML(240),
  methods: { type: 'pairs', max: 6, keyMax: 24, valueMax: 160, placeholders: ['Venmo', '@your-handle'], names: ['way', 'details'] },
  note: S(200),
  pay_url: URL_,
  pay_label: S(40),
};
// Her payment methods from KennelOS (Website Contract C11, section pay_methods): each
// method she accepts, once, in her order, with the stages of a sale she takes it for.
// Kept in pay_methods (migration 0047), not in a payment card's content; the site
// draws them on the fee and deposit cards (and the Ways to pay block, planned in
// docs/plans/payment-blocks.md).
export const PAY_STAGES = ['application_fee', 'deposit', 'payments', 'final_payment'];
export const PAY_METHODS_MAX = 12;
// With section pay_charges (C13): `key`, KennelOS's stable key for the method, and
// `pays`, the kinds of charge it may pay on the payments after the deposit. The fee
// and the deposit pay only themselves, so only these two stages are in `pays`. And
// `discount`: her payment-method discount's name on a method she discounts.
export const PAY_METHOD_KEYS = ['label', 'url', 'note', 'stages', 'key', 'pays', 'discount'];
export const PAY_KINDS = ['price', 'boarding', 'transport', 'extras'];
export const PAY_CHARGE_STAGES = ['payments', 'final_payment'];
export const PAY_NOTE_MAX = 1000;
// → the list as kept ([] for none), each { label, url, note, stages, key, pays, discount }
// (key, pays and discount null when not sent). A link that fails the link check is dropped, a stage or a
// kind of charge KennelPort doesn't know is dropped, `pays` keeps only stages the method
// is taken for, a method whose key came already is dropped, and a method left with no
// stage, or with neither link nor note, is dropped; anything else wrong refuses.
export function cleanPayMethods(v, path) {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new ContentError(path, 'must be a list');
  if (v.length > PAY_METHODS_MAX) throw new ContentError(path, `at most ${PAY_METHODS_MAX}`);
  const out = [];
  v.forEach((m, i) => {
    const at = `${path}[${i}]`;
    if (!m || typeof m !== 'object' || Array.isArray(m)) throw new ContentError(at, 'must be an object');
    for (const k of Object.keys(m)) if (!PAY_METHOD_KEYS.includes(k)) throw new ContentError(`${at}.${k}`, 'not a known field');
    const label = cleanValue({ type: 'text', max: 60, required: true }, m.label, `${at}.label`);
    let url = null;
    try { url = cleanValue(URL_, m.url, `${at}.url`); } catch (err) { if (!(err instanceof ContentError)) throw err; }
    const note = cleanValue({ type: 'text', max: 1000, multiline: true }, m.note, `${at}.note`);
    if (m.stages != null && !Array.isArray(m.stages)) throw new ContentError(`${at}.stages`, 'must be a list');
    const stages = PAY_STAGES.filter((st) => (m.stages ?? []).includes(st));
    const key = cleanValue({ type: 'text', max: 64 }, m.key, `${at}.key`);
    let pays = null;
    if (m.pays != null) {
      if (typeof m.pays !== 'object' || Array.isArray(m.pays)) throw new ContentError(`${at}.pays`, 'must be an object');
      pays = {};
      for (const st of PAY_CHARGE_STAGES) {
        const kinds = m.pays[st];
        if (kinds == null || !stages.includes(st)) continue;
        if (!Array.isArray(kinds)) throw new ContentError(`${at}.pays.${st}`, 'must be a list');
        const kept = PAY_KINDS.filter((k) => kinds.includes(k));
        if (kept.length) pays[st] = kept;
      }
    }
    const discount = cleanValue({ type: 'text', max: 120 }, m.discount, `${at}.discount`);
    if (key && out.some((x) => x.key === key)) return;
    if (stages.length && (url || note)) out.push({ label, url, note, stages, key, pays, discount });
  });
  return out;
}

// Her own words under each stage's choices (C13, payment.notes): { stage: text }, line
// breaks kept. A stage KennelPort doesn't know, or an empty note, is dropped.
export function cleanPayNotes(v, path) {
  if (v === undefined || v === null) return {};
  if (typeof v !== 'object' || Array.isArray(v)) throw new ContentError(path, 'must be an object');
  const out = {};
  for (const st of PAY_STAGES) {
    const note = cleanValue({ type: 'text', max: PAY_NOTE_MAX, multiline: true }, v[st], `${path}.${st}`);
    if (note) out[st] = note;
  }
  return out;
}

// The safe-payment notice: on by default (plan 3.12), in the breeder's words or
// the default (render/parts.js SAFE_NOTICE_TEXT).
export const SAFE_NOTICE_FIELDS = { enabled: BOOL, text: ML(400) };

// Albums (plan 3.1, phase 5): a gallery with its own address, optionally of one
// litter (named by slug here, by id in the manage app), its photos in order.
export const ALBUM_PHOTOS_MAX = 300;
export const ALBUM_FIELDS = {
  slug: { type: 'slug', required: true },
  title: S(80, { required: true }),
  description: ML(600),
  litter: { type: 'litterref' },
  cover_photo_id: { type: 'photo' },
  photos: { type: 'list', item: 'photo', max: ALBUM_PHOTOS_MAX },
  more_photos_url: URL_,
  show_on_site: BOOL,
};

// The application form (plan 3.8, 3.10; decision 26), for breeders who run their
// list by hand: name and email are always asked; then these questions, in order.
// Each type has a fixed shape on the site and a fixed check on the server
// (siteforms.js): a choice is one of its options; a litter is one of the site's
// planned or current litters, or "Any litter"; yes/no is Yes or No.
export const QUESTION_TYPES = ['text', 'paragraph', 'choice', 'yes_no', 'litter', 'phone', 'town'];
export const QUESTION_FIELDS = {
  type: { ...ENUM(...QUESTION_TYPES), required: true },
  label: S(120, { required: true }),
  hint: S(200),
  required: BOOL,
  options: { type: 'list', max: 12, itemMax: 60 },
};
// What cleanRecord can't check alone: a choice needs something to choose from,
// and only a choice has options.
export function checkQuestion(q, path) {
  if (q.type === 'choice' && (q.options?.length ?? 0) < 2) throw new ContentError(`${path}.options`, 'a choice needs at least two options, one per line');
  if (q.type !== 'choice') q.options = null;
  return q;
}

// Icons a story feature may use: the template's own set.
export const FEATURE_ICONS = ['shield', 'home', 'heart', 'star', 'paw', 'leaf'];

// Every page: its address, its menu group, whether it can be switched off, and
// the wording keys it has (plan 3.1, 3.12). Order within a group is this order.
const HEAD = { eyebrow: S(60, CLR), heading: S(80, CLR), lede: { ...ML(300), ...CLR } };
export const PAGES = {
  about:          { path: '/about', group: 'about', label: 'Our story', canHide: true, fields: { ...HEAD, photo_id: { type: 'photo' }, photo_frame: { ...ENUM(...FRAMES), default: 'none' }, text: ML(4000), facts: { type: 'pairs', max: 6, keyMax: 40, valueMax: 60 } } },
  reviews:        { path: '/reviews', group: 'about', label: 'Reviews', canHide: true, fields: { ...HEAD } },
  contact:        { path: '/contact', group: 'about', label: 'Contact', canHide: false, fields: { ...HEAD, location_note: S(160) } },
  dogs:           { path: '/dogs', group: 'residents', label: 'All our dogs', canHide: true, fields: { ...HEAD, co_owned_heading: S(80), co_owned_lede: S(200) } },
  litters:        { path: '/litters', group: 'puppies', label: 'Puppies', canHide: true, fields: { ...HEAD } },
  older:          { path: '/litters/older', group: 'puppies', label: 'Older puppies', canHide: true, fields: { ...HEAD } },
  how_it_works:   { path: '/how-it-works', group: 'how', label: 'The steps', canHide: true, fields: { ...HEAD } },
  extras:         { path: '/extras', group: 'how', label: 'Extras', canHide: true, fields: { ...HEAD, note: ML(300) } },
  products:       { path: '/recommended', group: 'how', label: 'Recommended products', canHide: true, fields: { ...HEAD, note: ML(300) } },
  // Getting your pup home (plan 3.5): her words on pickup and transport, and her
  // transport services as badges. Shown once one of her sections has words.
  pickup:         { path: '/pickup', group: 'how', label: 'Getting your pup home', canHide: true, fields: {
    ...HEAD,
    pickup_heading: S(80), pickup_text: ML(2000),
    transport_heading: S(80), transport_text: ML(2000),
    travel_heading: S(80), travel_text: ML(2000),
    badges_heading: S(80), badges_note: ML(300),
  } },
  policies:       { path: '/policies', group: 'how', label: 'Policies', canHide: true, fields: { ...HEAD } },
  faq:            { path: '/faq', group: 'how', label: 'FAQ', canHide: true, fields: { ...HEAD } },
  waitlist:       { path: '/waitlist', group: 'waitlist', label: 'Waitlist', canHide: true, fields: { ...HEAD, closed: BOOL, closed_message: ML(400), form_heading: S(80), form_intro: ML(300), offer_message: ML(600) } },
  albums:         { path: '/albums', group: 'puppies', label: 'Photo albums', canHide: true, fields: { ...HEAD } },
  waitlist_help:  { path: '/waitlist/help', group: 'waitlist', label: 'Using your status page', canHide: true, fields: { ...HEAD } },
  privacy:        { path: '/privacy', group: null, label: 'Privacy', canHide: false, fields: {} },
};

// A page the owner adds (docs/plans/site-builder.md, step 3; content/blocks.js): its
// key is x-<name>, so it never meets a page of the code's. The breeder switches it
// on or off, names it in the menu and words its heading, as for any page; its
// blocks are the owner's. A block the owner adds to any page has the same words,
// and its own switch (block_switches).
export const CUSTOM_KEY = /^x-[a-z0-9](?:[a-z0-9-]{0,40}[a-z0-9])?$/;
export const CUSTOM_PAGE = { canHide: true, fields: { ...HEAD } };
// The owner's own blocks (step 4) add a line, a button's words, the breeder's own
// outside link, phone or email for it, a photo and its caption (where the owner lets her).
export const ADDED_BLOCK_FIELDS = { ...HEAD, line: { ...ML(300), ...CLR }, label: S(40, CLR), url: { type: 'url' }, phone: S(30), email: { type: 'email' }, photo_id: { type: 'photo' }, photos: { type: 'list', max: 24, item: 'photo' }, focus: { type: 'list', max: 4, item: 'focus' }, caption: S(160, CLR), body: { ...ML(4000), ...CLR }, facts: { type: 'pairs', max: 4, keyMax: 40, valueMax: 240 }, cols: { type: 'pairs', max: 6, keyMax: 80, valueMax: 1500, valueMultiline: true } };

// The menu's five groups (plan 3.12), fixed.
export const MENU_GROUPS = [
  { key: 'about', label: 'About us' },
  { key: 'residents', label: 'Kennel residents' },
  { key: 'puppies', label: 'Puppies' },
  { key: 'how', label: 'How it works' },
  { key: 'waitlist', label: 'Waitlist' },
];

// ---------- checking one value against its field ----------

const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,58}[a-z0-9])?$/;

export class ContentError extends Error {
  constructor(path, message) {
    super(`${path}: ${message}`);
    this.path = path;
  }
}

export function slugify(text) {
  return String(text ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
}

function checkUrl(v, path) {
  let u;
  try { u = new URL(v); } catch { throw new ContentError(path, 'not a web address'); }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new ContentError(path, 'must start with https://');
  return u.toString();
}

function cleanText(v, f, path) {
  if (typeof v !== 'string') throw new ContentError(path, 'must be text');
  let s = v.replace(/\r\n?/g, '\n');
  if (!f.multiline) s = s.replace(/\s+/g, ' ');
  s = s.trim();
  if (f.max && s.length > f.max) throw new ContentError(path, `longer than ${f.max} characters`);
  return s;
}

// Returns the cleaned value, or null for "not set". Throws ContentError.
export function cleanValue(f, v, path) {
  if (f.clear && typeof v === 'string' && !v.trim()) return '';
  if (v === undefined || v === null || v === '') {
    if (f.required) throw new ContentError(path, 'required');
    return null;
  }
  switch (f.type) {
    case 'text': {
      const s = cleanText(v, f, path);
      if (!s && f.required) throw new ContentError(path, 'required');
      return s || (f.clear ? '' : null);
    }
    case 'slug':
      if (typeof v !== 'string' || !SLUG.test(v)) throw new ContentError(path, 'a slug is lower-case letters, digits and hyphens');
      return v;
    case 'date':
      if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(`${v}T00:00:00Z`))) throw new ContentError(path, 'a date is YYYY-MM-DD');
      return v;
    case 'month':
      if (typeof v !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(v)) throw new ContentError(path, 'a month is YYYY-MM');
      return v;
    case 'url':
      return checkUrl(v, path);
    case 'email':
      if (typeof v !== 'string' || !/^[^\s@<>]{1,64}@[^\s@<>]{1,190}\.[a-z]{2,}$/i.test(v.trim())) throw new ContentError(path, 'not an email address');
      return v.trim();
    case 'int': {
      const n = Number(v);
      if (!Number.isInteger(n) || n < f.min || n > f.max) throw new ContentError(path, `a whole number from ${f.min} to ${f.max}`);
      return n;
    }
    case 'bool':
      if (typeof v !== 'boolean' && v !== 0 && v !== 1) throw new ContentError(path, 'true or false');
      return v ? 1 : 0;
    case 'enum':
    case 'layout':
      // An old value, from a stored record or an older file, saved as its new one.
      if (f.was && Object.hasOwn(f.was, v)) return f.was[v];
      if (f.open && typeof v === 'string' && v.length <= f.open) return v;
      if (!f.values.includes(v)) throw new ContentError(path, `one of ${f.values.join(', ')}`);
      return v;
    case 'photo':
    case 'dogref':
    case 'litterref':
      if (typeof v !== 'string' || v.length > 80) throw new ContentError(path, 'a photo id or dog slug');
      return v;
    case 'list': {
      if (!Array.isArray(v)) throw new ContentError(path, 'a list');
      if (v.length > f.max) throw new ContentError(path, `at most ${f.max} items`);
      if (f.item === 'photo') return v.map((x, i) => cleanValue({ type: 'photo', required: true }, x, `${path}[${i}]`));
      if (f.item === 'focus') return v.map((x, i) => cleanValue({ type: 'enum', values: FOCUS, required: true }, x, `${path}[${i}]`));
      // A list of fixed keys (a FAQ's places): each checked, duplicates dropped,
      // kept in the order the list defines so two saves read the same.
      // Places (a question's, a product badge's): a page or profile of the code's,
      // in PLACE_KEYS order, then pages of the owner's in the order given.
      if (f.item === 'place') {
        const seen = v.map((x, i) => {
          const k = String(x ?? '');
          if (!PLACE_KEYS.includes(k) && !CUSTOM_KEY.test(k)) throw new ContentError(`${path}[${i}]`, 'not a page of this site');
          return k;
        });
        return [...PLACE_KEYS.filter((x) => seen.includes(x)), ...[...new Set(seen)].filter((x) => !PLACE_KEYS.includes(x))];
      }
      // Tag ids (content/tags.js TAG_ID): whether the owner still allows each is the
      // render's to say, so one taken away comes back if it returns.
      if (f.item === 'tag') {
        return [...new Set(v.map((x, i) => {
          const k = String(x ?? '');
          if (!/^t[a-z0-9]{6,20}$/.test(k)) throw new ContentError(`${path}[${i}]`, 'not a tag');
          return k;
        }))];
      }
      if (f.item === 'enum') {
        const seen = v.map((x, i) => cleanValue({ type: 'enum', values: f.values, required: true }, x, `${path}[${i}]`));
        return f.values.filter((x) => seen.includes(x));
      }
      return v.map((x, i) => cleanText(x, { max: f.itemMax }, `${path}[${i}]`)).filter(Boolean);
    }
    case 'pairs': {
      if (!Array.isArray(v)) throw new ContentError(path, 'a list of [value, label] pairs');
      if (v.length > f.max) throw new ContentError(path, `at most ${f.max} items`);
      return v.map((p, i) => {
        if (!Array.isArray(p) || p.length !== 2) throw new ContentError(`${path}[${i}]`, 'a [value, label] pair');
        return [cleanText(p[0], { max: f.keyMax }, `${path}[${i}][0]`), cleanText(p[1], { max: f.valueMax, multiline: f.valueMultiline }, `${path}[${i}][1]`)];
      });
    }
    case 'features': {
      if (!Array.isArray(v)) throw new ContentError(path, 'a list');
      if (v.length > f.max) throw new ContentError(path, `at most ${f.max} items`);
      return v.map((x, i) => {
        const p = `${path}[${i}]`;
        if (!x || typeof x !== 'object') throw new ContentError(p, 'an object');
        const icon = x.icon ?? 'heart';
        if (!FEATURE_ICONS.includes(icon)) throw new ContentError(`${p}.icon`, `one of ${FEATURE_ICONS.join(', ')}`);
        return { icon, title: cleanText(x.title ?? '', { max: 40 }, `${p}.title`), text: cleanText(x.text ?? '', { max: 160 }, `${p}.text`) };
      });
    }
    default:
      throw new ContentError(path, `unknown field type ${f.type}`);
  }
}

// Clean an object against a field list. Unknown keys are refused, so a typo
// can't silently drop content.
export function cleanRecord(fields, obj, path, { partial = false } = {}) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new ContentError(path, 'must be an object');
  for (const k of Object.keys(obj)) if (!(k in fields)) throw new ContentError(`${path}.${k}`, 'not a known field');
  const out = {};
  for (const [k, f] of Object.entries(fields)) {
    if (partial && !(k in obj)) continue;
    out[k] = cleanValue(f, obj[k], `${path}.${k}`);
  }
  return out;
}
