// The dog, litter and puppy editors (docs/plans/done/editor-redesign.md, section 8; the look
// is docs/reference/editor-prototype.html, and its styles are editor.css).
//
// A record's first screen is its tiles; a tile opens one part of it, at #<part>. One Save,
// pinned at the bottom, sends the whole record.
//
// The same code draws the page on the server (src/manage/screens/editor.js imports
// editorHtml) and in the browser, so the screen is there before this file runs. The
// page carries everything as data: { rec, ctx, words }. The words are the owner's list
// (src/manage/wording-editor.js), read with t('key'); field labels are label(f).
const ALL = { S: null };
const $ = () => ALL.S;
const R = () => ALL.S.draft;
const C = () => ALL.S.ctx;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = (x) => JSON.parse(JSON.stringify(x));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const has = (v) => (Array.isArray(v) ? v.length > 0 : v !== '' && v !== null && v !== undefined && v !== false);
// A line of the owner's list, as plain text; tb: the same as html, what's filled in bold.
const t = (k, v = {}) => ($().words[k] ?? k).replace(/\{(\w+)\}/g, (m, n) => (n in v ? String(v[n]) : m));
const tb = (k, v = {}) => esc($().words[k] ?? k).replace(/\{(\w+)\}/g, (m, n) => (n in v ? `<b>${esc(v[n])}</b>` : m));
const tn = (k, n, v = {}) => t(`${k}_${n === 1 ? 'one' : 'many'}`, { n, ...v });
const low = (s) => s.charAt(0).toLowerCase() + s.slice(1);

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
// Countries to pick from as she types (any other can be typed), as KennelOS writes them.
export const COUNTRIES = ['Argentina', 'Australia', 'Austria', 'Belarus', 'Belgium', 'Brazil', 'Bulgaria', 'Canada', 'Croatia', 'Czech Republic', 'Denmark', 'Estonia', 'Finland', 'France', 'Germany', 'Greece', 'Hungary', 'Ireland', 'Italy', 'Latvia', 'Lithuania', 'Mexico', 'Netherlands', 'New Zealand', 'Norway', 'Poland', 'Portugal', 'Romania', 'Russia', 'Serbia', 'Slovakia', 'Slovenia', 'South Africa', 'Spain', 'Sweden', 'Switzerland', 'Ukraine', 'United Kingdom', 'United States'];

