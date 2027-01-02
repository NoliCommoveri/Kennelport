// Content in and out as one JSON document: the operator's editor in phase 1
// (/ops, "Content"), until the manage app's forms exist (phase 2). The document is
// the content model (model.js) shaped by section; ids never appear in it.
//
//   { site: {...}, pages: { about: { enabled, menu_label, path (her address), ...wording }, 'x-<a page the owner added>': {...} },
//     home: { hero: { enabled, ... } }, blocks: { '<page>/<block the owner added>': { enabled, eyebrow, heading, lede } },
//     dogs: [{ ..., health: [...] }],
//     (a co-owned dog names its partner kennels: lives_with: '<name>', co_owned_with: ['<name>'])
//     litters: [{ ..., dam: '<dog slug>', puppies: [...] }], reviews: [...],
//     steps: [...], expanders: { policies: [...], faq: [...], waitlist_help: [...] },
//     extras: [...], products: [...], partners: [{ name, url, photo_id }], payment: { application_fee: {...}, deposit: {...}, safe_notice: {...} }, pay_methods: [{ label, url, note, stages, key, pays, discount, own_label, source }], pay_notes: { <stage>: note },
//     questions: [...], albums: [{ ..., litter: '<litter slug>', photos: [ids] }],
//     embeds: [{ place: 'home' | 'about' | 'dog:<slug>' | 'litter:<slug>' | 'album:<slug>', provider, item, title, preview_photo_id }] }
//
// Every section is optional. A section that is present replaces that section of
// the draft: dogs, litters and puppies are matched by slug, so their ids (and the
// addresses and KennelOS links that hang on them) survive; lists without slugs are
// replaced whole. Everything is checked before anything is written, and the
// writes go in one batch, so an import lands whole or not at all.
import {
  SITE_FIELDS, DOG_FIELDS, HEALTH_FIELDS, LITTER_FIELDS, PUPPY_FIELDS, REVIEW_FIELDS,
  STEP_FIELDS, EXPANDER_FIELDS, EXPANDER_PAGES, EXTRA_FIELDS, PRODUCT_FIELDS, PARTNER_FIELDS, PARTNERS_MAX, HOME_BADGES_MAX, brandImageOk, HOME_BLOCKS, PAGES, PAYMENT_KINDS, PAYMENT_FIELDS, SAFE_NOTICE_FIELDS, cleanPayMethods, cleanPayNotes,
  QUESTION_FIELDS, checkQuestion, ALBUM_FIELDS, ContentError, cleanRecord, cleanValue, FAQ_FIELDS,
  CUSTOM_KEY, CUSTOM_PAGE, ADDED_BLOCK_FIELDS,
} from './model.js';
import { PROVIDERS } from '../embeds.js';
import { canRename, typedAddress, freeAddress } from './addresses.js';
import { coOwnedRules, litterOutsideRules, outsideRules, stageRules, unlinkPartnerStatements } from './records.js';
import { keepStatements } from '../portal/pups.js';

const SECTIONS = ['site', 'pages', 'home', 'blocks', 'dogs', 'litters', 'reviews', 'steps', 'expanders', 'extras', 'products', 'partners', 'payment', 'pay_methods', 'pay_notes', 'questions', 'albums', 'embeds'];
const MAX_ITEMS = 200;

const now = () => new Date().toISOString();
const uuid = () => crypto.randomUUID();

function list(v, path) {
  if (!Array.isArray(v)) throw new ContentError(path, 'must be a list');
  if (v.length > MAX_ITEMS) throw new ContentError(path, `at most ${MAX_ITEMS} items`);
  return v;
}

function uniqueSlugs(rows, path) {
  const seen = new Set();
  for (const [i, r] of rows.entries()) {
    if (seen.has(r.slug)) throw new ContentError(`${path}[${i}].slug`, `"${r.slug}" is used twice`);
    seen.add(r.slug);
  }
}

const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => k in obj).map((k) => [k, obj[k]]));
const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

