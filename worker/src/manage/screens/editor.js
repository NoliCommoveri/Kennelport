// The dog, litter and puppy editors on the server (docs/plans/done/editor-redesign.md, section
// 8): what a record looks like to the editor (toEditor), what it needs around it
// (partners, parents, tags, photos, what KennelOS owns), and its Save. The screen itself is
// public/_kp/m/editor.js, which this draws first and the browser then runs.
//
// Save sends the whole record at once, as JSON in one form field (_ed): { rec, was }. The
// record, its health results, its videos and a litter's new puppies are all checked before
// anything is written, so an error leaves everything as it was. The answer is JSON:
// { data } (the record as saved), or { error, field }.
import { escapeHtml as esc } from '../../lib/html.js';
import { json } from '../../lib/http.js';
import { HEALTH_FIELDS, PUPPY_FIELDS, ContentError, cleanRecord, pupStatus } from '../../content/model.js';
import { KINDS, listRecords, saveRecord, setField, removeRecord } from '../../content/records.js';
import { DOG_PLACES, loadBuild, rulesFor } from '../../content/rules.js';
import { lifeStage, sameCountry } from '../../content/fields.js';
import { litterBreed, sharedBreed } from '../../content/breeds.js';
import { cleanTags, shownTags } from '../../content/tags.js';
import { listEmbeds, addEmbed, removeEmbed, EmbedError, EMBEDS_PER_PLACE } from '../../embedStore.js';
import { PROVIDERS, readEmbedLink } from '../../embeds.js';
import { tagPhotos } from '../../photoTags.js';
import { labelFor } from '../forms.js';
import { EDITOR_LINES } from '../wording-editor.js';
import { sayError, sayMessage } from '../wording.js';
import { editorHtml } from '../../../public/_kp/m/editor.js';

export const EDITED = { dogs: 'dog', litters: 'litter', puppies: 'pup' };

// The editor's name for each column. What isn't one to one (whose, stage, from, the
// parents, a puppy's price) is in toEditor and fromEditor.
const COLS = {
  dogs: { call: 'call_name', sex: 'sex', reg: 'registered_name', born: 'date_of_birth', color: 'color', weight: 'weight', registry: 'registry', titles: 'titles', breed: 'breed', photo: 'photo_id', bio: 'bio',
    price: 'price', coWith: 'co_owned_with_ids', livesWith: 'lives_with_kennel_id', owner: 'owner_name', ownerUrl: 'owner_url', importFrom: 'import_country', country: 'country_of_origin',
    offImport: 'import_descended_off', offChamp: 'champion_descended_off', pedShow: 'show_pedigree', regNo: 'registration_number', sireName: 'sire_name', damName: 'dam_name', healthShow: 'health_display', tags: 'tags', show: 'show_on_site', slug: 'slug' },
  litters: { name: 'name', stage: 'stage', breeder: 'outside_name', breederUrl: 'outside_url', waitlist: 'outside_waitlist_url', line: 'summary', breed: 'breed', sireName: 'sire_name', damName: 'dam_name',
    born: 'born_on', ready: 'ready_on', deposits: 'deposits_on', planLabel: 'plan_label', expected: 'expected_label', goingHome: 'ready_label', priceF: 'price_female', priceM: 'price_male', fullF: 'full_reg_female', fullM: 'full_reg_male',
    depF: 'deposit_female', depM: 'deposit_male', priceNote: 'price_note', showPrices: 'show_prices', showPlaced: 'show_placed', askFull: 'ask_full_reg', tagged: 'show_puppy_photos', show: 'show_on_site', slug: 'slug' },
  puppies: { name: 'name', sex: 'sex', collar: 'collar', color: 'color', status: 'status', registration: 'registration', registry: 'registry', price: 'price', photo: 'photo_id', bio: 'bio', moreUrl: 'more_photos_url', slug: 'slug' },
};
// The editor's fields that stand for a column of their own, for labels, locks and errors.
const ALSO = {
  dogs: { whose: 'co_owned', stage: 'life_stage', from: 'imported', sire: 'sire_id', dam: 'dam_id' },
  litters: { whose: 'outside', sire: 'sire_id', dam: 'dam_id' },
  puppies: {},
};
const FIELD_OF = Object.fromEntries(Object.keys(COLS).map((k) => [k, {
  ...Object.fromEntries(Object.entries({ ...COLS[k], ...ALSO[k] }).map(([f, c]) => [c, f])),
  ...(k === 'dogs' ? { status: 'stage', outside: 'whose' } : {}),
}]));