// ---------- Reading records ----------
const icon = (n) => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const ymd = (s) => (/^\d{4}-\d\d-\d\d$/.test(s || '') ? s.split('-').map(Number) : null);
const dLong = (s) => { const p = ymd(s); return p ? `${MON[p[1] - 1]} ${p[2]}, ${p[0]}` : ''; };
const dShort = (s) => { const p = ymd(s); return p ? `${MON[p[1] - 1]} ${p[2]}` : ''; };
const calPage = (s) => {
  const p = ymd(s);
  if (!p) return '<span class="calpage none" aria-hidden="true"><b>–</b><span>?</span><i>&nbsp;</i></span>';
  return `<span class="calpage" aria-hidden="true"><b>${MON[p[1] - 1].toUpperCase()}</b><span>${p[2]}</span><i>${DAY[new Date(p[0], p[1] - 1, p[2]).getDay()]}</i></span>`;
};
function age(s) {
  const a = ymd(s), n = ymd(C().today);
  if (!a || !n) return '';
  const d = Math.round((Date.UTC(n[0], n[1] - 1, n[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 864e5);
  if (d < 0) return '';
  if (d < 120) return t('weeks_old', { n: Math.floor(d / 7) });
  let m = (n[0] - a[0]) * 12 + n[1] - a[1];
  if (n[2] < a[2]) m--;
  return m < 24 ? t('months_old', { n: m }) : t('years_old', { n: Math.floor(m / 12) });
}
const usd = (v) => (has(v) ? `$${Number(v).toLocaleString('en-US')}` : '');
const pic = (id, alt = '', cls = '') => `<span class="ph ${id ? 'pic' : ''} ${cls}">${id ? `<img src="${esc(`${C().base}/photos/${id}/thumb`)}" alt="${esc(alt)}" loading="lazy">` : ''}</span>`;
const girl = (s) => s === 'female';
const sexMark = (s) => (s ? `<span class="sex ${girl(s) ? 'f' : 'm'}" role="img" aria-label="${esc(t(girl(s) ? 'girl' : 'boy'))}">${girl(s) ? '♀' : '♂'}</span>` : '');
const partner = (id) => C().partners.find((p) => p.id === id)?.name ?? '';
const tagWords = (id) => C().tags.find((x) => x.id === id)?.words ?? '';
const dogOf = (id) => C().dogs.find((d) => d.id === id);
const breedOf = (d) => String(d?.breed ?? '').trim();
const isCo = (r) => r.whose === 'co' || r.whose === 'coaway';
const parentOf = (r, k) => (r[k] === 'name' ? { name: r[`${k}Name`], typed: true } : r[k] ? { id: r[k], name: dogOf(r[k])?.call, dog: dogOf(r[k]) } : null);
const parentPic = (p) => p?.dog?.photo ?? '';

// A litter's breed: hers if she typed one, else its parents' (the same rule as
// src/content/breeds.js litterBreed, with why there is none).
export function breedFromParents(l) {
  const ps = ['dam', 'sire'].map((k) => parentOf(l, k));
  if (ps.some((p) => !p)) return { breed: '', why: t('breed_wait') };
  const bs = ps.map((p) => breedOf(p.dog));
  const i = bs.findIndex((b) => !b);
  if (i >= 0) return { breed: '', why: t('breed_missing', { name: ps[i].name || t(i ? 'the_sire' : 'the_dam') }) };
  return { breed: bs[0].toLowerCase() === bs[1].toLowerCase() ? bs[0] : `${bs[0]} × ${bs[1]}` };
}
const litterBreed = (l) => (l.breed.trim() ? { breed: l.breed.trim(), own: true } : breedFromParents(l));

const abroad = (c) => { const h = C().home.trim().toLowerCase(); return Boolean(c.trim() && h && c.trim().toLowerCase() !== h); };
// What the dog's own page says of where it's from (src/content/fields.js originOf).
function originTag(d) {
  const c = d.country.trim();
  if (d.from === 'import') { const f = d.importFrom.trim() || c; return C().origin.import + (f ? ` • ${f}` : ''); }
  return abroad(c) ? `${C().origin.foreign} • ${c}` : '';
}

// ---------- What KennelOS owns ----------
const locked = (r, f) => Boolean(r.linked && C().lock.includes(f) && !(f === 'whose' && r.notMine));

// ---------- Choices: what each answer needs. Leaving one clears what the next has no place for ----------
const STAGES = { breeding: 'paw', upcoming: 'star', for_sale: 'home', retired: 'clock', remembered: 'heart' };
const LSTAGE = { planned: 'cal', current: 'paw', past: 'clock' };
const PSTAT = { available: 'check', placed: 'heart', staying: 'home', coming_soon: 'clock', hidden: 'lock' };
const WHOSE = { mine: 'home', co: 'people', coaway: 'people', other: 'link' };
const NEEDS = {
  dog: { whose: { co: ['coWith'], coaway: ['livesWith', 'coWith'], other: ['owner', 'ownerUrl'] }, stage: { for_sale: ['price'] }, from: { import: ['importFrom', 'country'], abroad: ['country'] }, sire: { name: ['sireName'] }, dam: { name: ['damName'] } },
  litter: { whose: { other: ['breeder', 'breederUrl', 'waitlist'] }, stage: { planned: ['planLabel', 'expected', 'goingHome'], current: ['born', 'ready', 'deposits'], past: ['born', 'ready'] }, sire: { name: ['sireName'] }, dam: { name: ['damName'] } },
  pup: { priceKind: { own: ['price'] } },
};
const stageWord = (r, v) => (r.kind === 'dog' ? $().words[`stage_${v}`] : t(v));
const label = (f) => $().words[`l_${f}`] ?? f;
const hint = (f) => $().words[`h_${f}`] ?? '';
const shown = (r, f) => {
  const v = r[f];
  if (f === 'coWith') return v.map(partner).filter(Boolean).join(', ');
  if (f === 'livesWith') return partner(v);
  if (f === 'price') return usd(v);
  return ['born', 'ready', 'deposits'].includes(f) ? dLong(v) : String(v);
};
function optName(r, f, v) {
  if (f === 'whose') return r.kind === 'litter' ? (v === 'other' ? t('other') : t('my_litter')) : v === 'mine' ? t('mine') : v === 'other' ? t('other') : v ? t('co') : t('not_set');
  if (f === 'stage') return stageWord(r, v);
  if (f === 'from') return t(`from_${v}`);
  if (f === 'priceKind') return t(`price_${v}_long`);
  if (f === 'sire' || f === 'dam') return v === 'name' ? t('parent_other_short') : v ? dogOf(v)?.call ?? '' : t(`${f}_none`);
  return v;
}
// Another kennel's dog is never Up and coming or Looking for a home on her site.
const OUT_STAGES = ['breeding', 'retired', 'remembered'];

export function losing(r, f, v) {
  const n = NEEDS[r.kind][f] ?? {}, keep = n[v] ?? [];
  const out = (n[r[f]] ?? []).filter((x) => !keep.includes(x) && has(r[x]) && (f === 'whose' || !locked(r, x))).map((x) => ({ f: x, name: label(x), was: shown(r, x) }));
  if (r.kind === 'dog' && f === 'whose' && v === 'other' && !OUT_STAGES.includes(r.stage)) {
    out.push({ f: 'stage', name: label('stage'), was: t('goes_back', { stage: stageWord(r, r.stage), to: stageWord(r, 'breeding') }) });
    if (has(r.price)) out.push({ f: 'price', name: label('price'), was: usd(r.price) });
  }
  return out;
}

// ---------- Pieces ----------
const errOf = (f) => $().errs.find((e) => e.f === f);
const errLine = (f) => (errOf(f) ? `<span class="err" id="e-${f}">${esc(errOf(f).t)}</span>` : '');
// One part of a record: a tile on its first screen, and the view it opens.
const part = (k, tone, ic, title, body, { sum = '', vis = '', lock = false, to = '' } = {}) => ({ k, tone, ic, title, body, sum, vis, lock, to });
const input = (f, { lab = label(f), half, type = 'text', hint: h = hint(f), ph = '', list, mode } = {}) => `<div class="fld ${half ? 'half' : ''} ${errOf(f) ? 'bad' : ''}"><label for="f-${f}">${esc(lab)}</label><input id="f-${f}" data-f="${f}" type="${type}" value="${esc(R()[f])}"${C().max[f] ? ` maxlength="${C().max[f]}"` : ''}${ph ? ` placeholder="${esc(ph)}"` : ''}${list ? ` list="${list}"` : ''}${mode ? ` inputmode="${mode}"` : ''}${errOf(f) ? ` aria-invalid="true" aria-describedby="e-${f}"` : ''} autocomplete="off">${errLine(f)}${h ? `<span class="hint">${esc(h)}</span>` : ''}</div>`;
const link = (f, more = {}) => input(f, { type: 'url', mode: 'url', ph: 'https://', ...more });
const area = (f, ph = '') => `<div class="fld ${errOf(f) ? 'bad' : ''}"><label for="f-${f}">${esc(label(f))}</label><textarea id="f-${f}" data-f="${f}" placeholder="${esc(ph)}"${C().max[f] ? ` maxlength="${C().max[f]}"` : ''}>${esc(R()[f])}</textarea>${errLine(f)}</div>`;
const money = (f) => `<span class="money ${errOf(f) ? 'bad' : ''}"><input id="f-${f}" data-f="${f}" data-num inputmode="numeric" maxlength="6" value="${esc(R()[f])}" aria-label="${esc(label(f))}" autocomplete="off"></span>`;
const seg = (f, opts, lab, cur = R()[f]) => `<div class="fld ${errOf(f) ? 'bad' : ''}">${lab ? `<span class="lab">${esc(lab)}</span>` : ''}<div class="seg" role="group" aria-label="${esc(lab || label(f))}">${opts.map(([v, x]) => `<button type="button" id="o-${f}-${v || 'none'}" data-choose="${f}" data-v="${esc(v)}" aria-pressed="${cur === v}">${esc(x)}</button>`).join('')}</div>${errLine(f)}</div>`;
const cards = (f, map, word) => `<div class="fld ${errOf(f) ? 'bad' : ''}"><div class="opts" role="group" aria-label="${esc(label(f))}">${Object.keys(map).map((k) => `<button type="button" class="opt" id="o-${f}-${k}" data-choose="${f}" data-v="${k}" aria-pressed="${R()[f] === k}"><span class="ico">${icon(map[k])}</span><span>${esc(word(k))}</span></button>`).join('')}</div>${errLine(f)}</div>`;
const needs = (inner) => `<div class="need-in">${inner}</div>`;
const says = (html, warn, ic = warn ? 'alert' : 'globe') => `<p class="says ${warn ? 'warnish' : ''}">${icon(ic)}<span>${html}</span></p>`;
const live = (k) => `<div data-live="${k}">${LIVE[k](R())}</div>`;
const sw = (f) => `<label class="swrow" for="f-${f}"><span>${esc(label(f))}${hint(f) ? `<span class="hint">${esc(hint(f))}</span>` : ''}</span><input class="sw" type="checkbox" role="switch" id="f-${f}" data-f="${f}"${R()[f] ? ' checked' : ''}></label>`;
const kosTag = (w = 'from_kennelos') => `<span class="kos-tag">${icon('lock')}${esc(t(w))}</span>`;
const kos = (inner) => `<div class="kfacts">${kosTag()}${inner}</div>`;
const facts = (list) => `<dl class="factgrid">${list.map(([k, v, wide]) => `<div class="${wide ? 'wide' : ''}"><dt>${esc(k)}</dt><dd class="${v ? '' : 'none'}">${v ? esc(v) : esc(t('not_set'))}</dd></div>`).join('')}</dl>`;
const fact = (r, f, wide) => [label(f), shown(r, f), wide];
const fixed = (ic, x) => `<p class="fixed"><span class="ico">${icon(ic)}</span>${esc(x)}</p>`;
const sexSeg = () => `<div>${seg('sex', [['female', `♀ ${t('girl')}`], ['male', `♂ ${t('boy')}`]], label('sex'))}</div>`;
const sexWord = (s) => (s ? t(girl(s) ? 'girl' : 'boy') : '');
const pills = (f, opts) => `<div class="pillpick">${opts.map(([v, x]) => `<label><input type="checkbox" id="${f}-${esc(v)}" data-multi="${f}" value="${esc(v)}"${R()[f].includes(v) ? ' checked' : ''}>${esc(x)}</label>`).join('')}</div>`;
const nameOr = (r, w) => (r.kind === 'dog' ? r.call : r.name) || w;

// Its photo: those already of this record, and Add, which opens the photo library
// window every screen shares (photos.js [data-slot]; the hidden input tells it back).
function thumbs() {
  const r = R(), l = C().library, all = [...new Set([r.photo, ...C().photos].filter(Boolean))];
  const add = esc(t('photo_add'));
  return `<div class="fld ${errOf('photo') ? 'bad' : ''}"><span class="lab">${esc(label('photo'))}</span><div class="thumbs">${all.map((id, i) => `<button type="button" id="ph-${esc(id)}" data-act="photo" data-id="${esc(id)}" aria-pressed="${r.photo === id}" aria-label="${esc(t('photo_n', { n: i + 1 }))}">${pic(id)}</button>`).join('')}
    <div data-slot data-name="ed_photo" data-mode="one" data-library="${esc(l.list)}" data-upload="${esc(l.upload)}" data-tags="${esc(l.tags)}" data-alt="${esc(l.alt)}" data-none="" data-replace="${add}" data-choose="${add}" data-failed="${esc(l.failed)}" data-cancel="${esc(t('cancel'))}">
      <span class="ph-cur sr" aria-hidden="true">${r.photo ? `<img src="${esc(`${C().base}/photos/${r.photo}/thumb`)}" alt="">` : ''}</span><input type="hidden" name="ed_photo" value="${esc(r.photo)}"><button type="button" class="add" data-replace><span>${icon('camera')}${add}</span></button><button type="button" data-remove hidden></button></div></div>${errLine('photo')}</div>`;
}
const PLACES = { 'youtube.com': 'YouTube', 'youtu.be': 'YouTube', 'facebook.com': 'Facebook', 'fb.watch': 'Facebook', 'instagram.com': 'Instagram', 'vimeo.com': 'Vimeo', 'tiktok.com': 'TikTok' };
const videos = () => {
  const v = R().videos;
  return `<div class="fld ${errOf('videos') ? 'bad' : ''}"><span class="lab">${esc(t('videos'))}</span>${v.length ? `<ul class="rows">${v.map((x, i) => `<li><span class="ico">${icon('play')}</span><span class="main still"><b>${esc(x.title || x.link || x.from)}</b><small>${esc(x.from)}</small></span>${i ? `<button type="button" class="ibtn" data-act="vup" data-i="${i}" aria-label="${esc(t('move_up', { name: x.title || x.from }))}">${icon('up1')}</button>` : ''}<button type="button" class="ibtn" data-act="vdel" data-i="${i}" aria-label="${esc(t('remove', { name: x.title || x.from }))}">${icon('x')}</button></li>`).join('')}</ul>` : ''}
  ${v.length < C().videosMax ? `<div class="addline"><input id="v-new" type="url" inputmode="url" aria-label="${esc(t('video_label'))}" placeholder="${esc(t('video_ph'))}" value="${esc($().vnew ?? '')}"><button type="button" class="btn line" data-act="vadd">${esc(t('add'))}</button></div>` : ''}${errLine('videos')}</div>`;
};
const last = (r, what) => {
  const name = nameOr(r, what);
  return part('address', '', 'link', t('address'), `<div class="fld ${errOf('slug') ? 'bad' : ''}"><label for="f-slug">${esc(label('slug'))}</label><input id="f-slug" data-f="slug" maxlength="60" value="${esc(r.slug)}" placeholder="${esc(t('address_ph'))}" autocomplete="off" autocapitalize="none" spellcheck="false">${errLine('slug')}<span class="hint">${esc(t('address_hint'))}</span></div>${r.isNew ? '' : `<button type="button" class="btn danger" data-act="remove" data-what="${esc(name)}">${esc(t('remove', { name }))}</button>`}`);
};
const onoff = () => `<label class="onoff" for="f-show"><input class="sw" type="checkbox" role="switch" id="f-show" data-f="show"${R().show ? ' checked' : ''}><span>${esc(t('on_site'))}</span></label>`;
const lockedAns = (ic, x) => `<p class="ans"><span class="ico">${icon(ic)}</span>${esc(x)}</p>${kosTag()}`;
const headCard = (photos, name, sex, line, place, end) => `<section class="tile dark rec">${photos}<div class="who"><h1 class="pname">${esc(name)} ${sexMark(sex)}</h1><p class="small">${esc(line)}</p></div>${end}<p class="small place">${esc(place)}</p></section>`;

function parentPart(tone, r) {
  const one = (k) => {
    const p = parentOf(r, k), role = label(k), lock = locked(r, k), want = k === 'sire' ? 'male' : 'female';
    const row = p && p.name ? `<span class="prow par ${k === 'sire' ? 'boy' : ''}">${pic(parentPic(p))}<span class="lab"><span>${esc(p.name)}<small>${esc(role)}${p.dog?.whose === 'other' && p.dog.owner ? ` · ${esc(p.dog.owner)}` : ''}</small></span>${sexMark(want)}</span></span>` : `<span class="prow par blank"><span class="lab">${esc(t('parent_unset', { role }))}</span></span>`;
    if (lock) return `<div class="fld">${row}</div>`;
    // Boys for the sire and girls for the dam; a dog with no sex filled in is in both.
    const list = C().dogs.filter((d) => d.id !== r.id && (d.sex === want || !d.sex || r[k] === d.id));
    const own = r[k] === 'name' ? needs(`<div class="fld ${errOf(`${k}Name`) ? 'bad' : ''}"><input id="f-${k}Name" aria-label="${esc(label(`${k}Name`))}" placeholder="${esc(label(`${k}Name`))}" maxlength="60" data-f="${k}Name" value="${esc(r[`${k}Name`])}" autocomplete="off">${errLine(`${k}Name`)}</div>${r[`${k}Name`].trim() ? `<button type="button" class="btn text small start" data-act="make" data-k="${k}">${esc(t('make'))}</button>` : ''}`) : '';
    return `<div class="fld ${errOf(k) ? 'bad' : ''}">${row}<label class="sr" for="f-${k}">${esc(role)}</label><select id="f-${k}" data-choice="${k}"><option value="">${esc(t(`${k}_choose`))}</option>${list.map((d) => `<option value="${esc(d.id)}"${r[k] === d.id ? ' selected' : ''}>${esc(d.call)}</option>`).join('')}<option value="name"${r[k] === 'name' ? ' selected' : ''}>${esc(t('parent_other'))}</option></select>${errLine(k)}${own}</div>`;
  };
  const both = ['dam', 'sire'], lk = both.filter((k) => locked(r, k)), mine = both.filter((k) => !locked(r, k));
  const pd = parentOf(r, 'dam'), ps = parentOf(r, 'sire'), names = [pd?.name, ps?.name].filter(Boolean);
  const after = r.kind === 'litter'
    ? `<hr class="sep"><div class="fld ${errOf('breed') ? 'bad' : ''}"><label for="f-breed">${esc(label('breed'))}</label><input id="f-breed" data-f="breed" value="${esc(litterBreed(r).breed)}" maxlength="60" list="breeds" autocomplete="off">${errLine('breed')}</div>${live('litterBreed')}`
    : `<button type="button" class="btn line" data-act="pedigree">${icon('tree')}${esc(t('see_pedigree'))}</button>${live('ped')}`;
  return part('parents', tone, 'tree', t('parents'), `${lk.length ? kos(`<div class="parents">${lk.map(one).join('')}</div>`) : ''}${mine.length ? `<div class="parents">${mine.map(one).join('')}</div>` : ''}${after}`,
    { lock: lk.length === 2, sum: names.length ? names.join(' × ') : t('not_set'), vis: names.length ? `<span class="duo">${pic(parentPic(pd), '', 'round')}${pic(parentPic(ps), '', 'round')}</span>` : '' });
}

// Lines that follow the typing.
const LIVE = {
  // Show its pedigree, once it has both parents (the site draws whole generations only).
  ped: (r) => (parentOf(r, 'sire')?.name && parentOf(r, 'dam')?.name ? `<div class="swlist">${sw('pedShow')}</div>` : says(esc(t('pedigree_needs')))),
  origin: (d) => {
    const c = d.country.trim(), x = originTag(d), word = C().origin.foreign;
    if (d.from === 'here') return x ? says(tb('origin_reads', { what: x })) : '';
    if (d.from === 'abroad' && !c) return says(tb('origin_need', { word }), true);
    if (d.from === 'abroad' && !C().home.trim()) return says(tb('origin_home', { word }), true);
    if (d.from === 'abroad' && !x) return says(tb('origin_same', { country: c, word }), true);
    return says(tb('origin_reads', { what: x }));
  },
  place: (d) => says(esc(placeOf(d)), !d.show || C().off === 'not_sent'),
  breed: (d) => (breedOf(d) ? '' : says(esc(t('breed_none')), true)),
  litterBreed: (l) => {
    const b = litterBreed(l);
    if (b.own) return breedFromParents(l).breed ? `<button type="button" class="btn text small" data-act="parentbreed">${esc(t('breed_use'))}</button>` : '';
    return b.breed ? `<p class="hint">${esc(t('breed_parents'))}</p>` : says(esc(b.why), true);
  },
  range: (l) => { const p = priceRange(l); return says(p ? tb('reads', { what: p }) : esc(t('no_prices')), false, 'dollar'); },
  pupPrice: (p) => says(tb('reads', { what: pupPrice(p) }), false, 'dollar'),
};
function placeOf(d) {
  if (C().off === 'not_sent') return t('place_not_sent');
  if (!d.show) return t('place_off');
  if (d.whose === 'other') return t('place_other');
  if (d.notHome) return t('place_not_home');
  if (d.whose === 'coaway') return t('place_away');
  if (d.stage === 'breeding') return t(d.sex ? (girl(d.sex) ? 'place_girls' : 'place_boys') : 'place_dogs');
  return t({ upcoming: 'place_upcoming', for_sale: 'place_sale' }[d.stage] ?? 'place_page');
}
function litterPlace(l) {
  if (C().off) return t(C().off === 'leaving' ? 'litter_leaving' : 'place_not_sent');
  if (!l.show) return t('litter_off');
  if (l.whose === 'other') return t('litter_other');
  if (l.stage === 'planned') return t('litter_coming');
  if (l.stage === 'past') return t('litter_past');
  if (ymd(l.deposits) && l.deposits > C().today) return t('litter_coming_until', { day: dShort(l.deposits) });
  return t(l.puppies.some((p) => p.status !== 'hidden') ? 'litter_page' : 'litter_page_soon');
}
// The figures as the site works them out (src/content/prices.js): one sex empty is the other's.
const either = (l, k, sex) => l[k + (sex === 'male' ? 'M' : 'F')] || l[k + (sex === 'male' ? 'F' : 'M')];
function priceRange(l) {
  if (!l.showPrices) return t('contact_price');
  const sexes = l.puppies.length ? [...new Set(l.puppies.map((p) => p.sex))] : ['female', 'male'];
  const v = sexes.map((s) => either(l, 'price', s)).filter(has).map(Number).sort((a, b) => a - b);
  if (!v.length) return '';
  return v[0] === v.at(-1) ? usd(v[0]) : `${usd(v[0])} – ${usd(v.at(-1))}`;
}
function pupPrice(p) {
  const l = C().litter;
  if (!l.showPrices) return t('contact_price');
  if (p.priceKind === 'own' && has(p.price)) return usd(p.price);
  const b = either(l, 'price', p.sex);
  return b ? usd(Number(b) + (p.registration === 'full' ? Number(either(l, 'full', p.sex) || 0) : 0)) : t('contact_price');
}

// ---------- The dog ----------
function dogPage(r) {
  const L = (f) => locked(r, f);
  const about = L('call')
    ? kos(facts([fact(r, 'call'), [label('sex'), sexWord(r.sex)], fact(r, 'reg', 1), fact(r, 'born'), fact(r, 'color'), fact(r, 'registry'), ...(r.regNo ? [fact(r, 'regNo')] : []), fact(r, 'titles'), ...(L('breed') ? [fact(r, 'breed', 1)] : [])])) + `<hr class="sep"><div class="fgrid">${L('breed') ? '' : input('breed', { list: 'breeds' })}${input('weight', { ph: '17 lb' })}</div>${L('breed') ? '' : live('breed')}`
    : `<div class="fgrid">${input('call')}${sexSeg()}${input('reg')}${input('breed', { list: 'breeds' })}${input('born', { half: 1, type: 'date' })}${input('weight', { half: 1, ph: '17 lb' })}${input('color', { half: 1 })}${input('registry', { half: 1, ph: 'AKC' })}${input('regNo', { half: 1 })}${input('titles', { ph: 'CH, CGC' })}</div>${live('breed')}`;

  const co = () => `<div class="fld"><span class="lab">${esc(label('coWith'))}</span>${C().partners.length ? pills('coWith', C().partners.map((p) => [p.id, p.name])) : `<p class="hint">${esc(t('kennels_none'))} <a href="${esc(C().base)}/lists/partners">${esc(t('kennels_link'))}</a></p>`}</div>`;
  const livesIn = () => (C().partners.length ? `<div class="fld"><label for="f-livesWith">${esc(label('livesWith'))}</label><select id="f-livesWith" data-f="livesWith"><option value="">${esc(t('kennel_choose'))}</option>${C().partners.map((p) => `<option value="${esc(p.id)}"${r.livesWith === p.id ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>` : '');
  // Whose dog is asked on the record's first screen; the answer decides which tiles there are.
  const top = L('whose')
    ? `${lockedAns(WHOSE[r.whose], optName(r, 'whose', r.whose))}${r.whose === 'other' ? '' : `<button type="button" class="btn text small" data-act="notmine">${esc(t('not_mine'))}</button>`}`
    : r.linked ? `<p class="ans"><span class="ico">${icon('link')}</span>${esc(t('other'))}</p><button type="button" class="btn text small" data-act="minenow">${esc(t('is_mine'))}</button>`
      : seg('whose', [['mine', t('mine')], ['co', t('co')], ['other', t('other')]], '', r.whose === 'coaway' ? 'co' : r.whose);
  const coBody = L('whose') ? kos(facts([[label('livesWith'), r.whose === 'coaway' ? partner(r.livesWith) || t('them') : t('me'), 1], fact(r, 'coWith', 1)]))
    : seg('whose', [['co', t('with_me')], ['coaway', t('with_them')]], t('co_where')) + needs((r.whose === 'coaway' ? livesIn() : '') + co());
  const ownBody = L('owner') ? kos(facts([fact(r, 'owner', 1), fact(r, 'ownerUrl', 1)])) : needs(input('owner', { ph: t('owner_ph') }) + link('ownerUrl'));
  const word = (k) => stageWord(r, k);
  const stage = (L('stage') ? kos(fixed(STAGES[r.stage], word(r.stage))) : cards('stage', STAGES, word))
    + (r.stage === 'for_sale' ? needs(`<div class="fld ${errOf('price') ? 'bad' : ''}"><label for="f-price">${esc(label('price'))}</label>${money('price')}${errLine('price')}<span class="hint">${esc(t(C().otherPrices ? 'price_empty' : 'price_off'))}</span></div>`) : '') + live('place');

  const outs = `<details class="more"${r.offImport || r.offChamp ? ' open' : ''}><summary>${esc(t('pedigree_part'))}</summary><div class="swlist">${sw('offImport')}${sw('offChamp')}</div></details>`;
  const cfield = (more) => input('country', { list: 'countries', ...more });
  // KennelOS said it isn't imported but not where it lives: Here or Lives abroad is hers.
  const fromLock = L('from') && (r.from === 'import' || L('country'));
  const choices = L('from') ? ['here', 'abroad'] : L('country') ? (abroad(r.country) ? ['import', 'abroad'] : ['here', 'import']) : ['here', 'import', 'abroad'];
  const kfrom = [...(fromLock && r.from === 'import' ? [fact(r, 'importFrom')] : []), ...(L('country') && r.country ? [fact(r, 'country')] : [])];
  const asks = [...(!fromLock && r.from === 'import' ? [input('importFrom', { list: 'countries' })] : []),
    ...(L('country') ? [] : r.from === 'import' ? [cfield()] : r.from === 'abroad' ? [cfield({ lab: t('country'), hint: '' })] : [])];
  const from = (fromLock || kfrom.length ? kos((fromLock ? fixed(r.from === 'here' ? 'home' : 'plane', t(`from_${r.from}`)) : '') + (kfrom.length ? facts(kfrom) : '')) : '')
    + (fromLock ? '' : seg('from', choices.map((v) => [v, t(`from_${v}`)]))) + (asks.length ? needs(asks.join('')) : '') + live('origin') + outs;

  const seen = r.health.filter((x) => healthSeen(r, x)).length;
  const tagNames = r.tags.map(tagWords).filter(Boolean);
  return { ask: t('whose_dog'), askErr: errLine('whose'), top,
    head: headCard(pic(r.photo, r.call, 'round'), r.call || t('dog_new'), r.sex, [breedOf(r) || (r.isNew ? '' : t('no_breed')), age(r.born)].filter(Boolean).join(' · '), r.whose ? placeOf(r) : t('dog_new_line'), onoff()),
    parts: !r.whose ? [] : [
      part('about', '', 'paw', t('about'), about, { lock: L('call'), sum: r.isNew && !r.call ? t('about_new') : [r.color, r.weight].filter(Boolean).join(' · ') || breedOf(r) }),
      part('photo', 'photo', 'camera', t('photo_story'), thumbs() + area('bio', t('bio_ph', { name: r.call || t('this_dog') })) + videos(), { vis: r.photo, sum: r.photo ? r.bio ? (r.videos.length ? tn('videos', r.videos.length) : t('story_written')) : t('story_none') : t('photo_none') }),
      ...(isCo(r) ? [part('co', 'tint', 'people', t('co_tile'), coBody, { lock: L('whose'), sum: shown(r, 'coWith') || partner(r.livesWith) || t('say_who') })] : []),
      ...(r.whose === 'other' ? [part('owner', 'green', 'people', t('owner_tile'), ownBody, { lock: L('owner'), sum: r.owner || t('say_who') })] : []),
      // Another kennel's dog is never in her groups, so a life stage would change nothing.
      ...(r.whose === 'other' ? [] : [part('stage', 'green', STAGES[r.stage], label('stage'), stage, { lock: L('stage'), sum: word(r.stage) + (r.stage === 'for_sale' && r.price ? `, ${usd(r.price)}` : '') })]),
      parentPart('band', r),
      part('health', '', 'shield', t('health'), healthTile(r), { sum: r.health.length ? t('health_sum', { n: seen, of: r.health.length }) : t('health_empty') }),
      part('from', 'tint', 'plane', t('from'), from, { lock: fromLock, sum: originTag(r) || t(`from_${r.from}`) }),
      part('tags', 'band', 'tag', t('tags'), C().tags.length ? pills('tags', C().tags.map((x) => [x.id, x.words])) : `<p class="muted small">${esc(t('tags_empty'))}</p>`, { sum: tagNames.length ? tagNames.join(', ') : t('none') }),
      last(r, t('this_dog')),
    ] };
}
const healthSeen = (r, x) => x.show && r.healthShow !== 'none' && (x.normal || r.healthShow === 'all');
function healthTile(r) {
  const none = r.healthShow === 'none', n = r.health.filter((x) => healthSeen(r, x)).length, of = r.health.length;
  const row = (x) => {
    const held = r.healthShow === 'normal_only' && !x.normal;
    return `<li class="${none || held || !x.show ? 'dim' : ''}"><span class="dot ${x.normal ? '' : 'no'}"></span><button type="button" class="main" data-act="health" data-id="${esc(x.id)}"><b>${esc(x.test)}</b><small>${esc(x.result)}</small></button>${none ? '' : held ? `<span class="st warn">${esc(t('health_held'))}</span>` : `<input class="sw" type="checkbox" role="switch" id="hs-${esc(x.id)}" data-hshow="${esc(x.id)}"${x.show ? ' checked' : ''} aria-label="${esc(t('health_show', { test: x.test }))}">`}</li>`;
  };
  const theirs = r.health.filter((x) => x.kos), hers = r.health.filter((x) => !x.kos);
  const order = !r.isNew && C().healthOrder && r.health.length > 1 ? `<a class="btn text small start" href="${esc(C().url)}/health">${esc(t('order'))}</a>` : '';
  return `<div class="${errOf('health') ? 'bad' : ''}">${errLine('health')}</div>${seg('healthShow', [['normal_only', t('health_normal')], ['all', t('health_all')], ['none', t('health_off')]], label('healthShow'))}
    ${of ? `${theirs.length ? `<div class="kfacts">${kosTag('health_from')}<ul class="rows">${theirs.map(row).join('')}</ul></div>` : ''}${hers.length ? `<ul class="rows">${hers.map(row).join('')}</ul>` : ''}
    ${says(esc(none ? t('health_none_show') : t(`health_count_${n === 1 ? 'one' : 'many'}`, { n, of })), false, 'eye')}` : `<p class="muted small">${esc(t('health_empty'))}</p>`}
    ${r.linked ? '' : `<button type="button" class="btn line" data-act="health">${icon('plus')}${esc(t('health_add'))}</button>`}${order}`;
}

// ---------- The litter ----------
function litterPage(r) {
  const L = (f) => locked(r, f), dam = parentOf(r, 'dam'), sire = parentOf(r, 'sire');
  const date = (f) => (L(f) ? `<div class="calrow">${calPage(r[f])}<div><span class="lab">${esc(label(f))}</span><p class="big ${r[f] ? '' : 'muted'}">${esc(dLong(r[f]) || t('not_set'))}</p></div></div>` : `<div class="calrow">${calPage(r[f])}${input(f, { type: 'date' })}</div>`);
  const kDates = { planned: [], current: ['born', 'ready', 'deposits'], past: ['born', 'ready'] }[r.stage];
  const dateSet = r.stage === 'planned' ? (L('expected') ? facts([fact(r, 'expected', 1)]) : input('expected', { ph: 'Mid-February 2027' })) : `<div class="dates">${kDates.map(date).join('')}</div>`;
  const hers = r.stage === 'planned' ? input('goingHome', { ph: 'Mid-April 2027' }) + input('planLabel', { ph: 'Planned pairing' }) : '';
  const stage = L('stage') ? kos(fixed(LSTAGE[r.stage], t(r.stage)) + dateSet) + (hers ? needs(hers) : '') : seg('stage', Object.keys(LSTAGE).map((k) => [k, t(k)])) + needs(dateSet + hers);
  const cell = (f) => (L(f) ? `<span class="v ${r[f] ? '' : 'muted'}">${usd(r[f]) || '–'}</span>` : money(f));
  const table = `<div class="ptab"><span></span><span class="h">${sexMark('female')}${esc(t('girls'))}</span><span class="h">${sexMark('male')}${esc(t('boys'))}</span>${[['price', 'price'], ['full', 'full_adds'], ['dep', 'deposit']].map(([k, w]) => `<span class="r">${esc(t(w))}</span>${cell(`${k}F`)}${cell(`${k}M`)}`).join('')}</div>`;
  const priceErrs = PRICES.map(errLine).join('');
  const prices = sw('showPrices') + (r.showPrices ? (L('priceF') ? kos(table) : `${table}${priceErrs}<p class="hint">${esc(t('same_price'))}</p>`) + input('priceNote') : '') + live('range');
  const linkOk = r.whose !== 'other' || has(r.waitlist);
  const fam = [linkOk ? sw('askFull') : `<div><span class="lab">${esc(label('askFull'))}</span><p class="hint">${esc(t('ask_needs'))}</p></div>`];
  if (r.stage !== 'planned') { fam.unshift(sw('showPlaced')); fam.push(sw('tagged')); }
  const pups = r.puppies;
  const pupTile = `<div class="pups">${pups.map((p) => `<a class="tile pup" href="${p.isNew ? '#puppies' : esc(`${C().url}/puppies/${p.id}`)}"${p.isNew ? ` data-act="newpup" data-name="${esc(p.name)}"` : ''}>${pic(p.photo, '', 'round')}<span class="pname">${esc(p.name)}${sexMark(p.sex)}</span><span class="st ${{ available: 'ok', placed: 'next', coming_soon: 'warn' }[p.status] ?? ''}">${esc(['staying', 'coming_soon'].includes(p.status) ? t(`st_${p.status}_short`) : t(`st_${p.status}`))}</span></a>`).join('')}${r.linked ? '' : `<button type="button" class="tile pup addpup" data-act="addpup">${icon('plus')}${esc(t('puppy_add'))}</button>`}</div>${errLine('puppies')}${!r.isNew && !r.linked && pups.filter((p) => !p.isNew).length > 1 ? `<a class="btn text small start" href="${esc(C().url)}/puppies">${esc(t('order'))}</a>` : ''}`;
  const pair = [dam?.name, sire?.name].filter(Boolean).join(' × '), b = litterBreed(r).breed;
  const on = r.stage === 'planned' ? [r.askFull && linkOk] : [r.showPlaced, r.askFull && linkOk, r.tagged];
  const photos = C().photos, planned = r.stage === 'planned';
  return { ask: t('whose_litter'), askErr: errLine('whose'), top: seg('whose', [['mine', t('mine')], ['other', t('other')]]),
    head: headCard(`<span class="duo">${pic(parentPic(dam), dam?.name, 'round')}${pic(parentPic(sire), sire?.name, 'round')}</span>`, r.name || t('litter_new'), '', [pair === r.name ? '' : pair, b].filter(Boolean).join(' · '), litterPlace(r), onoff()),
    parts: [
      part('stage', 'green', LSTAGE[r.stage], t('stage'), stage, { lock: L('stage'), vis: planned ? '' : calPage(r.born), sum: planned ? `${t('planned')}${r.expected ? `, ${r.expected}` : ''}` : `${t(r.stage)}${r.stage === 'current' && r.born ? ` ${dShort(r.born)}` : ''}` }),
      ...(!planned || pups.length ? [part('puppies', 'band', 'paw', t('puppies'), pupTile, { vis: pups.length ? `<span class="duo">${pups.slice(0, 4).map((p) => pic(p.photo, '', 'round')).join('')}</span>` : '', sum: pups.length ? t('puppies_sum', { n: pups.length, open: pups.filter((p) => p.status === 'available').length }) : t('puppies_none') })] : []),
      parentPart(planned ? 'band' : '', r),
      ...(r.stage === 'past' ? [] : [part('prices', 'tint', 'dollar', t('prices'), prices, { lock: L('priceF') && r.showPrices, sum: priceRange(r) || t('no_prices') })]),
      part('name', planned ? '' : 'tint', 'pages', t('name_tile'), `${input('name')}${area('line')}`, { sum: r.line || t('line_none') }),
      part('see', planned ? 'band' : '', 'eye', t('see_tile'), `<div class="swlist">${fam.join('')}</div>`, { sum: t('see_sum', { n: on.filter(Boolean).length, of: on.length }) }),
      part('photo', 'photo', 'camera', t('photos_tile'), `${photos.length ? `<div class="gallery">${photos.slice(0, 24).map((id) => pic(id)).join('')}</div>` : ''}${r.isNew ? `<p class="hint">${esc(t('photos_first'))}</p>` : `<a class="btn line" href="${esc(C().base)}/photos?tab=profile">${esc(t('photos_choose'))}</a>`}${videos()}`, { vis: photos[0] ?? '', sum: photos.length ? tn('photos', photos.length) : t('puppies_none') }),
      ...(r.whose === 'other' ? [part('breeder', planned ? '' : 'band', 'people', t('breeder_tile'), needs(input('breeder') + link('breederUrl') + link('waitlist')), { sum: r.breeder || t('say_who') })] : []),
      last(r, t('this_litter')),
    ] };
}

// ---------- The puppy ----------
const readsAs = (s) => C().reads[s] ?? t(`st_${s}`);
function pupPage(r) {
  const L = (f) => locked(r, f), l = C().litter, hidden = r.status === 'hidden';
  const reads = says(hidden ? esc(t('pup_hidden')) : tb(r.status === 'placed' && !l.showPlaced ? 'reads_hidden_placed' : 'reads', { what: readsAs(r.status) }), hidden);
  const REG = [['', t('reg_open')], ['limited', t('reg_limited')], ['full', t('reg_full')]], reg = REG.find((x) => x[0] === r.registration)[1];
  const regSays = says(tb(!r.registration && l.askFull ? 'reg_reads_ask' : 'reads', { what: t(r.registration === 'full' ? 'reg_full' : 'reg_limited') }));
  const base = l.showPrices && either(l, 'price', r.sex) ? usd(either(l, 'price', r.sex)) : '';
  const word = (k) => t(`st_${k}`);
  return { head: headCard(pic(r.photo, r.name, 'round'), r.name || t('pup_new'), r.sex, [l.breed, age(l.born)].filter(Boolean).join(' · '), C().off ? t('place_not_sent') : t(hidden ? 'pup_hidden' : 'pup_place'), ''),
    parts: [
      part('status', 'green', PSTAT[r.status], t('status'), (L('status') ? kos(fixed(PSTAT[r.status], word(r.status))) : cards('status', PSTAT, word)) + reads, { lock: L('status'), sum: word(r.status) }),
      part('photo', 'photo', 'camera', t('photo_story'), thumbs() + area('bio', t('pup_bio_ph', { name: r.name || t('this_pup') })) + link('moreUrl'), { vis: r.photo, sum: r.photo ? t(r.bio ? 'story_written' : 'story_none') : t('photo_none') }),
      part('about', '', 'paw', t('about'), L('name') ? kos(facts([fact(r, 'name'), [label('sex'), sexWord(r.sex)], fact(r, 'collar'), fact(r, 'color')])) : `<div class="fgrid">${input('name')}${sexSeg()}${input('collar', { half: 1, ph: 'Pink' })}${input('color', { half: 1 })}</div>`, { lock: L('name'), sum: [r.collar && collarLine(r.collar), r.color].filter(Boolean).join(' · ') || t('pup_about_new') }),
      part('price', 'tint', 'dollar', t('price_tile'), seg('priceKind', [['litter', base ? t('price_litter_is', { price: base }) : t('price_litter')], ['own', t('price_own')]]) + (r.priceKind === 'own' ? needs(`<div class="fld ${errOf('price') ? 'bad' : ''}"><label for="f-price">${esc(label('price'))}</label>${money('price')}${errLine('price')}</div>`) : '') + live('pupPrice'), { sum: pupPrice(r) }),
      part('registration', 'band', 'cert', t('registration'), (L('registration') ? kos(facts([[label('registration'), reg], fact(r, 'registry')])) : seg('registration', REG) + input('registry', { ph: 'AKC' })) + regSays, { lock: L('registration'), sum: reg }),
      part('litter', '', 'people', t('litter_tile'), '', { to: C().back.href, vis: calPage(l.ready), sum: ymd(l.ready) ? t('litter_home', { name: l.name, day: dShort(l.ready) }) : l.name }),
      last(r, t('this_pup')),
    ] };
}
// "Pink collar", and as it is when she typed "pink collar" herself.
const collarLine = (c) => (/collar/i.test(c) ? c : t('collar_is', { collar: c }));

// ---------- On your website ----------
function siteCard(r) {
  const plain = (rows) => `<ul class="plain">${rows.filter(Boolean).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
  const where = (text, off) => `<p class="where dup small ${off ? 'off' : ''}">${esc(text)}</p>`;
  if (r.kind === 'dog') {
    const o = originTag(r), res = r.health.filter((x) => healthSeen(r, x)), ps = ['dam', 'sire'].map((k) => parentOf(r, k)).filter((p) => p?.name);
    const more = [r.whose === 'other' && r.owner && t('owned_by', { name: r.owner }), isCo(r) && r.coWith.length && t('co_with', { name: shown(r, 'coWith') }), r.whose === 'coaway' && r.livesWith && t('lives_with', { name: partner(r.livesWith) }), r.born && t('born', { day: dLong(r.born) }), r.color, r.weight, r.titles, ps.map((p) => p.name).join(' × ')];
    return `<div class="pcard">${pic(r.photo)}<div class="body"><h3>${esc(r.call || t('dog_unnamed'))}</h3><p class="muted">${esc(breedOf(r)) || '&nbsp;'}</p>${o ? `<span class="otag">${esc(o)}</span>` : ''}${r.reg ? `<p><i>${esc(r.reg)}</i></p>` : ''}${plain(more)}${res.length ? `<ul class="plain">${res.map((x) => `<li><b>${esc(x.test)}</b> ${esc(x.result)}</li>`).join('')}</ul>` : ''}${r.tags.length ? `<div>${r.tags.map(tagWords).filter(Boolean).map((x) => `<span class="tag">${esc(x)}</span>`).join('')}</div>` : ''}${r.stage === 'for_sale' && r.whose !== 'other' ? `<p><b>${esc((C().otherPrices && usd(r.price)) || t('contact_price'))}</b></p>` : ''}</div></div>${where(placeOf(r), !r.show || C().off)}`;
  }
  if (r.kind === 'litter') {
    const d = parentOf(r, 'dam'), s = parentOf(r, 'sire'), dep = [r.depF, r.depM].filter(has), planned = r.stage === 'planned';
    const rows = [r.whose === 'other' && r.breeder && t('bred_by', { name: r.breeder }), planned ? r.expected && t('expected_is', { when: r.expected }) : r.born && t('born', { day: dLong(r.born) }), planned ? r.goingHome && t('going_home_is', { when: r.goingHome }) : r.stage === 'current' && r.ready && t('going_home_is', { when: dLong(r.ready) })];
    return `<div class="pcard">${pic(C().photos[0] || parentPic(d))}<div class="body">${planned && r.planLabel ? `<span class="eyebrow">${esc(r.planLabel)}</span>` : ''}<h3>${esc(r.name || t('dog_unnamed'))}</h3>${plain([d?.name || s?.name ? `${d?.name || '?'} × ${s?.name || '?'}` : '', ...rows])}${r.stage === 'past' ? '' : `<p><b>${esc(priceRange(r) || t('no_prices'))}</b>${r.showPrices && dep.length ? `<br><span class="small muted">${esc(t('deposit_is', { price: usd(dep[0]) }))}</span>` : ''}</p>${r.showPrices && r.priceNote ? `<p class="small muted">${esc(r.priceNote)}</p>` : ''}`}</div></div>${where(litterPlace(r), !r.show || C().off)}`;
  }
  const l = C().litter, hidden = r.status === 'hidden' || C().off;
  return `<div class="pcard">${pic(r.photo)}<div class="body">${r.status === 'hidden' ? '' : `<span class="otag ${r.status === 'available' ? '' : 'warn'}">${esc(readsAs(r.status))}</span>`}<h3>${esc(r.name || t('dog_unnamed'))}</h3><p class="muted">${esc(sexWord(r.sex))}</p>${plain([r.collar && collarLine(r.collar), r.color, t('reg_is', { reg: t(r.registration === 'full' ? 'reg_full' : 'reg_limited') })])}${r.status === 'available' ? `<p><b>${esc(pupPrice(r))}</b></p>` : ''}</div></div><p class="where small ${hidden ? 'off' : ''}">${esc(C().off ? t('place_not_sent') : t(hidden ? 'pup_hidden' : 'pup_place'))}</p>${l.breed && C().portal ? `<p class="where small">${esc(t('portal_breed', { breed: l.breed }))}</p>` : ''}`;
}
const side = () => `<section class="side site" aria-label="${esc(t('site_cap'))}"><p class="cap">${esc(t('site_cap'))}</p><div data-live="site">${siteCard(R())}</div></section>`;
LIVE.site = siteCard;

// ---------- A record's first screen, and one part of it ----------
// Which part holds which fields, to mark what's changed and open the one that needs her.
const PRICES = ['priceF', 'priceM', 'fullF', 'fullM', 'depF', 'depM'];
const IN = {
  dog: { about: ['call', 'sex', 'reg', 'born', 'color', 'weight', 'registry', 'regNo', 'titles', 'breed'], photo: ['photo', 'bio', 'videos'], co: ['coWith', 'livesWith'], owner: ['owner', 'ownerUrl'], stage: ['stage', 'price'], parents: ['sire', 'sireName', 'dam', 'damName', 'pedShow'], health: ['health', 'healthShow'], from: ['from', 'importFrom', 'country', 'offImport', 'offChamp'], tags: ['tags'], address: ['slug'] },
  litter: { stage: ['stage', 'born', 'ready', 'deposits', 'planLabel', 'expected', 'goingHome'], puppies: ['puppies'], parents: ['sire', 'sireName', 'dam', 'damName', 'breed'], prices: ['showPrices', ...PRICES, 'priceNote'], name: ['name', 'line'], see: ['showPlaced', 'askFull', 'tagged'], photo: ['videos'], breeder: ['breeder', 'breederUrl', 'waitlist'], address: ['slug'] },
  pup: { status: ['status'], photo: ['photo', 'bio', 'moreUrl'], about: ['name', 'sex', 'collar', 'color'], price: ['priceKind', 'price'], registration: ['registration', 'registry'], address: ['slug'] },
};
const partOf = (r, f) => Object.entries(IN[r.kind]).find(([, l]) => l.includes(f))?.[0] ?? '';
const touched = (r, k) => (IN[r.kind][k] ?? []).some((f) => !same(r[f], $().saved[f]));
function hubTile(r, p) {
  const bad = $().errs.find((e) => partOf(r, e.f) === p.k);
  const mark = bad ? `<span class="mk bad">${esc(t('needs_you'))}</span>` : touched(r, p.k) ? `<span class="mk">${esc(t('changed'))}</span>` : p.lock ? `<span class="mk lk" role="img" aria-label="${esc(t('from_kennelos'))}">${icon('lock')}</span>` : '';
  const at = `href="${esc(p.to || `#${p.k}`)}" id="t-${p.k}"`, title = esc(p.title), sum = `<span class="sum">${esc(p.sum)}</span>`;
  if (p.k === 'address') return `<a class="tile hub slim full" ${at}>${icon(p.ic)}<b>${title}</b>${mark}${icon('chev')}</a>`;
  if (p.tone === 'photo' && p.vis) return `<a class="tile photo hub" ${at}>${pic(p.vis)}<div class="cap"><h2>${title}</h2>${sum}</div>${mark}</a>`;
  return `<a class="tile hub ${p.tone === 'photo' ? 'tint' : p.tone}" ${at}><span class="vis">${p.vis || `<span class="ico">${icon(p.ic)}</span>`}</span><h2>${title}</h2>${sum}${mark}</a>`;
}
const PAGES = { dog: dogPage, litter: litterPage, pup: pupPage };
function recordPage(r) {
  const { head, parts, ask, askErr, top } = PAGES[r.kind](r), p = parts.find((x) => x.k === $().sec && !x.to);
  if (!p) {
    $().sec = '';
    return `<div class="ed"><div class="col">${head}${ask ? `<section class="tile ask" aria-label="${esc(ask)}"><h2>${esc(ask)}</h2><div class="a">${top}</div>${r.whose && askErr ? askErr : ''}</section>` : ''}<div class="bento hubs">${parts.map((x) => hubTile(r, x)).join('')}</div></div>${side()}</div>`;
  }
  return `<div class="ed"><div class="col"><section class="tile view ${p.tone === 'photo' || p.tone === 'green' ? '' : p.tone}"><div class="thead"><span class="ico">${icon(p.ic)}</span><h1 id="vh" tabindex="-1">${esc(p.title)}</h1></div>${p.body}</section></div>${side()}</div>`;
}

// ---------- Saving ----------
const SKIP = ['notMine', 'isNew', 'linked', 'kosWas', 'kind', 'id'];
function changed() {
  const a = $().saved, b = $().draft;
  return [...new Set([...($().vnew?.trim() ? [t('videos')] : []), ...Object.keys(b).filter((k) => !SKIP.includes(k) && !same(a[k], b[k])).map((k) => (k === 'videos' ? t('videos') : k === 'puppies' ? t('puppies') : k === 'health' ? t('health') : label(k)))])];
}
function barHtml() {
  const c = changed(), r = R(), dirty = c.length > 0;
  const x = $().busy ? t('saving') : dirty ? tn('unsaved', c.length) : r.isNew ? t(`${r.kind}_new_bar`) : t('all_saved');
  return `<span class="ico">${icon(dirty ? 'draft' : 'check')}</span><p aria-live="polite"><b>${esc(x)}</b>${esc(c.slice(0, 3).join(', '))}${c.length > 3 ? ` ${esc(t('and_more', { n: c.length - 3 }))}` : ''}</p>
    <button type="button" class="btn line small seeit" data-act="see">${esc(t('see'))}</button>${dirty ? `<button type="button" class="btn text small" id="undo" data-act="undo">${esc(t('undo'))}</button>` : ''}<button type="button" class="btn solid" id="save" data-act="save"${dirty && !$().busy ? '' : ' disabled'}>${esc(t('save'))}</button>`;
}
// What a record can't be saved without.
function missing(r) {
  const out = [], req = (f, k) => { if (!has(typeof r[f] === 'string' ? r[f].trim() : r[f])) out.push({ f, t: t(k) }); };
  if (r.kind === 'dog') { req('whose', 'need_whose'); req('call', 'need_name_dog'); req('sex', 'need_sex'); }
  if (r.kind === 'litter') req('name', 'need_name_litter');
  if (r.kind === 'pup') { req('name', 'need_name_pup'); req('sex', 'need_sex'); }
  return out;
}

const NAMES = { dog: 'dog_new', litter: 'litter_new', pup: 'pup_new' };
function pageHtml() {
  const r = R(), name = nameOr(r, t(NAMES[r.kind]));
  return `<div class="backline">${$().sec ? `<a class="back" href="#">${icon('chev')}${esc(name)}</a>` : `<a class="back" href="${esc(C().back.href)}">${icon('chev')}${esc(C().back.label)}</a>`}</div>${$().note ? `<p class="${$().noteBad ? 'topnote bad' : 'topnote'}" role="${$().noteBad ? 'alert' : 'status'}">${esc($().note)}</p>` : ''}
    ${recordPage(r)}
    <div class="actionbar" role="region" aria-label="${esc(t('save'))}"><div class="in" id="bar">${barHtml()}</div></div>
    <datalist id="countries">${COUNTRIES.map((c) => `<option value="${esc(c)}">`).join('')}</datalist><datalist id="breeds">${C().breeds.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>`;
}
const start = (data, sec = '') => { ALL.S = { ...data, saved: data.saved ?? data.rec, draft: clone(data.rec), sec, errs: [], busy: false }; };

// The page as the server first sends it (its tiles).
export function editorHtml(data) {
  start(data);
  const html = pageHtml();
  ALL.S = null;
  return html;
}

// ---------- The pedigree, four generations ----------
// Each dog's sent ancestors (anc, by path: "sire.dam") on the side KennelOS sent, else
// its own parents, as src/manage/screens/dogform.js pedigreeOf reads them.
export function pedigree(r, ctx) {
  if (ctx) ALL.S = { ctx }; // on its own, away from a page
  const out = new Map();
  const walk = (x, prefix, left, seen) => {
    for (const k of ['sire', 'dam']) {
      const sent = Object.entries(x.anc ?? {}).filter(([p]) => p === k || p.startsWith(`${k}.`));
      if (sent.length) {
        for (const [p, a] of sent) {
          const path = [...prefix, ...p.split('.')];
          if (path.length - prefix.length <= left) out.set(path.join('.'), { name: (a.dog && dogOf(a.dog)?.call) || a.name, id: a.dog || '', make: !a.dog && a.id && x.id ? { dog: x.id, path: p } : null });
        }
        continue;
      }
      const p = parentOf(x, k), at = [...prefix, k];
      if (p?.dog && !seen.includes(p.id)) { out.set(at.join('.'), { name: p.name, id: p.id }); if (left > 1) walk(p.dog, at, left - 1, [...seen, p.id]); }
      else if (p?.typed && p.name) out.set(at.join('.'), { name: p.name, id: '', make: prefix.length ? { dog: x.id, role: k } : null });
    }
  };
  walk(r, [], 4, [r.id]);
  return out;
}

// ---------- In the browser ----------
function boot() {
  const root = document.getElementById('ed'), dataEl = document.getElementById('ed-data');
  if (!root || !dataEl) return;
  const secOf = () => decodeURIComponent(location.hash.slice(1));
  start(JSON.parse(dataEl.textContent), secOf());
  const app = root.querySelector('#ed-app'), dlg = root.querySelector('dialog'), dlgIn = dlg.querySelector('.in');
  let going = false; // leaving on purpose: the browser doesn't ask again

  function render(keep) {
    const y = scrollY, was = document.activeElement, had = was?.id, caret = was?.selectionStart, end = was?.selectionEnd;
    app.innerHTML = pageHtml();
    if (!keep) { scrollTo(0, 0); return; }
    scrollTo(0, y);
    const el = had && document.getElementById(had);
    if (!el || el === was) return;
    el.focus({ preventScroll: true });
    // She may be typing in it: the caret stays where it was (a link's box can't say
    // where that is, so it goes to the end).
    if (typeof caret === 'number') el.setSelectionRange(caret, end);
    else if (el.type === 'url') { el.type = 'text'; el.setSelectionRange(el.value.length, el.value.length); el.type = 'url'; }
  }
  function soft() {
    const r = R();
    for (const el of root.querySelectorAll('[data-live]')) { const f = LIVE[el.dataset.live]; if (f) el.innerHTML = f(r); }
    root.querySelector('#bar').innerHTML = barHtml();
  }
  let toastT;
  function toast(m, long) {
    root.querySelector('.toast')?.remove();
    const el = document.createElement('div');
    el.className = 'toast'; el.setAttribute('role', 'status'); el.textContent = m;
    root.appendChild(el); clearTimeout(toastT); toastT = setTimeout(() => el.remove(), long ? 9000 : 2800);
  }
  let pending = null;
  function open(html, wide) { dlg.className = wide ? 'wide' : ''; dlgIn.innerHTML = html; if (!dlg.open) dlg.showModal(); }
  function ask({ title, body, yes, no, danger, go, stay, mid }) {
    pending = { go, stay, mid };
    open(`<h2>${esc(title)}</h2>${body}<div class="row"><button type="button" class="btn solid" data-d="stay" autofocus>${esc(no)}</button><button type="button" class="btn ${danger ? 'danger' : 'line'}" data-d="go">${esc(yes)}</button>${mid ? `<button type="button" class="btn text" data-d="mid">${esc(mid.t)}</button>` : ''}</div>`);
  }
  function settle(k) { const p = pending; pending = null; if (dlg.open) dlg.close(); if (k === 'mid') p?.mid?.go(); else p?.[k]?.(); }
  dlg.addEventListener('cancel', () => { const p = pending; pending = null; p?.stay?.(); });
  const goes = (list) => `<ul class="goes">${list.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>`;
  const close = () => `<button type="button" class="btn line" data-act="close">${esc(t('close'))}</button>`;

  function setChoice(f, v, extra) {
    const r = R();
    if (r[f] === v && !extra) return;
    const go = (gone) => {
      for (const g of gone) r[g.f] = g.f === 'stage' ? 'breeding' : Array.isArray(r[g.f]) ? [] : '';
      r[f] = v;
      if (extra) Object.assign(r, extra);
      $().errs = $().errs.filter((e) => e.f !== f);
      render(true);
    };
    const gone = losing(r, f, v);
    if (!gone.length) { go([]); return; }
    ask({ title: t('change_to', { to: optName(r, f, v) }), body: `<p>${esc(t('clears'))}</p><ul class="goes">${gone.map((g) => `<li><b>${esc(g.name)}</b>${esc(g.was)}</li>`).join('')}</ul>`, yes: t('change_yes'), no: t('change_no', { from: optName(r, f, r[f]) }), danger: true, go: () => go(gone), stay: () => render(true) });
  }

  // Opens the part that needs her, with the reasons said there and in a note.
  function showErrs(errs) {
    const r = R();
    $().errs = errs;
    if (!errs.some((x) => partOf(r, x.f) === $().sec)) { $().sec = partOf(r, errs[0].f); history.pushState(null, '', $().sec ? `#${$().sec}` : location.pathname); }
    render(true);
    const el = root.querySelector('.bad');
    el?.scrollIntoView({ block: 'center' });
    (el?.matches('input,button') ? el : el?.querySelector('input,button,select,textarea'))?.focus({ preventScroll: true });
    toast(errs.map((x) => x.t).join(' '), true);
  }
  const parses = (u) => { try { return Boolean(new URL(u)); } catch { return false; } };
  // The link in the box, added to its videos; false when it isn't one.
  function addVideo() {
    const u = ($().vnew ?? '').trim();
    if (!/^https?:\/\/\S+\.\S+/.test(u) || !parses(u)) return false;
    const host = new URL(u).hostname.replace(/^(www|m)\./, '');
    R().videos.push({ id: `new${Date.now()}`, link: u, from: PLACES[host] ?? host, title: t('video_new') });
    $().vnew = '';
    return true;
  }
  async function save() {
    if ($().busy) return false;
    const errs = missing(R());
    // A link typed and not yet added is saved too.
    if (R().videos && $().vnew?.trim() && !addVideo()) errs.push({ f: 'videos', t: t('video_bad') });
    if (errs.length) { showErrs(errs); return false; }
    const s = $(), sent = clone(s.draft);
    s.busy = true; s.errs = []; s.note = ''; soft();
    let out = null;
    try {
      const body = new FormData();
      body.append('_ed', JSON.stringify({ rec: sent, was: s.saved }));
      const res = await fetch(s.ctx.post, { method: 'POST', body, credentials: 'same-origin' });
      if (/json/.test(res.headers.get('content-type') ?? '')) out = await res.json();
      else out = { fail: res.redirected || res.status < 500 ? 'You\'re signed out. Nothing was saved; your changes are still here. Sign in again in another tab, then press Save.' : 'KennelPort had a problem. Nothing was saved; your changes are still here. Try again.' };
    } catch {
      out = { fail: navigator.onLine ? "Couldn't reach KennelPort. Nothing was saved; your changes are still here. Try again." : "You're offline. Nothing was saved; your changes are still here. Try again when you're back online." };
    }
    s.busy = false;
    if (out.fail) { soft(); toast(out.fail, true); return false; }
    if (out.error) {
      if (out.field && partOf(R(), out.field)) showErrs([{ f: out.field, t: out.error }]);
      else { render(true); toast(out.error, true); }
      return false;
    }
    // What she typed while it was saving stays, still unsaved.
    const now = s.draft, sec = s.sec;
    start(out.data, sec);
    if (s.vnew) $().vnew = s.vnew;
    for (const k of Object.keys(now)) if (!SKIP.includes(k) && !same(now[k], sent[k])) $().draft[k] = now[k];
    if (!location.pathname.endsWith(out.data.rec.id)) history.replaceState(null, '', out.data.ctx.url + location.hash);
    render(true);
    toast(t('saved'));
    return true;
  }
  const away = (go) => { going = true; go(); };
  function leave(go) {
    if (!changed().length) { away(go); return; }
    ask({ title: t('leave'), body: `<p>${esc(t('leave_list'))}</p>${goes(changed())}`, yes: t('leave_save'), no: t('leave_stay'), go: async () => { if (await save()) away(go); }, stay: () => {}, mid: { t: t('leave_anyway'), go: () => away(go) } });
  }
  // Posts a plain form, as the screens' own buttons do, and follows where it goes.
  function submit(action, fields = {}) {
    const f = document.createElement('form');
    f.method = 'post'; f.action = action; f.hidden = true;
    for (const [k, v] of Object.entries(fields)) { const i = document.createElement('input'); i.type = 'hidden'; i.name = k; i.value = v; f.append(i); }
    document.body.append(f); f.submit();
  }

  const field = (name, lab, attrs = '') => `<label>${esc(lab)}<input name="${name}" autocomplete="off" ${attrs}></label>`;
  const formEnd = (go, more = '') => `<div class="row"><button class="btn solid">${esc(go)}</button><button type="button" class="btn line" data-act="close">${esc(t('cancel'))}</button>${more}</div></form>`;
  function healthDialog(id) {
    const x = R().health.find((y) => y.id === id) ?? { test: '', result: '', normal: true, show: true, date: '', url: '', type: '' };
    const types = ['genetic_test', 'ofa_pennhip', 'breed_specific_test'], typed = types.includes(x.type) ? t(`type_${x.type}`) : '';
    if (x.kos) { open(`<h2>${esc(x.test)}</h2>${kos(facts([[label('h_type'), typed, 1], [label('h_result'), x.result, 1], [label('h_date'), dLong(x.date)], [label('h_normal'), t(x.normal ? 'yes' : 'no')], [label('h_url'), x.url, 1]]))}<div class="row">${close()}</div>`); return; }
    open(`<form id="hform" class="stack" data-id="${esc(id || '')}"><h2>${esc(t(id ? 'health_edit' : 'health_new'))}</h2>${field('test', label('h_test'), `required maxlength="60" value="${esc(x.test)}" placeholder="Patellas (OFA)"`)}<label>${esc(label('h_type'))}<select name="type"><option value="">${esc(t('not_set'))}</option>${types.map((v) => `<option value="${v}"${x.type === v ? ' selected' : ''}>${esc(t(`type_${v}`))}</option>`).join('')}</select></label>${field('result', label('h_result'), `required maxlength="60" value="${esc(x.result)}" placeholder="Normal"`)}<label class="swrow"><span>${esc(label('h_normal'))}</span><input class="sw" type="checkbox" role="switch" name="normal"${x.normal ? ' checked' : ''}></label>${field('date', label('h_date'), `type="date" value="${esc(x.date)}"`)}${field('url', label('h_url'), `type="url" value="${esc(x.url)}" placeholder="https://"`)}${formEnd(t(id ? 'done' : 'add'), id ? `<button type="button" class="btn text warnbtn" data-act="hdel" data-id="${esc(id)}">${esc(t('remove_yes'))}</button>` : '')}`);
  }
  function pedigreeDialog() {
    const r = R(), all = pedigree(r);
    const cell = (path) => {
      const gen = path.length, k = path.at(-1), x = all.get(path.join('.')), cls = `g${gen} ${k === 'sire' ? 'boy' : 'girl'}`, word = esc(label(k));
      if (!x?.name) return `<span class="c none ${cls}">${gen < 4 ? word : '–'}</span>`;
      const inner = `${esc(x.name)}${gen < 4 ? `<small>${word}</small>` : ''}`;
      return x.id ? `<button type="button" class="c ${cls}" data-act="open" data-to="${esc(x.id)}">${inner}</button>` : `<span class="c ${cls}">${inner}</span>`;
    };
    const walk = (g) => { let ps = [[]]; for (let i = 0; i < g; i++) ps = ps.flatMap((p) => [[...p, 'sire'], [...p, 'dam']]); return ps.map(cell).join(''); };
    const named = [...all.values()].filter((x) => x.make);
    open(`<h2>${esc(t('pedigree_of', { name: r.call || t('this_dog') }))}</h2><div class="ped">${[1, 2, 3, 4].map(walk).join('')}</div>${named.length ? `<p class="small">${esc(t('pedigree_names'))}</p><ul class="rows">${named.map((x) => `<li><span class="main still"><b>${esc(x.name)}</b></span><button type="button" class="btn text small" data-act="makeanc" data-dog="${esc(x.make.dog)}" data-path="${esc(x.make.path ?? '')}" data-role="${esc(x.make.role ?? '')}">${esc(t('make'))}</button></li>`).join('')}</ul>` : ''}<div class="row">${close()}</div>`, true);
  }

  // ---------- Events ----------
  const drop = (f, el) => {
    if (!errOf(f)) return;
    $().errs = $().errs.filter((x) => x.f !== f);
    const w = el.closest('.bad'); w?.classList.remove('bad'); w?.querySelector('.err')?.remove(); el.removeAttribute('aria-invalid');
  };
  root.addEventListener('input', (e) => {
    const el = e.target, f = el.dataset.f;
    if (el.id === 'v-new') { $().vnew = el.value; soft(); }
    if (!f || el.type === 'checkbox' || el.tagName === 'SELECT') return;
    if (el.dataset.num !== undefined) { const v = el.value.replace(/[^\d]/g, ''); if (v !== el.value) el.value = v; }
    R()[f] = el.value; drop(f, el); soft();
    // A date's calendar page follows it; the page isn't drawn again under a date half typed.
    if (el.type === 'date') { const c = el.closest('.calrow')?.querySelector('.calpage'); if (c) c.outerHTML = calPage(el.value); }
  });
  root.addEventListener('change', (e) => {
    const el = e.target, r = R();
    if (el.closest('dialog')) return;
    if (el.name === 'ed_photo') { if (el.value) { r.photo = el.value; if (!C().photos.includes(el.value)) C().photos.unshift(el.value); } render(true); return; }
    if (el.dataset.choice) { setChoice(el.dataset.choice, el.value); return; }
    if (el.dataset.hshow) { r.health.find((x) => x.id === el.dataset.hshow).show = el.checked; render(true); return; }
    if (el.dataset.multi) { const f = el.dataset.multi; r[f] = el.checked ? [...r[f], el.value] : r[f].filter((x) => x !== el.value); render(true); return; }
    const f = el.dataset.f;
    if (!f) return;
    if (el.type === 'checkbox') { r[f] = el.checked; render(true); return; }
    if (el.tagName === 'SELECT' || ['call', 'name', 'sireName', 'damName', 'waitlist'].includes(f)) {
      r[f] = el.value;
      // Let the tap that ended the typing land before the page is drawn again.
      setTimeout(() => render(true), 160);
    }
  });
  root.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fm = e.target, d = Object.fromEntries(new FormData(fm)), r = R();
    if (fm.id === 'hform') {
      const x = { test: d.test, result: d.result, normal: Boolean(d.normal), date: d.date, url: d.url, type: d.type }, old = r.health.find((y) => y.id === fm.dataset.id);
      if (old) Object.assign(old, x); else r.health.push({ id: `new${Date.now()}`, show: true, ...x });
      dlg.close(); render(true);
    }
    if (fm.id === 'pform') { r.puppies.push({ id: `new${Date.now()}`, isNew: true, name: d.name, sex: d.sex, status: 'coming_soon', photo: '' }); dlg.close(); render(true); }
    if (fm.id === 'mform') {
      const k = fm.dataset.k, b = fm.querySelector('button');
      b.disabled = true;
      let out = null;
      try {
        const res = await fetch(`${C().base}/dogs/make`, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: d.name, owner: d.owner, breed: d.breed, sex: k === 'sire' ? 'male' : 'female' }) });
        out = await res.json();
      } catch { out = null; }
      b.disabled = false;
      if (!out?.dog) { toast(out?.error || "Couldn't reach KennelPort. Try again.", true); return; }
      C().dogs.push(out.dog); r[k] = out.dog.id; r[`${k}Name`] = '';
      dlg.close(); render(true); toast(t('made', { name: out.dog.call }), true);
    }
  });
  const ACT = {
    close: () => { pending = null; dlg.close(); },
    open: (el) => { dlg.close(); leave(() => { location.href = `${C().base}/dogs/${el.dataset.to}`; }); },
    save: () => save(),
    undo: () => ask({ title: t('undo_q'), body: goes(changed()), yes: t('undo_yes'), no: t('undo_no'), danger: true, go: () => { $().draft = clone($().saved); $().vnew = ''; $().errs = []; render(true); } }),
    see: () => open(`<p class="eyebrow">${esc(t('site_cap'))}</p><div class="site">${siteCard(R())}</div><div class="row">${close()}</div>`),
    // Tapping the chosen photo again leaves it with none.
    photo: (el) => { const r = R(), id = el.dataset.id; if (!C().photos.includes(id)) C().photos.unshift(id); r.photo = r.photo === id ? '' : id; render(true); },
    vadd: () => {
      if (!addVideo()) { toast(t('video_bad')); document.getElementById('v-new').focus(); return; }
      $().errs = $().errs.filter((x) => x.f !== 'videos');
      render(true);
    },
    vdel: (el) => { R().videos.splice(+el.dataset.i, 1); $().errs = $().errs.filter((x) => x.f !== 'videos'); render(true); },
    vup: (el) => { const v = R().videos, i = +el.dataset.i; v.splice(i - 1, 0, v.splice(i, 1)[0]); render(true); },
    health: (el) => healthDialog(el.dataset.id),
    hdel: (el) => { const r = R(); r.health = r.health.filter((x) => x.id !== el.dataset.id); dlg.close(); render(true); },
    pedigree: () => pedigreeDialog(),
    makeanc: (el) => { const { dog, path, role } = el.dataset; dlg.close(); leave(() => submit(`${C().base}/dogs/${dog}/${path ? 'make-ancestor' : `make-${role}`}`, path ? { path } : {})); },
    notmine: () => { const r = R(); setChoice('whose', 'other', { notMine: true, kosWas: { whose: r.whose, coWith: r.coWith, livesWith: r.livesWith, stage: r.stage } }); },
    minenow: () => { const w = R().kosWas ?? { whose: 'mine' }; setChoice('whose', w.whose, { ...w, notMine: false }); },
    addpup: () => open(`<form id="pform" class="stack"><h2>${esc(t('puppy_add'))}</h2>${field('name', label('name'), 'required maxlength="40"')}<div class="pillpick"><label><input type="radio" name="sex" value="female" checked>♀ ${esc(t('girl'))}</label><label><input type="radio" name="sex" value="male">♂ ${esc(t('boy'))}</label></div>${formEnd(t('add'))}`),
    newpup: (el) => toast(t('puppy_saves', { name: el.dataset.name })),
    make: (el) => { const k = el.dataset.k; open(`<form id="mform" class="stack" data-k="${k}"><h2>${esc(t('make'))}</h2>${field('name', t('name_tile'), `required maxlength="40" value="${esc(R()[`${k}Name`])}"`)}${field('owner', $().words.l_owner_dog, `maxlength="80" placeholder="${esc(t('owner_ph'))}"`)}${field('breed', $().words.l_breed, 'maxlength="60" list="breeds"')}${formEnd(t('make_yes'))}`); },
    remove: (el) => ask({ title: t('remove_q', { name: el.dataset.what }), body: `<p>${esc(t('remove_body'))}</p>`, yes: t('remove_yes'), no: t('remove_no'), danger: true, go: () => away(() => submit(`${C().url}/remove`)) }),
    parentbreed: () => { R().breed = ''; render(true); },
  };
  root.addEventListener('click', (e) => {
    const el = e.target.closest('button, a');
    if (!el) return;
    if (el.dataset.d) { settle(el.dataset.d); return; }
    if (el.dataset.choose) {
      const v = el.dataset.v, f = el.dataset.choose;
      if (f === 'whose' && v === 'co' && !$().sec && R().whose === 'coaway') return;
      setChoice(f, v); return;
    }
    const a = ACT[el.dataset.act];
    if (!a) return;
    if (el.tagName === 'A') e.preventDefault();
    a(el);
  });
  // Any link off this record, her tabs included, asks first while something isn't saved.
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (!a || e.defaultPrevented || a.target || e.metaKey || e.ctrlKey || e.shiftKey || a.getAttribute('href').startsWith('#') || !changed().length) return;
    e.preventDefault();
    leave(() => { location.href = a.href; });
  });
  addEventListener('beforeunload', (e) => { if (!going && changed().length) { e.preventDefault(); e.returnValue = ''; } });
  addEventListener('pageshow', () => { going = false; });
  function route() {
    const from = $().sec;
    $().sec = secOf(); $().note = '';
    render();
    // Into a part: its heading. Back out: the tile it was opened from.
    if ($().sec) document.getElementById('vh')?.focus({ preventScroll: true }); else if (from) document.getElementById(`t-${from}`)?.focus({ preventScroll: true });
  }
  addEventListener('hashchange', route);
  addEventListener('popstate', () => { if (secOf() !== $().sec) route(); });
  render(true);
}
if (typeof document !== 'undefined') boot();
