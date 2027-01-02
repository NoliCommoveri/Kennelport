// Draft → snapshot → live (plan 4.1).
//
// buildSnapshot() reads the draft tables and returns the whole visible site as one
// object: only what visitors may see (plan 3.7: health results ticked Show on
// site, as the dog's setting allows; no hidden records; puppies only of the
// statuses the site's display rules show (content/rules.js: all but hidden, by
// default); approved reviews only), and only the content model's fields. It
// carries the site's display and timing rules, so rendering needs nothing else.
// Preview renders it as is; publish() also writes it to R2 and points the site at it.
//
// publish(): JSON to R2 first, then one D1 batch that adds the snapshot row,
// points the site at it, and records redirects for any address that changed. If
// the R2 write fails nothing in D1 changes, so the old snapshot stays live.
// The last KEEP snapshots are kept; older ones are deleted from D1 and R2.
import { homeBornFill } from './content/homeBorn.js';
import { HOME_BLOCK_ORDER, PAGES, PAYMENT_KINDS, ALBUM_PHOTOS_MAX } from './content/model.js';
import { kennelosOrigin } from './feed.js';
import { chunks, placeholders } from './lib/sql.js';
import { rulesFor, loadBuild, ruleKey } from './content/rules.js';
import { NOT_FOR_DEMO } from './lib/demo.js';
import { layoutFor, customPages } from './content/blocks.js';
import { changes } from './diff.js';
import { sitePicks } from './content/picks.js';
import { cleanTags } from './content/tags.js';
import { settleAddresses } from './content/addresses.js';
import { cleanForms } from './content/forms.js';
import { pagePath } from './render/parts.js';
import { snapshotDocuments } from './documents.js';

export const SNAPSHOT_VERSION = 1;
export const KEEP = 10;
const MAX_SNAPSHOT_BYTES = 8 * 1024 * 1024;

// A JSON column, or `fallback` when it's empty: NULL parses to null without throwing, so
// it's caught here (an extra with no checklist, an album with no photos).
const json = (text, fallback) => { try { return JSON.parse(text) ?? fallback; } catch { return fallback; } };
const keep = (row, drop) => Object.fromEntries(Object.entries(row).filter(([k, v]) => !drop.includes(k) && v !== null));
const SYSTEM = ['site_id', 'sort', 'source', 'kennelos_id', 'kennelos_kind', 'kennelos_name', 'hidden_by_kennelos', 'created_at', 'updated_at', 'show_on_site', 'left_site_at', 'kept_at'];
// A litter's figures go into the snapshot only with its Show prices on (plan 3.2).
const LITTER_PRICES = ['price_female', 'price_male', 'full_reg_female', 'full_reg_male', 'deposit_female', 'deposit_male', 'price_note'];

export const snapshotKey = (siteId, snapshotId) => `sites/${siteId}/snapshots/${snapshotId}.json`;

// The address of every record that has one, keyed by record id (for redirects).
export function recordPaths(snap) {
  const paths = {};
  for (const d of snap.dogs) paths[d.id] = `/dogs/${d.slug}`;
  for (const l of snap.litters) {
    paths[l.id] = `/litters/${l.slug}`;
    for (const p of l.puppies) paths[p.id] = `/litters/${l.slug}/${p.slug}`;
  }
  for (const a of snap.albums ?? []) paths[a.id] = `/albums/${a.slug}`;
  // Every page's, keyed page:<key>: a page she renames (or the owner moves)
  // redirects from its old address. A page the owner removes isn't here, so its
  // old address answers "not found".
  for (const key of Object.keys(snap.pages ?? {})) {
    const at = pagePath(snap, key);
    if (at) paths[`page:${key}`] = at;
  }
  return paths;
}