// Check a whole document. Returns the cleaned sections; throws ContentError.
export function cleanDocument(doc, { photoIds = new Set(), existingDogSlugs = new Set(), existingLitterSlugs = new Set(), existingPartnerNames = new Set() } = {}) {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) throw new ContentError('content', 'must be a JSON object');
  for (const k of Object.keys(doc)) if (!SECTIONS.includes(k)) throw new ContentError(k, `not a section (sections: ${SECTIONS.join(', ')})`);
  const out = {};
  const photo = (id, path) => {
    if (id && !photoIds.has(id)) throw new ContentError(path, `no photo with id ${id} on this site`);
  };

  if ('site' in doc) {
    out.site = cleanRecord(SITE_FIELDS, doc.site, 'site', { partial: true });
    if (out.site.logo_photo_id) photo(out.site.logo_photo_id, 'site.logo_photo_id');
  }

  if ('pages' in doc) {
    if (!doc.pages || typeof doc.pages !== 'object') throw new ContentError('pages', 'must be an object');
    out.pages = {};
    for (const [key, v] of Object.entries(doc.pages)) {
      const page = PAGES[key] ?? (CUSTOM_KEY.test(key) ? CUSTOM_PAGE : null);
      if (!page) throw new ContentError(`pages.${key}`, `not a page (pages: ${Object.keys(PAGES).join(', ')}, or x-<a page the owner added>)`);
      const path = `pages.${key}`;
      const enabled = 'enabled' in v ? cleanValue({ type: 'bool' }, v.enabled, `${path}.enabled`) : 1;
      if (!enabled && !page.canHide) throw new ContentError(`${path}.enabled`, 'this page is always on');
      const menu_label = cleanValue({ type: 'text', max: 40 }, v.menu_label, `${path}.menu_label`);
      // Her address (content/addresses.js): its form here; whether another page has
      // it is settled at Publish, where the first page keeps it.
      let at = null;
      if (v.path != null && v.path !== '') {
        if (!canRename(key, CUSTOM_KEY.test(key))) throw new ContentError(`${path}.path`, 'this page\'s address is fixed');
        at = typedAddress(v.path);
        if (!freeAddress(at)) throw new ContentError(`${path}.path`, 'an address is one word or a few joined by hyphens, like /our-story');
        if (at === page.path) at = null;
      }
      const content = cleanRecord(page.fields, omit(v, ['enabled', 'menu_label', 'path']), path, { partial: true });
      if (content.photo_id) photo(content.photo_id, `${path}.photo_id`);
      out.pages[key] = { enabled, menu_label, path: at, content };
    }
  }

  if ('home' in doc) {
    if (!doc.home || typeof doc.home !== 'object') throw new ContentError('home', 'must be an object');
    out.home = {};
    for (const [key, v] of Object.entries(doc.home)) {
      const fields = HOME_BLOCKS[key];
      if (!fields) throw new ContentError(`home.${key}`, `not a block (blocks: ${Object.keys(HOME_BLOCKS).join(', ')})`);
      const path = `home.${key}`;
      const enabled = 'enabled' in v ? cleanValue({ type: 'bool' }, v.enabled, `${path}.enabled`) : 1;
      const content = cleanRecord(fields, omit(v, ['enabled']), path, { partial: true });
      for (const id of content.photos ?? []) photo(id, `${path}.photos`);
      for (const [n, f] of Object.entries(fields)) if (f.type === 'photo' && content[n]) photo(content[n], `${path}.${n}`);
      out.home[key] = { enabled, content };
    }
  }

  // Her switch and words for each block the owner added: '<page>/<block id>'.
  if ('blocks' in doc) {
    if (!doc.blocks || typeof doc.blocks !== 'object') throw new ContentError('blocks', 'must be an object');
    out.blocks = {};
    for (const [key, v] of Object.entries(doc.blocks)) {
      const path = `blocks.${key}`;
      if (!/^[a-z0-9_-]{1,44}\/[a-z][a-z0-9_-]{0,39}$/.test(key)) throw new ContentError(path, 'must be <page>/<block>');
      const enabled = 'enabled' in v ? cleanValue({ type: 'bool' }, v.enabled, `${path}.enabled`) : 1;
      out.blocks[key] = { enabled, content: cleanRecord(ADDED_BLOCK_FIELDS, omit(v, ['enabled']), path, { partial: true }) };
    }
  }

  // Partner kennels (co-owned dogs): matched by name, which is how dogs name them.
  if ('partners' in doc) {
    out.partners = list(doc.partners, 'partners').map((x, i) => {
      const partner = cleanRecord(PARTNER_FIELDS, x, `partners[${i}]`);
      photo(partner.photo_id, `partners[${i}].photo_id`);
      return partner;
    });
    if (out.partners.length > PARTNERS_MAX) throw new ContentError('partners', `at most ${PARTNERS_MAX}`);
    const seen = new Set();
    for (const [i, x] of out.partners.entries()) {
      if (seen.has(x.name.toLowerCase())) throw new ContentError(`partners[${i}].name`, `"${x.name}" is used twice`);
      seen.add(x.name.toLowerCase());
    }
  }
  const partnerNames = out.partners ? new Set(out.partners.map((x) => x.name.toLowerCase())) : new Set([...existingPartnerNames].map((x) => x.toLowerCase()));

  if ('dogs' in doc) {
    out.dogs = list(doc.dogs, 'dogs').map((d, i) => {
      const path = `dogs[${i}]`;
      const dog = cleanRecord(DOG_FIELDS, omit(d, ['health']), path);
      photo(dog.photo_id, `${path}.photo_id`);
      for (const name of [dog.lives_with, ...(dog.co_owned_with ?? [])].filter(Boolean)) {
        if (!partnerNames.has(name.toLowerCase())) throw new ContentError(`${path}.co_owned_with`, `no partner kennel called "${name}"`);
      }
      const health = list(d.health ?? [], `${path}.health`).map((h, j) => cleanRecord(HEALTH_FIELDS, h, `${path}.health[${j}]`));
      return { ...dog, health };
    });
    uniqueSlugs(out.dogs, 'dogs');
    // A dog's sire and dam: another dog in the list.
    const slugs = new Set(out.dogs.map((d) => d.slug));
    out.dogs.forEach((d, i) => {
      for (const role of ['sire', 'dam']) {
        if (d[role] && (!slugs.has(d[role]) || d[role] === d.slug)) throw new ContentError(`dogs[${i}].${role}`, d[role] === d.slug ? "a dog can't be its own parent" : `no dog with slug "${d[role]}"`);
      }
    });
  }
  const dogSlugs = out.dogs ? new Set(out.dogs.map((d) => d.slug)) : existingDogSlugs;

  if ('litters' in doc) {
    out.litters = list(doc.litters, 'litters').map((l, i) => {
      const path = `litters[${i}]`;
      const litter = cleanRecord(LITTER_FIELDS, omit(l, ['puppies']), path);
      for (const role of ['dam', 'sire']) {
        if (litter[role] && !dogSlugs.has(litter[role])) throw new ContentError(`${path}.${role}`, `no dog with slug "${litter[role]}"`);
      }
      const puppies = list(l.puppies ?? [], `${path}.puppies`).map((p, j) => {
        const pup = cleanRecord(PUPPY_FIELDS, p, `${path}.puppies[${j}]`);
        photo(pup.photo_id, `${path}.puppies[${j}].photo_id`);
        return pup;
      });
      uniqueSlugs(puppies, `${path}.puppies`);
      return { ...litter, puppies };
    });
    uniqueSlugs(out.litters, 'litters');
  }

  if ('reviews' in doc) {
    out.reviews = list(doc.reviews, 'reviews').map((r, i) => {
      const rev = cleanRecord(REVIEW_FIELDS, r, `reviews[${i}]`);
      photo(rev.photo_id, `reviews[${i}].photo_id`);
      return rev;
    });
  }
  if ('steps' in doc) out.steps = list(doc.steps, 'steps').map((s, i) => cleanRecord(STEP_FIELDS, s, `steps[${i}]`));
  if ('expanders' in doc) {
    if (!doc.expanders || typeof doc.expanders !== 'object') throw new ContentError('expanders', 'must be an object');
    out.expanders = {};
    for (const [page, rows] of Object.entries(doc.expanders)) {
      if (!EXPANDER_PAGES.includes(page)) throw new ContentError(`expanders.${page}`, `not one of ${EXPANDER_PAGES.join(', ')}`);
      const fields = page === 'faq' ? FAQ_FIELDS : EXPANDER_FIELDS;
      out.expanders[page] = list(rows, `expanders.${page}`).map((e, i) => cleanRecord(fields, e, `expanders.${page}[${i}]`));
    }
  }
  if ('extras' in doc) {
    out.extras = list(doc.extras, 'extras').map((x, i) => {
      const extra = cleanRecord(EXTRA_FIELDS, x, `extras[${i}]`);
      photo(extra.photo_id, `extras[${i}].photo_id`);
      if (extra.price_to !== null && extra.price_from !== null && extra.price_to < extra.price_from) throw new ContentError(`extras[${i}].price_to`, 'lower than price_from');
      return extra;
    });
  }
  if ('products' in doc) {
    out.products = list(doc.products, 'products').map((x, i) => {
      const product = cleanRecord(PRODUCT_FIELDS, x, `products[${i}]`);
      photo(product.photo_id, `products[${i}].photo_id`);
      if (product.image_url && !brandImageOk(product.image_url)) throw new ContentError(`products[${i}].image_url`, 'not from an approved brand address');
      if (product.home_badge && !product.photo_id && !product.image_url) throw new ContentError(`products[${i}].home_badge`, 'a home page badge needs a photo_id or image_url');
      if (product.badge_places?.length && !product.photo_id && !product.image_url) throw new ContentError(`products[${i}].badge_places`, 'a badge needs a photo_id or image_url');
      return product;
    });
    if (out.products.filter((x) => x.home_badge).length > HOME_BADGES_MAX) throw new ContentError('products', `at most ${HOME_BADGES_MAX} with home_badge`);
    for (const place of new Set(out.products.flatMap((x) => x.badge_places ?? []))) {
      if (out.products.filter((x) => (x.badge_places ?? []).includes(place)).length > HOME_BADGES_MAX) throw new ContentError('products', `at most ${HOME_BADGES_MAX} with the badge place ${place}`);
    }
  }
  if ('payment' in doc) {
    if (!doc.payment || typeof doc.payment !== 'object' || Array.isArray(doc.payment)) throw new ContentError('payment', 'must be an object');
    out.payment = {};
    for (const [kind, v] of Object.entries(doc.payment)) {
      if (kind !== 'safe_notice' && !PAYMENT_KINDS.includes(kind)) throw new ContentError(`payment.${kind}`, `not a kind (${[...PAYMENT_KINDS, 'safe_notice'].join(', ')})`);
      out.payment[kind] = cleanRecord(kind === 'safe_notice' ? SAFE_NOTICE_FIELDS : PAYMENT_FIELDS, v, `payment.${kind}`);
    }
  }
  // Her payment methods (C11): as KennelOS sends them, plus her own name for each
  // (own_label) and where it came from (source, KennelOS's by default).
  if ('pay_methods' in doc) {
    if (!Array.isArray(doc.pay_methods)) throw new ContentError('pay_methods', 'must be a list');
    out.pay_methods = doc.pay_methods.flatMap((m, i) => {
      const path = `pay_methods[${i}]`;
      if (!m || typeof m !== 'object' || Array.isArray(m)) throw new ContentError(path, 'must be an object');
      const { own_label, source, ...rest } = m;
      const [kept] = cleanPayMethods([rest], 'pay_methods');
      if (!kept) return [];
      if (source != null && !['kennelos', 'kennelport'].includes(source)) throw new ContentError(`${path}.source`, 'kennelos or kennelport');
      return [{ ...kept, own_label: cleanValue({ type: 'text', max: 60 }, own_label, `${path}.own_label`), source: source ?? 'kennelos' }];
    });
  }
  // Her words under each stage's choices (C13).
  if ('pay_notes' in doc) out.pay_notes = cleanPayNotes(doc.pay_notes, 'pay_notes');
  if ('albums' in doc) {
    const litterSlugs = out.litters ? new Set(out.litters.map((l) => l.slug)) : existingLitterSlugs;
    out.albums = list(doc.albums, 'albums').map((a, i) => {
      const path = `albums[${i}]`;
      const album = cleanRecord(ALBUM_FIELDS, a, path);
      photo(album.cover_photo_id, `${path}.cover_photo_id`);
      for (const id of album.photos ?? []) photo(id, `${path}.photos`);
      if (album.litter && !litterSlugs.has(album.litter)) throw new ContentError(`${path}.litter`, `no litter with slug "${album.litter}"`);
      return album;
    });
    uniqueSlugs(out.albums, 'albums');
  }
  if ('embeds' in doc) {
    out.embeds = list(doc.embeds, 'embeds').map((e, i) => {
      const path = `embeds[${i}]`;
      if (!e || typeof e !== 'object') throw new ContentError(path, 'must be an object');
      const place = String(e.place ?? '');
      if (!/^(home|about|(dog|litter|album):[a-z0-9-]{1,60})$/.test(place)) throw new ContentError(`${path}.place`, 'home, about, or dog:, litter: or album: and a slug');
      if (!PROVIDERS[e.provider]) throw new ContentError(`${path}.provider`, `one of ${Object.keys(PROVIDERS).join(', ')}`);
      const item = cleanValue({ type: 'text', max: 260, required: true }, e.item, `${path}.item`);
      const title = cleanValue({ type: 'text', max: 120 }, e.title, `${path}.title`);
      photo(e.preview_photo_id, `${path}.preview_photo_id`);
      return { place, provider: e.provider, item, title, preview_photo_id: e.preview_photo_id ?? null };
    });
  }
  if ('questions' in doc) {
    out.questions = list(doc.questions, 'questions').map((q, i) => checkQuestion(cleanRecord(QUESTION_FIELDS, q, `questions[${i}]`), `questions[${i}]`));
    if (out.questions.length > 30) throw new ContentError('questions', 'at most 30 questions');
  }
  return out;
}