const typeOf = (kind, col) => KINDS[kind].fields[col]?.type;
const parsed = (x) => { try { const v = JSON.parse(x ?? 'null'); return Array.isArray(v) ? v : null; } catch { return null; } };
const parentIn = (row, role) => row[`${role}_id`] || (row[`${role}_name`] ? 'name' : '');

// A record (or what a form sent) as the editor has it.
export function toEditor(kind, row, home = '') {
  const out = { kind: EDITED[kind], id: row.id ?? '', isNew: !row.id, linked: row.source === 'kennelos' };
  for (const [f, c] of Object.entries(COLS[kind])) {
    const type = typeOf(kind, c), v = row[c];
    out[f] = type === 'bool' ? Boolean(v) : type === 'list' ? v ?? [] : v === null || v === undefined ? '' : type === 'int' ? String(v) : v;
  }
  if (kind !== 'puppies') for (const role of ['sire', 'dam']) out[role] = parentIn(row, role);
  if (kind === 'dogs') {
    out.stage = lifeStage(row);
    out.whose = row.outside ? 'other' : row.co_owned ? (row.lives_away ? 'coaway' : 'co') : row.id || 'outside' in row ? 'mine' : '';
    out.notHome = Boolean(row.not_home);
    out.from = row.imported ? 'import' : home && row.country_of_origin && !sameCountry(row.country_of_origin, home) ? 'abroad' : 'here';
    out.healthShow ||= 'normal_only';
  }
  if (kind === 'litters') { out.whose = row.outside ? 'other' : 'mine'; out.stage ||= 'planned'; }
  if (kind === 'puppies') { out.status = pupStatus(row.status) || 'coming_soon'; out.priceKind = row.price === null || row.price === undefined ? 'litter' : 'own'; }
  return out;
}

// What the editor sent, as the record stores it. `rec` is the stored one (or null).
export function fromEditor(kind, e, rec) {
  const v = {};
  const text = (x) => { const s = String(x ?? '').trim(); return s === '' ? null : s; };
  for (const [f, c] of Object.entries(COLS[kind])) {
    const type = typeOf(kind, c);
    v[c] = type === 'bool' ? Boolean(e[f]) : type === 'list' ? (Array.isArray(e[f]) ? e[f].map(String) : []) : type === 'int' ? (text(e[f]) === null ? null : Number(e[f])) : text(e[f]);
  }
  if (kind !== 'puppies') {
    for (const role of ['sire', 'dam']) {
      v[`${role}_id`] = e[role] && e[role] !== 'name' ? String(e[role]) : null;
      if (e[role] !== 'name') v[`${role}_name`] = null;
    }
  }
  if (kind === 'dogs') {
    const [status, upcoming, forSale] = DOG_PLACES[e.stage] ?? DOG_PLACES.breeding;
    Object.assign(v, { status, upcoming, for_sale: forSale, outside: e.whose === 'other', co_owned: e.whose === 'co' || e.whose === 'coaway', lives_away: e.whose === 'coaway', imported: e.from === 'import' });
    if (e.from !== 'import') v.import_country = null;
    if (e.stage !== 'for_sale' || e.whose === 'other') v.price = null;
    // Not asked for any more; what a dog has stays (the owner, 2026-12-30).
    v.role = rec?.role ?? null;
    v.died_on = rec?.died_on ?? null;
  }
  if (kind === 'litters') v.outside = e.whose === 'other';
  if (kind === 'puppies' && e.priceKind !== 'own') v.price = null;
  return v;
}