export async function buildSnapshot(env, siteId) {
  const db = env.DB;
  const all = async (sql) => (await db.prepare(sql).bind(siteId).all()).results;
  const site = await db.prepare('SELECT * FROM sites WHERE id = ?').bind(siteId).first();
  if (!site) throw new Error('no such site');

  const pageRows = Object.fromEntries((await all('SELECT * FROM site_pages WHERE site_id = ?')).map((p) => [p.page, p]));
  const pages = {};
  for (const key of Object.keys(PAGES)) {
    const row = pageRows[key];
    pages[key] = { enabled: row ? Boolean(row.enabled) || !PAGES[key].canHide : true, menu_label: row?.menu_label ?? null, ...json(row?.content, {}) };
  }

  // The pages the owner added (content/blocks.js), with her switch, menu name and
  // heading for each; and her switch and words for each block the owner added.
  const build = await loadBuild(env, siteId);
  for (const c of customPages(build)) {
    const row = pageRows[c.id];
    pages[c.id] = { enabled: row ? Boolean(row.enabled) : true, menu_label: row?.menu_label ?? null, ...json(row?.content, {}) };
  }
  // Her page addresses (content/addresses.js), where each is free.
  const custom = customPages(build);
  settleAddresses(pages, custom, Object.fromEntries(Object.values(pageRows).filter((r) => r.path).map((r) => [r.page, r.path])));
  const added = {};
  for (const r of await all('SELECT * FROM block_switches WHERE site_id = ?')) {
    (added[r.page] ??= {})[r.block] = { enabled: Boolean(r.enabled), ...json(r.content, {}) };
  }

  const blockRows = Object.fromEntries((await all('SELECT * FROM home_blocks WHERE site_id = ?')).map((b) => [b.block, b]));
  const home = {};
  for (const key of HOME_BLOCK_ORDER) {
    const row = blockRows[key];
    home[key] = { enabled: row ? Boolean(row.enabled) : true, ...json(row?.content, {}) };
  }

  // Partner kennels (co-owned dogs): the ones KennelOS still sends, or hers.
  const partners = (await all('SELECT * FROM partner_kennels WHERE site_id = ? AND hidden_by_kennelos = 0 ORDER BY sort, name'))
    .map((x) => ({ id: x.id, name: x.name, url: x.url ?? null, photo_id: x.photo_id ?? null }));
  const partnerIds = new Set(partners.map((x) => x.id));

  const dogsRaw = await all('SELECT * FROM dogs WHERE site_id = ? AND show_on_site = 1 AND hidden_by_kennelos = 0 ORDER BY sort, call_name');
  const health = await all('SELECT * FROM health_results WHERE site_id = ? AND show = 1 ORDER BY sort');
  // KennelOS's titles as rows (titles_detail): each with its organization and date.
  const titleRows = await all('SELECT dog_id, abbr, organization, earned_on FROM dog_titles WHERE site_id = ? ORDER BY sort');
  // KennelOS's lineage (docs/plans/kennelos-contract.md C7): an ancestor links to a dog
  // on the site that is that KennelOS dog, or that she made from it. KennelOS's ids
  // stay here.
  const byKos = new Map();
  for (const d of dogsRaw) for (const k of [d.kennelos_ancestor_id, d.kennelos_id]) if (k) byKos.set(k, d.id);
  // A blank country she confirmed is her own (content/homeBorn.js).
  const homeBorn = homeBornFill(site, await all('SELECT * FROM dogs WHERE site_id = ?'));
  const ancestorsOf = (d) => {
    const list = json(d.ancestors, null);
    if (!Array.isArray(list)) return null;
    // All five generations for every dog: Descended from an import, or a champion, reads them.
    return list.map(({ id, ...a }) => {
      const dogId = byKos.get(id);
      return { ...a, ...homeBorn({ id, ...a }), ...(dogId && dogId !== d.id ? { dog_id: dogId } : {}) };
    });
  };
  const dogs = dogsRaw.map((d) => ({
    // An asking price only for a dog looking for a home, with Show other prices on.
    ...keep(d, [...SYSTEM, 'health_display', 'died_on', 'ancestors', 'kennelos_origin', 'kennelos_ancestor_id', 'import_country', ...(d.for_sale && site.show_other_prices ? [] : ['price'])]),
    // Its origin (C4): the country only while Imported is ticked.
    imported: Boolean(d.imported), import_descended_off: Boolean(d.import_descended_off), champion_descended_off: Boolean(d.champion_descended_off), show_pedigree: Boolean(d.show_pedigree),
    ...(d.imported && d.import_country ? { import_country: d.import_country } : {}),
    ...(d.ancestors ? { ancestors: ancestorsOf(d) } : {}),
    upcoming: Boolean(d.upcoming), for_sale: Boolean(d.for_sale), outside: Boolean(d.outside), not_home: Boolean(d.not_home),
    // A co-owned dog living with a co-owner, and the kennels it may name.
    co_owned: Boolean(d.co_owned), lives_away: Boolean(d.co_owned && d.lives_away),
    lives_with_kennel_id: d.co_owned && d.lives_away && partnerIds.has(d.lives_with_kennel_id) ? d.lives_with_kennel_id : null,
    co_owned_with_ids: d.co_owned ? (json(d.co_owned_with_ids, []) ?? []).filter((id) => partnerIds.has(id)) : [],
    title_rows: titleRows.filter((t) => t.dog_id === d.id).map((t) => keep(t, ['dog_id'])),
    // Her tags on it, by id (content/tags.js); which show is the render's.
    tags: json(d.tags, []) ?? [],
    health: d.health_display === 'none' ? []
      : health.filter((h) => h.dog_id === d.id && (d.health_display === 'all' || h.normal))
        .map((h) => keep(h, ['id', 'site_id', 'dog_id', 'show', 'sort', 'source'])),
  }));
  const dogById = Object.fromEntries(dogs.map((d) => [d.id, d]));

  const littersRaw = await all('SELECT * FROM litters WHERE site_id = ? AND show_on_site = 1 AND hidden_by_kennelos = 0 ORDER BY sort, name');
  const { rules, timing } = rulesFor(build);
  const puppies = (await all('SELECT * FROM puppies WHERE site_id = ? AND hidden_by_kennelos = 0 ORDER BY sort, name'))
    .filter((p) => rules.status[ruleKey(p.status)]?.show);
  // Every dog's call name, shown or not, for parents who aren't on the site.
  const callNames = new Map((await all('SELECT id, call_name FROM dogs WHERE site_id = ?')).map((d) => [d.id, d.call_name]));
  // A dog's parent that isn't shown on the site is named, never linked, as a litter's is.
  for (const d of dogs) {
    for (const role of ['dam', 'sire']) {
      const id = d[`${role}_id`];
      if (id && !dogById[id]) d[`${role}_name`] = d[`${role}_name`] || callNames.get(id) || null;
      if (id && !dogById[id]) delete d[`${role}_id`];
    }
  }
  // A puppy's own photos, from the photos she tagged as that puppy (0005), for the
  // litters with Show each puppy's tagged photos on. Tags are private otherwise
  // (0018): nothing here without that tick. Removed photos are left out, newest
  // first, at most a published album's worth each (so the newest are the ones kept).
  const pupPhotos = new Map();
  if (littersRaw.some((l) => l.show_puppy_photos)) {
    for (const t of await all(`SELECT t.subject AS subject, t.photo_id AS photo_id FROM photo_tags t
        JOIN photos ph ON ph.id = t.photo_id AND ph.site_id = t.site_id
        WHERE t.site_id = ? AND ph.removed_at IS NULL AND t.subject LIKE 'puppy:%' ORDER BY ph.created_at DESC, t.photo_id`)) {
      const id = t.subject.slice('puppy:'.length);
      if (!pupPhotos.has(id)) pupPhotos.set(id, []);
      const list = pupPhotos.get(id);
      if (list.length < ALBUM_PHOTOS_MAX) list.push(t.photo_id);
    }
  }
  const litters = littersRaw.map((l) => {
    const out = { ...keep(l, [...SYSTEM, 'show_placed', 'show_puppy_photos', 'breed', ...(l.show_prices ? [] : LITTER_PRICES)]), show_prices: Boolean(l.show_prices), ask_full_reg: Boolean(l.ask_full_reg), outside: Boolean(l.outside) };
    // A parent that isn't shown on the site is named, never linked: by the name
    // typed for her, else the dog's own call name, as plain text.
    for (const role of ['dam', 'sire']) {
      const id = l[`${role}_id`];
      if (id && !dogById[id]) {
        out[`${role}_name`] = out[`${role}_name`] || callNames.get(id) || null;
        delete out[`${role}_id`];
      }
    }
    // Placed (reads Reserved) puppies stay off with the litter's Show placed
    // puppies off (plan 3.6).
    out.puppies = puppies.filter((p) => p.litter_id === l.id && (l.show_placed || p.status !== 'placed'))
      .map((p) => {
        const pup = keep(p, [...SYSTEM, 'litter_id', ...(l.show_prices ? [] : ['price'])]);
        const tagged = l.show_puppy_photos ? pupPhotos.get(p.id) : null;
        if (tagged?.length) pup.photos = tagged;
        return pup;
      });
    return out;
  });

  const reviews = (await all("SELECT * FROM stories WHERE site_id = ? AND kind = 'review' AND status = 'approved' ORDER BY sort, submitted_at"))
    .map((r) => keep(r, ['site_id', 'kind', 'status', 'submitted_by', 'permission_confirmed_at', 'submitted_at', 'sort', 'answers']));
  const steps = (await all("SELECT * FROM steps WHERE site_id = ? AND page = 'how_it_works' ORDER BY sort"))
    .map((s) => ({ ...keep(s, ['site_id', 'page', 'sort', 'source']), pay_link: Boolean(s.pay_link) }));
  const expRows = await all('SELECT * FROM expanders WHERE site_id = ? ORDER BY sort');
  const expanders = {};
  // A FAQ carries the pages it also shows at the top of (plan 3.9), so a page can
  // draw it without reading the draft; the other expanders have no places.
  for (const e of expRows) (expanders[e.page] ??= []).push({
    heading: e.heading, body: e.body, start_open: Boolean(e.start_open),
    ...(e.page === 'faq' ? { places: e.places ? JSON.parse(e.places) : [] } : {}),
  });
  const extras = (await all('SELECT * FROM extras WHERE site_id = ? AND hidden_by_kennelos = 0 AND show_on_site = 1 ORDER BY sort')).map((x) => ({
    ...keep(x, ['site_id', 'sort', 'source', 'hidden_by_kennelos', 'show_on_site']), featured: Boolean(x.featured), checklist: json(x.checklist, []),
  }));
  const products = (await all('SELECT * FROM products WHERE site_id = ? AND hidden_by_kennelos = 0 AND show_on_site = 1 ORDER BY sort')).map((x) => ({
    ...keep(x, ['site_id', 'sort', 'source', 'hidden_by_kennelos', 'show_on_site']), home_badge: Boolean(x.home_badge),
    transport: Boolean(x.transport), badge_places: json(x.badge_places, []),
  }));

  // Albums (phase 5): shown ones, their photos still on the site. Newest album
  // first, by her order (0019 starts them that way; her up/down arrows win), and
  // each album's photos newest first too, like a puppy's own.
  const livePhotos = new Map((await all('SELECT id, created_at FROM photos WHERE site_id = ? AND removed_at IS NULL')).map((p) => [p.id, p.created_at]));
  const newestFirst = (ids) => [...ids].sort((a, b) => String(livePhotos.get(b)).localeCompare(String(livePhotos.get(a))));
  // The shown dogs tagged in each album's photos, so a dog's page can list every
  // album it's in. Only the dog ids go out, never the tags themselves.
  const dogTags = new Map();
  for (const t of await all("SELECT photo_id, subject FROM photo_tags WHERE site_id = ? AND subject LIKE 'dog:%'")) {
    const id = t.subject.slice('dog:'.length);
    if (dogById[id]) dogTags.set(t.photo_id, [...(dogTags.get(t.photo_id) ?? []), id]);
  }
  const albums = (await all('SELECT * FROM albums WHERE site_id = ? AND show_on_site = 1 ORDER BY sort, title')).map((a) => {
    const ids = newestFirst(json(a.photos, []).filter((id) => livePhotos.has(id)));
    const cover = a.cover_photo_id && livePhotos.has(a.cover_photo_id) ? a.cover_photo_id : ids[0] ?? null;
    const dog_ids = [...new Set(ids.flatMap((id) => dogTags.get(id) ?? []))];
    return { id: a.id, slug: a.slug, title: a.title, description: a.description, litter_id: litters.some((l) => l.id === a.litter_id) ? a.litter_id : null, cover_photo_id: cover, photos: ids, more_photos_url: a.more_photos_url ?? null, dog_ids };
  }).filter((a) => a.photos.length);

  // Videos and posts (plan 3.3), by where they sit; only places still on the site.
  const shownPlaces = new Set(['home', 'about', ...dogs.map((d) => `dog:${d.id}`), ...litters.map((l) => `litter:${l.id}`), ...albums.map((a) => `album:${a.id}`)]);
  const embeds = {};
  for (const e of await all('SELECT * FROM embeds WHERE site_id = ? ORDER BY place, sort, created_at')) {
    if (!shownPlaces.has(e.place)) continue;
    (embeds[e.place] ??= []).push({ id: e.id, provider: e.provider, item: e.item, title: e.title, preview_photo_id: e.preview_photo_id && livePhotos.has(e.preview_photo_id) ? e.preview_photo_id : null });
  }

  // The application form's questions (plan 3.8), in order.
  const questions = (await all("SELECT * FROM form_fields WHERE site_id = ? AND form = 'application' ORDER BY sort")).map((q) => ({
    id: q.id, type: q.type, label: q.label, hint: q.hint, required: Boolean(q.required), options: json(q.options, null),
  }));

  // How to pay: only cards switched on; the notice is on unless switched off.
  const payRows = Object.fromEntries((await all('SELECT * FROM payment_info WHERE site_id = ?')).map((p) => [p.kind, p]));
  const payment = {};
  // Her payment methods (C11), each with the stages she takes it for, under her own
  // name for it when she has given one. A card shows with any of them for its kind.
  // With C13: its key and what it may pay ({ payments?, final_payment?: [kinds] }).
  const methods = (await all('SELECT * FROM pay_methods WHERE site_id = ? ORDER BY sort')).map((m) => ({
    label: m.own_label || m.label, url: m.url ?? null, note: m.note ?? null, stages: json(m.stages, []),
    ...(m.method_key ? { key: m.method_key } : {}), ...(m.pays ? { pays: json(m.pays, {}) } : {}), ...(m.discount ? { discount: m.discount } : {}),
  }));
  if (methods.length) payment.methods = methods;
  // Her words under each stage's choices (C13): { stage: text }.
  const notes = Object.fromEntries((await all('SELECT stage, note FROM pay_notes WHERE site_id = ?')).map((n) => [n.stage, n.note]));
  if (Object.keys(notes).length) payment.notes = notes;
  for (const kind of PAYMENT_KINDS) {
    const row = payRows[kind];
    const c = row && row.show_on_site ? json(row.content, {}) : null;
    if (c && (c.methods?.length || c.pay_url || (c.show_methods !== false && methods.some((m) => m.stages.includes(kind))))) payment[kind] = c;
  }
  const notice = payRows.safe_notice;
  payment.safe_notice = { enabled: notice ? Boolean(notice.show_on_site) : true, text: json(notice?.content, {}).text ?? null };

  // Every photo the visible site uses, and nothing else (plan 4.2).
  const used = new Set();
  const use = (id) => { if (id) used.add(id); };
  dogs.forEach((d) => use(d.photo_id));
  litters.forEach((l) => l.puppies.forEach((p) => { use(p.photo_id); (p.photos ?? []).forEach(use); }));
  reviews.forEach((r) => use(r.photo_id));
  extras.forEach((x) => use(x.photo_id));
  products.forEach((x) => use(x.photo_id));
  partners.forEach((x) => use(x.photo_id));
  (home.hero.photos ?? []).forEach(use);
  use(home.hero.banner_photo_id);
  use(home.story.photo_id);
  use(pages.about.photo_id);
  use(site.logo_photo_id);
  albums.forEach((a) => a.photos.forEach(use));
  Object.values(embeds).flat().forEach((e) => use(e.preview_photo_id));
  // The owner's photo and collage blocks: hers, or the breeder's where the owner lets her change it.
  for (const [key, blocks] of Object.entries(layoutFor(build))) {
    if (!Array.isArray(blocks)) continue;
    for (const b of blocks) {
      if (b.type === 'gallery') {
        // An album's photos are carried with the album; picked ones here.
        (b.source === 'pick' ? b.photos : []).forEach(use);
        if (b.mayChange) (added[key]?.[b.id]?.photos ?? []).slice(0, Number(b.count)).forEach(use);
        continue;
      }
      if (b.type === 'cards') { b.cards.forEach((c) => use(c.photo)); continue; }
      if (b.type === 'collage') {
        b.photos.forEach(use);
        if (b.mayChange) (added[key]?.[b.id]?.photos ?? []).forEach(use);
        continue;
      }
      if (!['photo', 'overlay', 'beside'].includes(b.type)) continue;
      use(b.photo);
      if (b.mayChange) use(added[key]?.[b.id]?.photo_id);
    }
  }
  // In slices: D1 takes at most 100 parameters a statement, and one album alone
  // can hold 300 photos.
  const photoRows = [];
  for (const part of chunks([...used])) {
    photoRows.push(...(await db.prepare(`SELECT * FROM photos WHERE site_id = ? AND removed_at IS NULL AND id IN (${placeholders(part)})`).bind(siteId, ...part).all()).results);
  }
  const documents = await snapshotDocuments(db, siteId);
  const photos = Object.fromEntries(photoRows.map((p) => [p.id, { key: p.r2_key, thumb: p.thumb_key, type: p.type, width: p.width, height: p.height, alt: p.alt ?? '' }]));

  return {
    v: SNAPSHOT_VERSION,
    built_at: new Date().toISOString(),
    site: {
      id: site.id, subdomain: site.subdomain, kennel_name: site.kennel_name ?? site.subdomain, tagline: site.tagline, blurb: site.blurb,
      // own_breeds: from here on each dog shows its own breed and country (content/breeds.js).
      breed: site.breed, own_breeds: true, country: site.country, monogram: site.monogram, logo_photo_id: site.logo_photo_id, town: site.town, region: site.region, contact_email: site.contact_email,
      contact_phone: site.contact_phone, facebook_url: site.facebook_url, facebook_label: site.facebook_label,
      instagram_url: site.instagram_url, template: site.template, scheme: site.scheme, dark_mode: site.dark_mode,
      show_other_prices: Boolean(site.show_other_prices),
      group_health: Boolean(site.group_health),
      show_flags: Boolean(site.show_flags),
      pill_style: site.pill_style ?? 'dot',
      // Families on her KennelOS waitlist sign in there (plan 3.8): the footer's,
      // the menu's and the status-page help's Family login link.
      family_login: kennelosOrigin(env) && site.kennelos_public_id ? `${kennelosOrigin(env)}/list/${encodeURIComponent(site.kennelos_public_id)}#signin` : null,
    },
    pages, home, dogs, litters, reviews, steps, expanders, extras, products, partners, payment, questions, albums, embeds, photos, documents,
    rules, timing,
    // Tags (content/tags.js): the owner's by rule, and those she may tick on a dog.
    tags: cleanTags(build?.tags),
    // The contact and review forms' fields (content/forms.js), only where the owner
    // has changed one: a snapshot without them draws today's forms.
    forms: cleanForms(build?.forms),
    // Her build's pages as blocks (content/blocks.js), and the pages she added.
    layout: layoutFor(build),
    added,
    // Her ticks and picks on data blocks (content/picks.js), naming only records shown.
    picks: shownPicks(await sitePicks(env, siteId), new Set([...dogs, ...litters, ...litters.flatMap((l) => l.puppies)].map((x) => x.id))),
  };
}