// ---------- writing ----------

function upsert(db, table, conflict, row, keepOnUpdate = ['id', 'created_at']) {
  const cols = Object.keys(row);
  const updates = cols.filter((c) => !keepOnUpdate.includes(c) && !conflict.includes(c));
  return db.prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})
    ON CONFLICT (${conflict.join(', ')}) DO UPDATE SET ${updates.map((c) => `${c} = excluded.${c}`).join(', ')}`).bind(...cols.map((c) => row[c]));
}

function insert(db, table, row) {
  const cols = Object.keys(row);
  return db.prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).bind(...cols.map((c) => row[c]));
}

const notIn = (col, values) => (values.length ? ` AND ${col} NOT IN (${values.map(() => '?').join(', ')})` : '');

export async function importContent(env, siteId, doc) {
  const db = env.DB;
  const { results: photos } = await db.prepare('SELECT id FROM photos WHERE site_id = ? AND removed_at IS NULL').bind(siteId).all();
  const { results: existing } = await db.prepare('SELECT slug FROM dogs WHERE site_id = ?').bind(siteId).all();
  const { results: existingLitters } = await db.prepare('SELECT slug FROM litters WHERE site_id = ?').bind(siteId).all();
  const { results: partnerRows } = await db.prepare('SELECT id, name FROM partner_kennels WHERE site_id = ?').bind(siteId).all();
  const clean = cleanDocument(doc, {
    photoIds: new Set(photos.map((p) => p.id)), existingDogSlugs: new Set(existing.map((d) => d.slug)), existingLitterSlugs: new Set(existingLitters.map((l) => l.slug)),
    existingPartnerNames: new Set(partnerRows.map((x) => x.name)),
  });
  const t = now();
  // Litters replaced may drop puppies: a family with a portal keeps theirs first (portal/pups.js).
  const s = clean.litters ? keepStatements(env, siteId, t) : [];
  const dogId = (slug) => (slug ? db.prepare('SELECT id FROM dogs WHERE site_id = ? AND slug = ?').bind(siteId, slug) : null);

  if (clean.site) {
    for (const k of ['country', 'dark_mode', 'show_other_prices', 'group_health', 'show_flags', 'pill_style']) if (clean.site[k] === null) delete clean.site[k];
    const cols = Object.keys(clean.site);
    if (cols.length) s.push(db.prepare(`UPDATE sites SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`).bind(...cols.map((c) => clean.site[c]), siteId));
  }
  for (const [page, v] of Object.entries(clean.pages ?? {})) {
    s.push(upsert(db, 'site_pages', ['site_id', 'page'], { site_id: siteId, page, enabled: v.enabled, menu_label: v.menu_label, path: v.path, content: JSON.stringify(v.content) }));
  }
  if (clean.blocks) {
    s.push(db.prepare('DELETE FROM block_switches WHERE site_id = ?').bind(siteId));
    for (const [key, v] of Object.entries(clean.blocks)) {
      const [page, block] = key.split('/');
      s.push(db.prepare('INSERT INTO block_switches (site_id, page, block, enabled, content) VALUES (?, ?, ?, ?, ?)').bind(siteId, page, block, v.enabled, JSON.stringify(v.content)));
    }
  }
  for (const [block, v] of Object.entries(clean.home ?? {})) {
    s.push(upsert(db, 'home_blocks', ['site_id', 'block'], { site_id: siteId, block, enabled: v.enabled, content: JSON.stringify(v.content) }));
  }

  // Partner kennels keep their ids (dogs point at them): one with the same name is
  // updated, the rest are new, and ones not in the list go, off their dogs first.
  const partnerId = new Map(partnerRows.map((x) => [x.name.toLowerCase(), x.id]));
  if (clean.partners) {
    const keep = new Set();
    clean.partners.forEach((x, i) => {
      const known = partnerId.get(x.name.toLowerCase());
      const id = known ?? uuid();
      keep.add(id);
      partnerId.set(x.name.toLowerCase(), id);
      s.push(known
        ? db.prepare('UPDATE partner_kennels SET name = ?, url = ?, photo_id = ?, sort = ? WHERE id = ? AND site_id = ?').bind(x.name, x.url, x.photo_id, i, id, siteId)
        : insert(db, 'partner_kennels', { id, site_id: siteId, ...x, sort: i, created_at: t }));
    });
    for (const x of partnerRows.filter((r) => !keep.has(r.id))) {
      s.push(...await unlinkPartnerStatements(env, siteId, x.id), db.prepare('DELETE FROM partner_kennels WHERE id = ? AND site_id = ?').bind(x.id, siteId));
    }
  }

  if (clean.dogs) {
    // A copy made before dogs had their own breed: each reads as the kennel's, as it did.
    const kennelBreed = clean.dogs.some((d) => d.breed) ? null : clean.site ? clean.site.breed : await db.prepare('SELECT breed FROM sites WHERE id = ?').bind(siteId).first('breed');
    clean.dogs.forEach((d, i) => {
      const { health, lives_with, co_owned_with, sire, dam, ...rest } = d;
      const dog = outsideRules(stageRules({ ...rest, outside: rest.outside ?? 0 }));
      const kennels = coOwnedRules({
        co_owned: dog.co_owned ?? 0, lives_away: dog.lives_away ?? 0,
        lives_with_kennel_id: lives_with ? partnerId.get(lives_with.toLowerCase()) : null,
        co_owned_with_ids: (co_owned_with ?? []).map((n) => partnerId.get(n.toLowerCase())),
      });
      s.push(upsert(db, 'dogs', ['site_id', 'slug'], {
        id: uuid(), site_id: siteId, ...dog, breed: dog.breed ?? kennelBreed ?? null, status: dog.status ?? 'active', health_display: dog.health_display ?? 'normal_only',
        show_on_site: dog.show_on_site ?? 1, upcoming: dog.upcoming ?? 0, for_sale: dog.for_sale ?? 0, not_home: dog.not_home ?? 0, sort: i, created_at: t, updated_at: t,
        ...kennels, co_owned_with_ids: kennels.co_owned_with_ids.length ? JSON.stringify(kennels.co_owned_with_ids) : null,
      }));
    });
    const slugs = clean.dogs.map((d) => d.slug);
    // Parents, once every dog is in: each by slug (none: cleared).
    const dogId = '(SELECT id FROM dogs WHERE site_id = ? AND slug = ?)';
    clean.dogs.forEach((d) => s.push(db.prepare(`UPDATE dogs SET sire_id = ${dogId}, dam_id = ${dogId} WHERE site_id = ? AND slug = ?`)
      .bind(siteId, d.sire ?? null, siteId, d.dam ?? null, siteId, d.slug)));
    // Health results: replaced whole for every dog in the import.
    s.push(db.prepare(`DELETE FROM health_results WHERE site_id = ?`).bind(siteId));
    clean.dogs.forEach((d) => d.health.forEach((h, j) => {
      const row = { ...h, normal: h.normal ?? 1, show: h.show ?? 0 };
      const cols = Object.keys(row);
      s.push(db.prepare(`INSERT INTO health_results (id, site_id, dog_id, ${cols.join(', ')}, sort)
          VALUES (?, ?, (SELECT id FROM dogs WHERE site_id = ? AND slug = ?), ${cols.map(() => '?').join(', ')}, ?)`)
        .bind(uuid(), siteId, siteId, d.slug, ...cols.map((c) => row[c]), j));
    }));
    // Dogs no longer in the list: unhook them from litters, then delete.
    const gone = `SELECT id FROM dogs WHERE site_id = ?${notIn('slug', slugs)}`;
    s.push(db.prepare(`UPDATE litters SET dam_id = NULL WHERE site_id = ? AND dam_id IN (${gone})`).bind(siteId, siteId, ...slugs));
    s.push(db.prepare(`UPDATE litters SET sire_id = NULL WHERE site_id = ? AND sire_id IN (${gone})`).bind(siteId, siteId, ...slugs));
    s.push(db.prepare(`DELETE FROM dog_titles WHERE site_id = ? AND dog_id IN (${gone})`).bind(siteId, siteId, ...slugs));
    s.push(db.prepare(`DELETE FROM dogs WHERE site_id = ?${notIn('slug', slugs)}`).bind(siteId, ...slugs));
  }

  if (clean.litters) {
    clean.litters.forEach((l, i) => {
      const { puppies, dam, sire, ...litter } = l;
      const row = { id: uuid(), site_id: siteId, ...litterOutsideRules({ ...litter, outside: litter.outside ?? 0 }), show_on_site: litter.show_on_site ?? 1, show_prices: litter.show_prices ?? 0, show_placed: litter.show_placed ?? 1, ask_full_reg: litter.ask_full_reg ?? 0, show_puppy_photos: litter.show_puppy_photos ?? 0, sort: i, created_at: t, updated_at: t };
      const cols = Object.keys(row);
      const updates = cols.filter((c) => !['id', 'created_at', 'site_id', 'slug'].includes(c));
      s.push(db.prepare(`INSERT INTO litters (${cols.join(', ')}, dam_id, sire_id) VALUES (${cols.map(() => '?').join(', ')},
          (SELECT id FROM dogs WHERE site_id = ? AND slug = ?), (SELECT id FROM dogs WHERE site_id = ? AND slug = ?))
        ON CONFLICT (site_id, slug) DO UPDATE SET ${updates.map((c) => `${c} = excluded.${c}`).join(', ')}, dam_id = excluded.dam_id, sire_id = excluded.sire_id`)
        .bind(...cols.map((c) => row[c]), siteId, dam, siteId, sire));
      const litterId = '(SELECT id FROM litters WHERE site_id = ? AND slug = ?)';
      puppies.forEach((p, j) => {
        const prow = { id: uuid(), site_id: siteId, ...p, status: p.status ?? 'coming_soon', sort: j, created_at: t, updated_at: t };
        const pcols = Object.keys(prow);
        const pupd = pcols.filter((c) => !['id', 'created_at', 'site_id', 'slug'].includes(c));
        s.push(db.prepare(`INSERT INTO puppies (${pcols.join(', ')}, litter_id) VALUES (${pcols.map(() => '?').join(', ')}, ${litterId})
          ON CONFLICT (litter_id, slug) DO UPDATE SET ${pupd.map((c) => `${c} = excluded.${c}`).join(', ')}`).bind(...pcols.map((c) => prow[c]), siteId, l.slug));
      });
      const pslugs = puppies.map((p) => p.slug);
      s.push(db.prepare(`DELETE FROM puppies WHERE litter_id = ${litterId}${notIn('slug', pslugs)}`).bind(siteId, l.slug, ...pslugs));
    });
    const slugs = clean.litters.map((l) => l.slug);
    const gone = `SELECT id FROM litters WHERE site_id = ?${notIn('slug', slugs)}`;
    s.push(db.prepare(`DELETE FROM puppies WHERE litter_id IN (${gone})`).bind(siteId, ...slugs));
    s.push(db.prepare(`DELETE FROM litters WHERE site_id = ?${notIn('slug', slugs)}`).bind(siteId, ...slugs));
  }

  if (clean.reviews) {
    s.push(db.prepare("DELETE FROM stories WHERE site_id = ? AND kind = 'review'").bind(siteId));
    clean.reviews.forEach((r, i) => s.push(insert(db, 'stories', {
      id: uuid(), site_id: siteId, kind: 'review', ...r, status: r.status ?? 'approved', submitted_by: 'breeder',
      permission_confirmed_at: t, sort: i, submitted_at: t,
    })));
  }
  if (clean.steps) {
    s.push(db.prepare("DELETE FROM steps WHERE site_id = ? AND page = 'how_it_works'").bind(siteId));
    clean.steps.forEach((st, i) => s.push(insert(db, 'steps', { id: uuid(), site_id: siteId, page: 'how_it_works', ...st, pay_link: st.pay_link ?? 0, sort: i })));
  }
  for (const [page, rows] of Object.entries(clean.expanders ?? {})) {
    s.push(db.prepare('DELETE FROM expanders WHERE site_id = ? AND page = ?').bind(siteId, page));
    rows.forEach((e, i) => s.push(insert(db, 'expanders', {
      id: uuid(), site_id: siteId, page, ...e, start_open: e.start_open ?? 0,
      ...(page === 'faq' ? { places: e.places?.length ? JSON.stringify(e.places) : null } : {}), sort: i,
    })));
  }
  for (const [kind, v] of Object.entries(clean.payment ?? {})) {
    const notice = kind === 'safe_notice';
    const content = Object.fromEntries(Object.entries(v).filter(([k, x]) => k !== 'enabled' && k !== 'show_on_site' && x !== null && !(Array.isArray(x) && !x.length)));
    s.push(upsert(db, 'payment_info', ['site_id', 'kind'], { site_id: siteId, kind, show_on_site: (notice ? v.enabled ?? 1 : v.show_on_site) ? 1 : 0, content: JSON.stringify(content) }));
  }
  if (clean.pay_methods) {
    s.push(db.prepare('DELETE FROM pay_methods WHERE site_id = ?').bind(siteId));
    clean.pay_methods.forEach(({ key, pays, ...m }, i) => s.push(insert(db, 'pay_methods', { id: uuid(), site_id: siteId, sort: i, ...m, stages: JSON.stringify(m.stages), method_key: key, pays: pays ? JSON.stringify(pays) : null })));
  }
  if (clean.pay_notes) {
    s.push(db.prepare('DELETE FROM pay_notes WHERE site_id = ?').bind(siteId));
    for (const [stage, note] of Object.entries(clean.pay_notes)) s.push(insert(db, 'pay_notes', { site_id: siteId, stage, note, source: 'kennelos' }));
  }
  if (clean.questions) {
    s.push(db.prepare("DELETE FROM form_fields WHERE site_id = ? AND form = 'application'").bind(siteId));
    clean.questions.forEach((q, i) => s.push(insert(db, 'form_fields', {
      id: uuid(), site_id: siteId, form: 'application', ...q, required: q.required ?? 0, options: q.options?.length ? JSON.stringify(q.options) : null, sort: i,
    })));
  }
  if (clean.albums) {
    // Matched by slug, so an album keeps its id (and its address's redirects).
    clean.albums.forEach((a, i) => {
      const { litter, photos: ids, ...album } = a;
      const row = { id: uuid(), site_id: siteId, ...album, photos: ids?.length ? JSON.stringify([...new Set(ids)]) : null, show_on_site: album.show_on_site ?? 1, sort: i, created_at: t, updated_at: t };
      const cols = Object.keys(row);
      const updates = cols.filter((c) => !['id', 'created_at', 'site_id', 'slug'].includes(c));
      s.push(db.prepare(`INSERT INTO albums (${cols.join(', ')}, litter_id) VALUES (${cols.map(() => '?').join(', ')}, (SELECT id FROM litters WHERE site_id = ? AND slug = ?))
        ON CONFLICT (site_id, slug) DO UPDATE SET ${updates.map((c) => `${c} = excluded.${c}`).join(', ')}, litter_id = excluded.litter_id`).bind(...cols.map((c) => row[c]), siteId, litter));
    });
    const slugs = clean.albums.map((a) => a.slug);
    s.push(db.prepare(`DELETE FROM albums WHERE site_id = ?${notIn('slug', slugs)}`).bind(siteId, ...slugs));
  }
  if (clean.embeds) {
    // Replaced whole, after dogs, litters and albums so a place's slug finds its record.
    s.push(db.prepare('DELETE FROM embeds WHERE site_id = ?').bind(siteId));
    clean.embeds.forEach((e, i) => {
      const [kind, slug] = e.place.split(':');
      const table = { dog: 'dogs', litter: 'litters', album: 'albums' }[kind];
      const place = table ? `'${kind}:' || (SELECT id FROM ${table} WHERE site_id = ? AND slug = ?)` : '?';
      s.push(db.prepare(`INSERT INTO embeds (id, site_id, place, provider, item, title, preview_photo_id, sort, created_at) SELECT ?, ?, ${place}, ?, ?, ?, ?, ?, ? WHERE ${table ? `EXISTS (SELECT 1 FROM ${table} WHERE site_id = ? AND slug = ?)` : '1'}`)
        .bind(uuid(), siteId, ...(table ? [siteId, slug] : [e.place]), e.provider, e.item, e.title, e.preview_photo_id, i, t, ...(table ? [siteId, slug] : [])));
    });
  }
  if (clean.extras) {
    s.push(db.prepare('DELETE FROM extras WHERE site_id = ?').bind(siteId));
    clean.extras.forEach((x, i) => s.push(insert(db, 'extras', {
      id: uuid(), site_id: siteId, ...x, checklist: x.checklist ? JSON.stringify(x.checklist) : null, featured: x.featured ?? 0, show_on_site: x.show_on_site ?? 1, sort: i,
    })));
  }
  if (clean.products) {
    s.push(db.prepare('DELETE FROM products WHERE site_id = ?').bind(siteId));
    clean.products.forEach((x, i) => s.push(insert(db, 'products', {
      id: uuid(), site_id: siteId, ...x, home_badge: x.home_badge ?? 0, transport: x.transport ?? 0, show_on_site: x.show_on_site ?? 1,
      badge_places: x.badge_places?.length ? JSON.stringify(x.badge_places) : null, sort: i,
    })));
  }

  s.push(db.prepare('UPDATE sites SET draft_changed_at = ? WHERE id = ?').bind(t, siteId));
  await db.batch(s);
  return { sections: Object.keys(clean) };
}

// ---------- reading back out ----------

const strip = (row, drop) => Object.fromEntries(Object.entries(row).filter(([k, v]) => !drop.includes(k) && v !== null));
const bools = (row, keys) => { for (const k of keys) if (k in row) row[k] = Boolean(row[k]); return row; };
const SYSTEM = ['id', 'site_id', 'sort', 'source', 'kennelos_id', 'hidden_by_kennelos', 'created_at', 'updated_at'];

export async function exportContent(env, siteId) {
  const db = env.DB;
  const site = await db.prepare('SELECT * FROM sites WHERE id = ?').bind(siteId).first();
  if (!site) return null;
  const all = async (sql, ...args) => (await db.prepare(sql).bind(...args).all()).results;

  const doc = { site: pick(strip(site, []), Object.keys(SITE_FIELDS)) };
  doc.pages = Object.fromEntries((await all('SELECT * FROM site_pages WHERE site_id = ? ORDER BY page', siteId))
    .map((p) => [p.page, { enabled: Boolean(p.enabled), ...(p.menu_label ? { menu_label: p.menu_label } : {}), ...(p.path ? { path: p.path } : {}), ...JSON.parse(p.content) }]));
  doc.home = Object.fromEntries((await all('SELECT * FROM home_blocks WHERE site_id = ?', siteId))
    .map((b) => [b.block, { enabled: Boolean(b.enabled), ...JSON.parse(b.content) }]));
  const blocks = await all('SELECT * FROM block_switches WHERE site_id = ? ORDER BY page, block', siteId);
  if (blocks.length) doc.blocks = Object.fromEntries(blocks.map((b) => [`${b.page}/${b.block}`, { enabled: Boolean(b.enabled), ...JSON.parse(b.content) }]));

  const dogs = await all('SELECT * FROM dogs WHERE site_id = ? ORDER BY sort, call_name', siteId);
  const health = await all('SELECT * FROM health_results WHERE site_id = ? ORDER BY sort', siteId);
  const slugOf = Object.fromEntries(dogs.map((d) => [d.id, d.slug]));
  const partners = await all('SELECT * FROM partner_kennels WHERE site_id = ? ORDER BY sort, name', siteId);
  const partnerName = Object.fromEntries(partners.map((x) => [x.id, x.name]));
  doc.partners = partners.map((x) => pick(strip(x, SYSTEM), Object.keys(PARTNER_FIELDS)));
  const kennelNames = (d) => {
    const out = {};
    if (d.lives_with_kennel_id && partnerName[d.lives_with_kennel_id]) out.lives_with = partnerName[d.lives_with_kennel_id];
    const names = (d.co_owned_with_ids ? JSON.parse(d.co_owned_with_ids) : []).map((id) => partnerName[id]).filter(Boolean);
    if (names.length) out.co_owned_with = names;
    return out;
  };
  doc.dogs = dogs.map((d) => ({
    ...bools(pick(strip(d, SYSTEM), Object.keys(DOG_FIELDS)), ['show_on_site', 'upcoming', 'for_sale', 'co_owned', 'lives_away', 'not_home', 'outside', 'imported', 'import_descended_off', 'champion_descended_off', 'show_pedigree']),
    ...kennelNames(d),
    ...(d.sire_id && slugOf[d.sire_id] ? { sire: slugOf[d.sire_id] } : {}),
    ...(d.dam_id && slugOf[d.dam_id] ? { dam: slugOf[d.dam_id] } : {}),
    health: health.filter((h) => h.dog_id === d.id).map((h) => bools(pick(strip(h, SYSTEM), Object.keys(HEALTH_FIELDS)), ['normal', 'show'])),
  }));

  const litters = await all('SELECT * FROM litters WHERE site_id = ? ORDER BY sort, name', siteId);
  const puppies = await all('SELECT * FROM puppies WHERE site_id = ? ORDER BY sort, name', siteId);
  doc.litters = litters.map((l) => {
    const out = bools(pick(strip(l, SYSTEM), Object.keys(LITTER_FIELDS)), ['show_on_site', 'show_prices', 'show_placed', 'ask_full_reg', 'show_puppy_photos', 'outside']);
    if (l.dam_id) out.dam = slugOf[l.dam_id];
    if (l.sire_id) out.sire = slugOf[l.sire_id];
    out.puppies = puppies.filter((p) => p.litter_id === l.id).map((p) => pick(strip(p, SYSTEM), Object.keys(PUPPY_FIELDS)));
    return out;
  });

  doc.reviews = (await all("SELECT * FROM stories WHERE site_id = ? AND kind = 'review' ORDER BY sort", siteId))
    .map((r) => pick(strip(r, SYSTEM), Object.keys(REVIEW_FIELDS)));
  doc.steps = (await all("SELECT * FROM steps WHERE site_id = ? AND page = 'how_it_works' ORDER BY sort", siteId))
    .map((st) => bools(pick(strip(st, SYSTEM), Object.keys(STEP_FIELDS)), ['pay_link']));
  const exp = await all('SELECT * FROM expanders WHERE site_id = ? ORDER BY sort', siteId);
  doc.expanders = Object.fromEntries(EXPANDER_PAGES.map((p) => [p, exp.filter((e) => e.page === p)
    .map((e) => {
      const out = bools(pick(strip(e, SYSTEM), Object.keys(p === 'faq' ? FAQ_FIELDS : EXPANDER_FIELDS)), ['start_open']);
      if ('places' in out) out.places = out.places ? JSON.parse(out.places) : [];
      return out;
    })]));
  doc.extras = (await all('SELECT * FROM extras WHERE site_id = ? ORDER BY sort', siteId)).map((x) => {
    const out = bools(pick(strip(x, SYSTEM), Object.keys(EXTRA_FIELDS)), ['featured', 'show_on_site']);
    if (out.checklist) out.checklist = JSON.parse(out.checklist);
    return out;
  });
  doc.products = (await all('SELECT * FROM products WHERE site_id = ? ORDER BY sort', siteId))
    .map((x) => {
      const out = bools(pick(strip(x, SYSTEM), Object.keys(PRODUCT_FIELDS)), ['home_badge', 'transport', 'show_on_site']);
      if (out.badge_places) out.badge_places = JSON.parse(out.badge_places);
      return out;
    });
  doc.questions = (await all("SELECT * FROM form_fields WHERE site_id = ? AND form = 'application' ORDER BY sort", siteId)).map((q) => {
    const out = bools(pick(strip(q, SYSTEM), Object.keys(QUESTION_FIELDS)), ['required']);
    if (out.options) out.options = JSON.parse(out.options);
    return out;
  });
  const litterSlug = Object.fromEntries(litters.map((l) => [l.id, l.slug]));
  doc.albums = (await all('SELECT * FROM albums WHERE site_id = ? ORDER BY sort, title', siteId)).map((a) => {
    const out = bools(pick(strip(a, SYSTEM), Object.keys(ALBUM_FIELDS)), ['show_on_site']);
    if (a.litter_id && litterSlug[a.litter_id]) out.litter = litterSlug[a.litter_id];
    out.photos = a.photos ? JSON.parse(a.photos) : [];
    return out;
  });
  const slugOfPlace = {
    dog: Object.fromEntries(dogs.map((d) => [d.id, d.slug])), litter: litterSlug,
    album: Object.fromEntries((await all('SELECT id, slug FROM albums WHERE site_id = ?', siteId)).map((a) => [a.id, a.slug])),
  };
  doc.embeds = (await all('SELECT * FROM embeds WHERE site_id = ? ORDER BY place, sort', siteId)).flatMap((e) => {
    const [kind, id] = e.place.split(':');
    const place = id ? (slugOfPlace[kind]?.[id] ? `${kind}:${slugOfPlace[kind][id]}` : null) : e.place;
    return place ? [{ place, provider: e.provider, item: e.item, ...(e.title ? { title: e.title } : {}), ...(e.preview_photo_id ? { preview_photo_id: e.preview_photo_id } : {}) }] : [];
  });
  const pay = await all('SELECT * FROM payment_info WHERE site_id = ?', siteId);
  if (pay.length) {
    doc.payment = Object.fromEntries(pay.map((p) => [p.kind, p.kind === 'safe_notice'
      ? { enabled: Boolean(p.show_on_site), ...JSON.parse(p.content) }
      : { show_on_site: Boolean(p.show_on_site), ...JSON.parse(p.content) }]));
  }
  const methods = await all('SELECT * FROM pay_methods WHERE site_id = ? ORDER BY sort', siteId);
  if (methods.length) {
    doc.pay_methods = methods.map((m) => ({ label: m.label, ...(m.url ? { url: m.url } : {}), ...(m.note ? { note: m.note } : {}), stages: JSON.parse(m.stages),
      ...(m.method_key ? { key: m.method_key } : {}), ...(m.pays ? { pays: JSON.parse(m.pays) } : {}), ...(m.discount ? { discount: m.discount } : {}), ...(m.own_label ? { own_label: m.own_label } : {}), source: m.source }));
  }
  const payNotes = await all('SELECT stage, note FROM pay_notes WHERE site_id = ?', siteId);
  if (payNotes.length) doc.pay_notes = Object.fromEntries(payNotes.map((n) => [n.stage, n.note]));
  return doc;
}