export function editorScreens({ base, env, say, site, lockedFor, library, photos, tags }) {
  const db = env.DB;
  const all = async (sql, ...args) => (await db.prepare(sql).bind(...args).all()).results;
  const place = (kind, id) => `${{ dogs: 'dog', litters: 'litter' }[kind]}:${id}`;

  // The editor's labels and hints, from the owner's list (forms.js LABELS), and its lines.
  function words(kind) {
    const out = {};
    for (const k of Object.keys(EDITOR_LINES)) out[k.slice(3)] = say(k);
    const named = (f, group, col) => { const [l, h] = labelFor(group, col, say); out[`l_${f}`] = l; if (h) out[`h_${f}`] = h; };
    for (const [f, c] of Object.entries({ ...COLS[kind], ...ALSO[kind] })) named(f, kind, c);
    out.h_slug = say('ed.address_hint');
    if (kind === 'puppies') out.l_priceKind = say('ed.price_tile');
    out.l_owner_dog = labelFor('dogs', 'owner_name', say)[0];
    for (const [f, c] of [['h_test', 'test'], ['h_result', 'result'], ['h_normal', 'normal'], ['h_date', 'date'], ['h_url', 'verify_url'], ['h_type', 'test_type']]) [out[`l_${f}`]] = labelFor('health', c, say);
    for (const v of HEALTH_FIELDS.test_type.values) out[`type_${v}`] = say(`c.test_type.${v}`);
    if (kind === 'dogs') for (const s of Object.keys(DOG_PLACES)) out[`stage_${s}`] = say(`c.life_stage.${s}`);
    return out;
  }

  const dogLine = (d, live, withAnc, siteDogs) => ({
    id: d.id, call: d.call_name, sex: d.sex ?? '', breed: d.breed ?? '', photo: live.has(d.photo_id) ? d.photo_id : '', whose: d.outside ? 'other' : 'mine', owner: d.owner_name ?? '',
    sire: parentIn(d, 'sire'), dam: parentIn(d, 'dam'), sireName: d.sire_name ?? '', damName: d.dam_name ?? '', ...(withAnc ? { anc: ancestors(d, siteDogs) } : {}),
  });
  // KennelOS's ancestors of a dog, by path, each with the dog on the site that it is.
  function ancestors(d, siteDogs) {
    const sent = parsed(d.ancestors);
    if (!sent) return {};
    const by = new Map();
    for (const x of siteDogs) for (const k of [x.kennelos_ancestor_id, x.kennelos_id]) if (k) by.set(k, x.id);
    return Object.fromEntries(sent.map((a) => {
      const dog = a.id ? by.get(a.id) : null;
      return [a.path, { name: a.call_name ?? a.registered_name ?? '', id: a.id ?? '', dog: dog && dog !== d.id ? dog : '' }];
    }));
  }

  // Everything the editor's page needs. `rec`: the stored record, or null for a new one.
  // `values`: what an older page's form sent, to show again with its error.
  async function data(kind, rec, { litter = null, values = null, error = null } = {}) {
    const row = await db.prepare('SELECT country, show_other_prices, portal_on FROM sites WHERE id = ?').bind(site.id).first();
    const home = row.country ?? '';
    const list = await photos();
    const live = new Set(list.map((p) => p.id));
    const siteDogs = kind === 'puppies' ? [] : await all('SELECT id, call_name, sex, breed, photo_id, outside, owner_name, sire_id, dam_id, sire_name, dam_name, ancestors, kennelos_id, kennelos_ancestor_id FROM dogs WHERE site_id = ? ORDER BY sort, call_name', site.id);
    const { rules, own } = await buildOf();
    const start = rec ?? { ...KINDS[kind].defaults, outside: undefined, ...(kind === 'dogs' ? { breed: sharedBreed(siteDogs.filter((d) => !d.outside)) } : {}) };
    if (!rec) delete start.outside;

    const full = async (r) => {
      const e = toEditor(kind, r, home);
      if (e.photo && !live.has(e.photo)) e.photo = '';
      if (kind === 'dogs') {
        e.anc = rec ? ancestors(rec, siteDogs) : {};
        e.health = rec ? (await listRecords(env, site.id, 'health', rec.id)).map((h) => ({ id: h.id, test: h.test, result: h.result, normal: Boolean(h.normal), show: Boolean(h.show), date: h.date ?? '', url: h.verify_url ?? '', type: h.test_type ?? '', kos: h.source === 'kennelos' })) : [];
      }
      if (kind === 'litters') e.puppies = rec ? (await listRecords(env, site.id, 'puppies', rec.id)).map((p) => ({ id: p.id, name: p.name, sex: p.sex, status: pupStatus(p.status), photo: live.has(p.photo_id) ? p.photo_id : '' })) : [];
      if (kind !== 'puppies') e.videos = rec ? (await listEmbeds(env, site.id, place(kind, rec.id))).map((x) => ({ id: x.id, from: PROVIDERS[x.provider]?.name ?? x.provider, title: x.title ?? '' })) : [];
      return e;
    };
    const saved = await full(start);
    const shown = values ? { ...await full({ ...start, ...values, id: rec?.id, source: rec?.source }) } : saved;

    const lock = new Set([...(rec ? await lockedFor(kind, rec) ?? [] : [])].map((c) => FIELD_OF[kind][c]).filter(Boolean));
    // Whose dog a KennelOS dog is, is KennelOS's, save for her own Not my dog on it.
    if (kind === 'dogs' && rec?.outside && !(rec.kennelos_origin & 4)) shown.notMine = saved.notMine = true;
    const subject = rec ? [`${EDITED[kind] === 'pup' ? 'puppy' : EDITED[kind]}:${rec.id}`] : [];
    const taggedBy = await tags();
    const of = (s) => list.filter((p) => (taggedBy.get(p.id) ?? []).includes(s)).map((p) => p.id);
    const url = kind === 'puppies' ? `${base}/litters/${litter.id}/puppies` : `${base}/${kind}`;
    const lib = library({ tags: [...subject, ...(litter ? [`litter:${litter.id}`] : [])], alt: rec ? rec.call_name ?? rec.name : '' });
    const ctx = {
      base, url: rec ? `${url}/${rec.id}` : `${url}/new`, post: rec ? `${url}/${rec.id}` : `${url}/new`, today: new Date().toISOString().slice(0, 10),
      back: litter ? { href: `${base}/litters/${litter.id}`, label: litter.name } : row.portal_on ? { href: `${base}/kennel`, label: say('ed.back_dogs') } : { href: url, label: say(`list.${kind}.title`) },
      lock: [...lock], home, otherPrices: Boolean(row.show_other_prices), portal: Boolean(row.portal_on),
      off: rec?.hidden_by_kennelos ? 'not_sent' : rec?.left_site_at ? 'leaving' : '',
      partners: kind === 'dogs' ? (await listRecords(env, site.id, 'partners')).map((p) => ({ id: p.id, name: p.name })) : [],
      tags: kind === 'dogs' ? own : [],
      dogs: siteDogs.map((d) => dogLine(d, live, kind === 'dogs', siteDogs)),
      breeds: [...new Map(siteDogs.map((d) => d.breed?.trim()).filter(Boolean).map((b) => [b.toLowerCase(), b])).values()].sort(),
      photos: [...new Set([...subject.flatMap(of), ...(litter ? of(`litter:${litter.id}`) : [])])],
      library: { ...lib, failed: say('library.failed') }, videosMax: EMBEDS_PER_PLACE,
      healthOrder: rec?.source !== 'kennelos' || rules.landing.health_order === 'hers',
      origin: { import: rules.words.origin_import, foreign: rules.words.origin_foreign },
      reads: { available: rules.status.available.words, placed: rules.status.placed.words, staying: rules.status.staying.words, coming_soon: rules.status.undecided.words },
      max: Object.fromEntries(Object.entries(COLS[kind]).map(([f, c]) => [f, KINDS[kind].fields[c]?.max]).filter(([f, m]) => typeof m === 'number' && typeOf(kind, COLS[kind][f]) === 'text')),
      litter: null,
    };
    if (litter) {
      const parent = async (id) => (id ? db.prepare('SELECT breed FROM dogs WHERE id = ? AND site_id = ?').bind(id, site.id).first('breed') : null);
      const l = toEditor('litters', litter);
      ctx.litter = { name: l.name, born: l.born, ready: l.ready, showPrices: l.showPrices, showPlaced: l.showPlaced, askFull: l.askFull, priceF: l.priceF, priceM: l.priceM, fullF: l.fullF, fullM: l.fullM, breed: litterBreed(litter.breed, await parent(litter.dam_id), await parent(litter.sire_id)) };
    }
    return { rec: shown, saved, ctx, words: words(kind), note: error ?? '', noteBad: Boolean(error) };
  }
  let build = null;
  const buildOf = async () => (build ??= await (async () => { const b = await loadBuild(env, site.id); return { rules: rulesFor(b).rules, own: shownTags(cleanTags(b.tags).own).map((x) => ({ id: x.id, words: x.words })) }; })());

  // The page: the editor drawn, and its data for the browser (no script inside it runs).
  async function screen(kind, rec, more = {}) {
    const d = await data(kind, rec, more);
    if (more.note) d.note = more.note;
    const text = JSON.stringify(d).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
    return {
      title: rec ? rec.call_name ?? rec.name : say(`ed.${EDITED[kind]}_new`), editor: true, tab: d.ctx.portal ? 'dogs' : null, // her tabs stay, as in the prototype
      body: `<div id="ed"><div id="ed-app">${editorHtml(d)}</div><dialog><div class="in"></div></dialog></div><script type="application/json" id="ed-data">${text}</script><noscript><p>${esc(say('ed.see'))}</p></noscript>`,
    };
  }

  // Her own health results and links, checked before anything is written.
  // A page open from before the type was on it sends none: what's stored stays.
  const healthRow = (x, cur) => cleanRecord(HEALTH_FIELDS, { test: x.test || null, result: x.result || null, normal: Boolean(x.normal), show: Boolean(x.show), date: x.date || null, verify_url: x.url || null, test_type: (x.type === undefined ? cur?.test_type : x.type) || null }, 'health');
  const at = (field, fn) => { try { return fn(); } catch (err) { if (err instanceof ContentError || err instanceof EmbedError) err.edField = field; throw err; } };

  async function save(kind, rec, form, { litter = null } = {}) {
    let sent = null;
    try { sent = JSON.parse(String(form.get('_ed'))); } catch { sent = null; }
    const e = sent?.rec;
    if (!e || typeof e !== 'object') return json({ error: say('list.error', { error: '' }) }, 400);
    const label = (col) => labelFor(kind, col, say)[0];
    try {
      const values = fromEditor(kind, e, rec);
      const lock = rec ? await lockedFor(kind, rec) ?? [] : [];
      for (const c of lock) if (Object.hasOwn(KINDS[kind].fields, c)) values[c] = rec[c];
      // A litter's breed typed the same as its parents' isn't one of its own: it follows them.
      if (kind === 'litters' && values.breed) {
        const breed = async (id) => (id ? db.prepare('SELECT breed FROM dogs WHERE id = ? AND site_id = ?').bind(id, site.id).first('breed') : null);
        if (values.breed.toLowerCase() === litterBreed(null, await breed(values.dam_id), await breed(values.sire_id)).toLowerCase()) values.breed = null;
      }
      const was = (k) => new Set((sent.was?.[k] ?? []).map((x) => x.id));
      const listOf = (k) => (Array.isArray(e[k]) ? e[k] : []);

      const stored = kind === 'dogs' && rec ? new Map((await listRecords(env, site.id, 'health', rec.id)).map((h) => [h.id, h])) : new Map();
      const health = kind === 'dogs' ? listOf('health').map((x) => ({ id: x.id, row: at('health', () => healthRow(x, stored.get(x.id))) })).filter((x) => stored.has(x.id) || !was('health').has(x.id)) : [];
      const pups = kind === 'litters' && rec?.source !== 'kennelos' ? listOf('puppies').filter((p) => p.isNew).map((p) => ({ name: String(p.name ?? '').trim(), sex: p.sex, status: 'coming_soon' })) : [];
      for (const p of pups) at('puppies', () => cleanRecord(PUPPY_FIELDS, { ...p, slug: 'x' }, 'puppies'));
      const embeds = kind !== 'puppies' && rec ? await listEmbeds(env, site.id, place(kind, rec.id)) : [];
      const links = kind === 'puppies' ? [] : listOf('videos').filter((x) => x.link);
      const seen = new Set(embeds.filter((x) => listOf('videos').some((y) => y.id === x.id)).map((x) => `${x.provider} ${x.item}`));
      for (const x of links) {
        const { provider, item } = at('videos', () => readEmbedLink(x.link));
        at('videos', () => { if (seen.has(`${provider} ${item}`)) throw new EmbedError("That one's already here."); });
        seen.add(`${provider} ${item}`);
      }
      at('videos', () => { if (seen.size > EMBEDS_PER_PLACE) throw new EmbedError(`At most ${EMBEDS_PER_PLACE} videos and posts in one place.`); });

      const saved = await saveRecord(env, site.id, kind, rec?.id ?? null, values, litter?.id ?? null);

      for (const { id, row } of health) {
        const cur = stored.get(id);
        if (!cur) await saveRecord(env, site.id, 'health', null, row, saved.id);
        else if (cur.source === 'kennelos') { if (Number(cur.show) !== Number(row.show)) await setField(env, site.id, 'health', id, 'show', row.show); }
        else if (Object.entries(row).some(([k, v]) => (cur[k] ?? null) !== (v ?? null))) await saveRecord(env, site.id, 'health', id, row, saved.id);
      }
      const kept = new Set(health.map((x) => x.id));
      for (const [id, h] of stored) if (h.source !== 'kennelos' && was('health').has(id) && !kept.has(id)) await removeRecord(env, site.id, 'health', id);
      for (const p of pups) await saveRecord(env, site.id, 'puppies', null, p, saved.id);
      if (kind !== 'puppies') await saveVideos(place(kind, saved.id), listOf('videos'), embeds, was('videos'));
      if (values.photo_id) await tagPhotos(env, site.id, [values.photo_id], [`${kind === 'dogs' ? 'dog' : 'puppy'}:${saved.id}`, ...(litter ? [`litter:${litter.id}`] : [])]);
      return json({ data: await data(kind, saved, { litter }) });
    } catch (err) {
      if (err instanceof EmbedError) return json({ error: sayMessage('videos', err.message, say), field: 'videos' });
      if (!(err instanceof ContentError)) throw err;
      const col = String(err.path ?? '').split('.').pop().replace(/\[\d+\]$/, '');
      return json({ error: sayError(err.message, say, err.edField === 'health' ? (c) => labelFor('health', c, say)[0] : label), field: err.edField ?? FIELD_OF[kind][col] ?? '' });
    }
  }

  // Its videos and posts as she left them: those taken off go, new links are added, and
  // the order is hers.
  async function saveVideos(where, wanted, cur, was) {
    const order = [];
    for (const x of cur) if (was.has(x.id) && !wanted.some((y) => y.id === x.id)) await removeEmbed(env, site.id, x.id);
    for (const x of wanted) {
      if (x.link) order.push(await addEmbed(env, site.id, where, { link: x.link }));
      else if (cur.some((y) => y.id === x.id)) order.push(x.id);
    }
    const now = (await listEmbeds(env, site.id, where)).map((x) => x.id);
    const next = [...order, ...now.filter((id) => !order.includes(id))];
    if (next.some((id, i) => id !== now[i])) await db.batch(next.map((id, i) => db.prepare('UPDATE embeds SET sort = ? WHERE id = ? AND site_id = ?').bind(i, id, site.id)));
  }

  // Make a dog record, for a parent that isn't on the site: another kennel's dog, with
  // what she knows of it. Answers with the dog as the parent lists have it.
  async function make(request) {
    let d = null;
    try { d = await request.json(); } catch { d = null; }
    try {
      const made = await saveRecord(env, site.id, 'dogs', null, { call_name: String(d?.name ?? '').trim() || null, sex: d?.sex, breed: String(d?.breed ?? '').trim() || null, owner_name: String(d?.owner ?? '').trim() || null, outside: 1 });
      return json({ dog: dogLine(made, new Set(), true, []) });
    } catch (err) {
      if (!(err instanceof ContentError)) throw err;
      return json({ error: sayError(err.message, say, (col) => labelFor('dogs', col, say)[0]) });
    }
  }

  return { screen, save, make };
}