function shownPicks(all, shown) {
  const only = (ids) => ids.filter((id) => shown.has(id));
  const out = {};
  for (const [page, blocks] of Object.entries(all)) {
    for (const [block, p] of Object.entries(blocks)) {
      (out[page] ??= {})[block] = { omit: only(p.omit), pick: p.pick && only(p.pick), fixed: p.fixed.filter((f) => shown.has(f.id)) };
    }
  }
  return out;
}

// Read the snapshot a site points at. Kept in memory per isolate by id, since a
// snapshot never changes once written.
const memory = new Map();
const MEMORY_MAX = 20;

export async function loadSnapshot(env, siteId, snapshotId) {
  if (!snapshotId) return null;
  if (memory.has(snapshotId)) return memory.get(snapshotId);
  const obj = await env.FILES.get(snapshotKey(siteId, snapshotId));
  if (!obj) return null;
  const snap = JSON.parse(new TextDecoder().decode(await obj.arrayBuffer()));
  snap.id = snapshotId;
  if (memory.size >= MEMORY_MAX) memory.delete(memory.keys().next().value);
  memory.set(snapshotId, snap);
  return snap;
}

export function forgetSnapshots() { memory.clear(); }

export async function publish(env, siteId, publishedBy) {
  const db = env.DB;
  const site = await db.prepare('SELECT id, status, published_snapshot_id, demo_step FROM sites WHERE id = ?').bind(siteId).first();
  if (!site) throw new Error('no such site');
  if (site.status === 'closed') throw new Error('this site is closed');
  // The demo is never published (docs/plans/done/linked-sample.md): it has no real address.
  if (site.demo_step != null) throw new Error(NOT_FOR_DEMO);

  const snap = await buildSnapshot(env, siteId);
  const body = JSON.stringify(snap);
  const bytes = new TextEncoder().encode(body).length;
  if (bytes > MAX_SNAPSHOT_BYTES) throw new Error(`the site is too large to publish (${bytes} bytes)`);

  const id = crypto.randomUUID();
  const key = snapshotKey(siteId, id);
  await env.FILES.put(key, body, { httpMetadata: { contentType: 'application/json' } });

  // Redirects: any record whose address changed since the live snapshot.
  const statements = [];
  const t = new Date().toISOString();
  const previous = await loadSnapshot(env, siteId, site.published_snapshot_id);
  const now = recordPaths(snap);
  const livePaths = new Set(Object.values(now));
  if (previous) {
    for (const [recordId, oldPath] of Object.entries(recordPaths(previous))) {
      const newPath = now[recordId];
      if (newPath && newPath !== oldPath) {
        statements.push(db.prepare(`INSERT INTO redirects (site_id, old_path, new_path, created_at) VALUES (?, ?, ?, ?)
          ON CONFLICT (site_id, old_path) DO UPDATE SET new_path = excluded.new_path, created_at = excluded.created_at`).bind(siteId, oldPath, newPath, t));
        // Older redirects to the old address now go straight to the new one.
        statements.push(db.prepare('UPDATE redirects SET new_path = ? WHERE site_id = ? AND new_path = ?').bind(newPath, siteId, oldPath));
      }
    }
  }
  // An address in use again is no longer redirected.
  for (const p of livePaths) statements.push(db.prepare('DELETE FROM redirects WHERE site_id = ? AND old_path = ?').bind(siteId, p));

  statements.push(db.prepare('INSERT INTO snapshots (id, site_id, published_at, published_by, r2_key, bytes) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(id, siteId, t, publishedBy, key, bytes));
  statements.push(db.prepare("UPDATE sites SET published_snapshot_id = ?, status = CASE WHEN status = 'draft' THEN 'live' ELSE status END WHERE id = ?").bind(id, siteId));
  await db.batch(statements);

  await prune(env, siteId);
  return { id, bytes };
}

async function prune(env, siteId) {
  const { results } = await env.DB.prepare('SELECT id, r2_key FROM snapshots WHERE site_id = ? ORDER BY published_at DESC, rowid DESC').bind(siteId).all();
  const old = results.slice(KEEP);
  if (!old.length) return;
  await env.DB.batch(old.map((s) => env.DB.prepare('DELETE FROM snapshots WHERE id = ?').bind(s.id)));
  await env.FILES.delete(old.map((s) => s.r2_key));
}

// Undo publish: point the site back at the snapshot before the live one, and
// drop the live one, so pressing it again steps back further.
export async function undoPublish(env, siteId) {
  const db = env.DB;
  const site = await db.prepare('SELECT published_snapshot_id FROM sites WHERE id = ?').bind(siteId).first();
  const { results } = await db.prepare('SELECT id, r2_key FROM snapshots WHERE site_id = ? ORDER BY published_at DESC, rowid DESC').bind(siteId).all();
  const liveIndex = results.findIndex((s) => s.id === site?.published_snapshot_id);
  const target = results[liveIndex + 1];
  if (liveIndex < 0 || !target) throw new Error('there is no earlier version to go back to');
  const live = results[liveIndex];
  await db.batch([
    db.prepare('UPDATE sites SET published_snapshot_id = ? WHERE id = ?').bind(target.id, siteId),
    db.prepare('DELETE FROM snapshots WHERE id = ?').bind(live.id),
    // The draft may now differ from what's live again: let the next check compare.
    db.prepare('UPDATE sites SET draft_changed_at = ? WHERE id = ?').bind(new Date().toISOString(), siteId),
  ]);
  await env.FILES.delete(live.r2_key);
  memory.delete(live.id);
  return { id: target.id };
}

// What the draft changes on the live site (diff.js), as the Publish screen lists it,
// in her wording (`say`, else today's).
// When nothing differs, the "changed since" mark is cleared, so the "changes not
// published yet" notices agree with the Publish screen. Things like a KennelOS
// update mark the draft changed whether or not anything on the site moved; without
// this, she'd be told to publish with nothing to publish, and no button to clear it.
// Cleared only if nothing marked the draft again while this looked.
export async function draftChanges(env, siteId, say) {
  const row = await env.DB.prepare('SELECT draft_changed_at, published_snapshot_id FROM sites WHERE id = ?').bind(siteId).first();
  const live = await loadSnapshot(env, siteId, row?.published_snapshot_id);
  const list = changes(live, await buildSnapshot(env, siteId), say);
  if (!list.length && live && row.draft_changed_at) {
    await env.DB.prepare('UPDATE sites SET draft_changed_at = NULL WHERE id = ? AND draft_changed_at = ?').bind(siteId, row.draft_changed_at).run();
  }
  return list;
}

export async function listSnapshots(env, siteId) {
  return (await env.DB.prepare('SELECT id, published_at, published_by, bytes FROM snapshots WHERE site_id = ? ORDER BY published_at DESC, rowid DESC').bind(siteId).all()).results;
}
