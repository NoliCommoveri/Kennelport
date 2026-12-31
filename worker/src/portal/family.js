// The family's pages (docs/plans/family-portal.md section 7): everything under
// /family on her site, signed in only, for a site with the portal on (/ops).
// Home changes with the puppy's stage (before go-home, the vet window, after);
// Timeline holds the first-weeks tasks, each with its day and program link; Vet
// visit holds "I've booked it" and the proof upload; Records holds the puppy's
// details, shots and deworming, the contract and her photos. Home carries the
// go-home checklist (from two weeks before go-home by default), the food band and what's next.
//
// Nothing here is cached, and nothing a family sees comes from another family:
// every photo and file is checked against the signed-in family's own placement.
//
// Split out into family/ (docs/review/senior-review-2026-11.md, item 7): icons.js,
// stay.js, files.js, and parts.js, the pieces they share; mk.js draws Home, Timeline,
// Vet visit and Records in the mockup looks (Forest, Cream), from what these pages work out.
import { schemaReady } from '../gate.js';
import { escapeHtml as esc, htmlPage } from '../lib/html.js';
import {
  startFamilySignIn, verifyFamilySignIn, acceptInvite, currentFamily, signOutFamily, familyCookie, startSession, AuthError,
} from './auth.js';
import {
  getSettings, placementFor, healthRecords, vetOf, recordVetBooking, saveFile, getFile, familyEmails, PortalError, recordKind, registrationWords, MAX_FILE_BYTES,
  DEFAULT_DISCLOSURE, dialable,
} from './store.js';
import { stage, vetDeadline, vetTabShown, formatAt, formatDay, timeLeft, localParts, addDays, vetRuleText, vetRuleClause, vetRuleShort } from './vet.js';
import { stepsFor, openTasks, programsFor, setDone, setProgramStatus } from './steps.js';
import { PORTAL_VERSION } from './version.js';
import { LOOKS, lookOf } from './looks.js';
import { CODE_TTL_MS } from '../auth.js';
import { withCookie } from '../signin.js';
import { redeemHandoff, statusPageLink } from './feed.js';
import { stayFor, mediaFor, mediaResponse } from './stays.js';
import { messagesOpen, thread, unreadFrom, markRead, familyWrites, isLoss, eraseFamily, MAX_MESSAGE } from './account.js';
import { TYPE_ICON, SPRITE, ic } from './family/icons.js';
import { skillsList, updateCard, stayContext } from './family/stay.js';
import { active } from './family/parts.js';
import { papersFor, documentsOf, addDocument, removeDocument, MAX_UPLOAD_BYTES, TOO_BIG } from './documents.js';
import { documentsBody, latest, sees } from './family/documents.js';
import { isShotTask, shotsNamed, addShots, changeShot, removeShot } from './shots.js';
import { shotsPart, taskShots, theirsLine } from './family/shots.js';
import { viewerPage, FAMILY_WORDS } from './viewer.js';
import {
  FAMILY, BREEDER, MAX_ADD_BYTES, albumsOf, getAlbum, albumPhotos, getAlbumPhoto, albumPhotoResponse, createAlbum, renameAlbum, setBreederSees, deleteAlbum, addAlbumPhoto, changePhoto,
} from './albums.js';
import { albumCards, albumBody, photoBody } from './family/albums.js';
import { shownResources, grouped, resourceFile } from './resources.js';
import { pottySchedule, limitsLine, weeksOld, guideText, guideHtml, getPotty, savePotty, removePotty, POTTY_DEFAULTS } from './potty.js';
import { TRACKS, trackOf, programOf, sections, TRAINING_QUICK_WEEKS } from './training.js';
import * as mk from './family/mk.js';
import { HOME_SECTIONS, portalHomeFor, cardShows, recolour } from './home.js';
import { familyBag } from './bag.js';
import { pupOf, photosOf } from './pups.js';
import { servePhoto, serveFile, viewFile, viewPhoto, goToProgram } from './family/files.js';
import { redeemViewLink, currentView, viewCookie } from './view.js';
import { sampleDay, sampleDayOf, sampleCookie, sampleRows, sampleDb, SAMPLE_PRESETS, SAMPLE_DAYS } from './sample.js';
import { sayer, everyWording, siteWording } from '../manage/wording.js';
import { loadBuild } from '../content/rules.js';
import {
  shownChapters, linkablePrograms, bodyHtml, linkedPrograms, plainText, searchWords, matches, snippet, photoIdsIn,
} from './handbook.js';

export const PORTAL_CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'";
const HEADERS = {
  'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store', 'content-security-policy': PORTAL_CSP,
  'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin', 'x-frame-options': 'DENY',
  'x-robots-tag': 'noindex, nofollow',
};
const redirect = (location, headers = {}) => new Response(null, { status: 303, headers: { location, 'cache-control': 'no-store', ...headers } });

export const isPortalPath = (path) => path === '/family' || path.startsWith('/family/');

// ---------- the page frame ----------

// Her logo in a white circle, as at the top of her website (a published photo,
// its monogram showing if the photo can't load), else her monogram, else a paw.
function brandMark(site) {
  const mono = site.monogram ? `<span class="mono">${esc(site.monogram)}</span>` : ic('paw');
  return `<span class="logo">${site.logo_photo_id ? `<img src="/_kp/p/${encodeURIComponent(site.logo_photo_id)}?s=t" alt="">` : ''}${mono}</span>`;
}

// The tabs, five at most (the owner, 2026-11-25): Home, Timeline (Stay during an
// extended stay, plan 8.5), Vet visit until its tab goes (vet.js vetTabShown) and
// Photos after, the Handbook second from last whenever she has a chapter families see,
// and Records. With no handbook, Photos fills its place while the Vet visit tab is up.
// After a loss before pickup the tabs shrink to Home and Photos (plan 7.4).
const TAB = {
  home: ['/family', 'home', 'Home'], timeline: ['/family/timeline', 'calendar', 'Timeline'], stay: ['/family/stay', 'award', 'Stay'],
  vet: ['/family/vet', 'stethoscope', 'Vet visit'], photos: ['/family/photos', 'paw', 'Photos'], handbook: ['/family/handbook', 'book', 'Handbook'], records: ['/family/records', 'file', 'Records'],
};
export function tabsFor({ loss = false, stay = false, vetTab = true, handbook = false } = {}) {
  if (loss) return [TAB.home, TAB.photos];
  const fourth = handbook ? TAB.handbook : vetTab ? TAB.photos : null;
  return [TAB.home, stay ? TAB.stay : TAB.timeline, vetTab ? TAB.vet : TAB.photos, fourth, TAB.records].filter(Boolean);
}

function frame(site, title, body, { status = 200, fam = null, tab = null, action = '', headers = {}, bare = false, script = null, page = null, mkp = false } = {}) {
  const kennel = site.kennel_name || site.subdomain;
  const list = fam ? tabsFor(fam) : [];
  // In a look other than Classic (portal/looks.js) the tabs and the header are the mockup's
  // (family/mk.js): its icons, the tabs in a row, Messages first in the header.
  const look = !bare && isLook(site);
  const tabLinks = list.map(([href, icon, label]) => `<a href="${href}"${tab === href ? ' aria-current="page"' : ''}>${look ? mk.lk(icon) : ic(icon)}<span>${label}</span></a>`).join('');
  const tabs = fam ? `<nav class="tabs" aria-label="Portal">${look ? `<div class="in">${tabLinks}</div>` : tabLinks}</nav>` : '';
  const aa = '<button type="button" class="aa" id="aa" aria-label="Text size">Aa</button>';
  const msgs = fam && !fam.loss ? `<a class="acct" href="/family/messages" aria-label="${fam.unread ? `Messages, ${fam.unread} new` : 'Messages'}">${ic('message')}${fam.unread ? `<b class="small">${fam.unread}</b>` : ''}</a>` : '';
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<title>${esc(title)}${fam?.viewing ? ' (viewing)' : ''} · ${esc(kennel)}</title>
<link rel="stylesheet" href="/_kp/f/portal.css?v=${PORTAL_VERSION}">${(bare ? [] : LOOKS[site.portalLook]?.css ?? []).map((c) => `\n<link rel="stylesheet" href="/_kp/f/looks/${c}.css?v=${PORTAL_VERSION}">`).join('')}
<script src="/_kp/f/portal.js?v=${PORTAL_VERSION}" defer></script>${script ? `\n<script src="/_kp/f/${script}?v=${PORTAL_VERSION}"></script>` : ''}
</head><body class="${bare ? 'bare' : fam ? 'in' : 'out'}${page || tab ? ` pg-${page ?? tab.split('/')[2] ?? 'home'}` : ''}${look && mkp ? ` mkp${action ? ' has-bar' : ''}` : ''}"${!bare && site.portalLook && site.portalLook !== 'classic' ? ` data-look="${site.portalLook}"` : ''}>
${SPRITE}${look ? `\n${mk.LOOK_SPRITE}` : ''}
${bare ? `${fam?.viewing ? fam.band : ''}${body}` : `<header class="top">${look ? '<div class="in">' : ''}<a class="brand" href="/family">${brandMark(site)}<span class="bt"><b>${esc(kennel)}</b><span class="sub">${ic('paw')}Puppy Parent Portal</span></span></a>
<span class="top-end">${look ? `${msgs}${aa}` : `${aa}${msgs}`}${fam ? `<a class="acct" href="/family/account" aria-label="Account">${ic('user')}</a>` : ''}</span>${look ? '</div>' : ''}</header>
<main>${fam?.viewing ? fam.band : ''}${body}</main>
${action}${tabs}`}
</body></html>`, { status, headers: { ...HEADERS, ...headers } });
}

const isLook = (site) => Boolean(site.portalLook && site.portalLook !== 'classic');
// family.js's own helpers, for the looks' pages (family/mk.js).
const H = () => ({ MON, taskWord, calPage, clock, inDays, formatDay, formatAt, localParts, timeLeft, openTasks, deadlineLine, bookedWords, STATUS_PATH });

// A heading's icon: shown by the looks other than Classic (portal/looks.js), hidden in Classic.
const hh = (icon) => `<span class="hico" aria-hidden="true">${ic(icon)}</span>`;
const errorBox = (msg) => (msg ? `<p class="error" role="alert">${esc(msg)}</p>` : '');
const noteBox = (msg) => (msg ? `<p class="note" role="status">${esc(msg)}</p>` : '');

// ---------- signed out ----------

function signInPage(site, { error, note, email = '' } = {}) {
  const kennel = site.kennel_name || site.subdomain;
  return frame(site, 'Sign in', `<section class="card narrow">
  <p class="eyebrow">Puppy parent portal</p>
  <h1>Welcome to ${esc(kennel)}'s puppy portal</h1>
  <p class="muted">Sign in with the email address you gave ${esc(kennel)}. We'll send you a 6-digit code; there's no password.</p>
  ${noteBox(note)}${errorBox(error)}
  <form method="post" action="/family/signin" class="stack">
    <label>Email<input type="email" name="email" value="${esc(email)}" autocomplete="email" inputmode="email" required></label>
    <button class="btn solid">Send me a code</button>
  </form>
  <p class="muted small">By signing in you agree to KennelPort's <a href="https://kennelport.com/terms">terms of use</a>.</p></section>`, { status: error ? 400 : 200 });
}

function codePage(site, { email, error } = {}) {
  return frame(site, 'Your code', `<section class="card narrow">
  <h1>Check your email</h1>
  <p class="muted">If <strong>${esc(email)}</strong> is on a puppy family's account here, a 6-digit code is on its way. It works for ${CODE_TTL_MS / 60000} minutes.</p>
  ${errorBox(error)}
  <form method="post" action="/family/signin/verify" class="stack">
    <input type="hidden" name="email" value="${esc(email)}">
    <label>Code<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,7}" maxlength="7" required autofocus></label>
    <button class="btn solid">Sign in</button>
  </form>
  <form method="post" action="/family/signin"><input type="hidden" name="email" value="${esc(email)}"><button class="btn text">Send a new code</button></form>
  <p><a href="/family">Use a different email</a></p></section>`, { status: error ? 400 : 200 });
}

// ---------- shared pieces ----------

const pupName = (p) => p.call_name || p.puppy_name;
const SEX = { female: ['♀', 'girl'], male: ['♂', 'boy'] };

function photoTag(src, alt, cls) {
  return src ? `<img class="${cls}" src="${esc(src)}" alt="${esc(alt)}" loading="lazy">` : `<span class="${cls} ph" aria-hidden="true">${ic('paw')}</span>`;
}

// When the puppy goes home, as words: the booked pickup, else the planned day.
function goHomeWords(p, s) {
  if (p.picked_up_at) return formatAt(p.picked_up_at, s.time_zone);
  if (p.pickup_booked_at) return formatAt(p.pickup_booked_at, s.time_zone);
  if (p.go_home_on) return formatDay(p.go_home_on);
  return null;
}

function daysUntil(p, s, now) {
  const ymd = p.pickup_booked_at ? localParts(p.pickup_booked_at, s.time_zone).ymd : p.go_home_on;
  if (!ymd) return null;
  const today = localParts(now, s.time_zone).ymd;
  return Math.round((Date.parse(`${ymd}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
}

const deadlineLine = (at, s) => `<time datetime="${esc(at)}" data-local="${esc(at)}" data-tz="${esc(s.time_zone)}">${esc(formatAt(at, s.time_zone, { zone: true }))}</time>`;

// The shown programs, each with this family's status and, for a program that
// gives each family its own code or certificate, theirs (typed in by her).
function programList(list, place, kennel) {
  if (!list.length) return '';
  return `<ul class="programs hl">${list.map((x) => {
    const code = x.portal_per_family ? x.family_code : x.code;
    const codeLine = code ? `<p class="code">${x.portal_per_family ? 'Your code' : 'Code'} <strong>${esc(code)}</strong>${x.code_note ? ` <span class="muted">${esc(x.code_note)}</span>` : ''}</p>`
      : x.portal_per_family ? `<p class="muted small">Your own code will be here once ${esc(kennel)} adds it.</p>` : '';
    const done = x.status === 'done';
    return `<li${done ? ' class="done"' : ''}>
    <span class="badge">${ic(done ? 'check' : TYPE_ICON[x.portal_type] ?? 'tag')}</span>
    <div><b>${esc(x.name)}</b>${done ? ` <span class="st ok">Done</span>` : ''}${x.family_action ? `<p>${esc(x.family_action)}</p>` : x.description ? `<p class="muted">${esc(x.description)}</p>` : ''}
    ${codeLine}
    <div class="acts">${x.link_url ? `<a class="btn line small" href="/family/go/${esc(x.id)}?from=${place}">${esc(x.link_label || 'Open')} ${ic('arrow')}</a>` : ''}
    ${x.family_action && !done ? `<form method="post" action="/family/program"><input type="hidden" name="product" value="${esc(x.id)}"><input type="hidden" name="back" value="${place === 'home' ? 'home' : 'timeline'}"><button class="btn text">I've done this</button></form>` : ''}</div></div></li>`;
  }).join('')}</ul>`;
}

const disclosure = (s) => `<p class="disclose">${esc(s.disclosure || DEFAULT_DISCLOSURE)}</p>`;

// ---------- the checklist, the timeline and the food ----------

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayBlock = (ymd) => (ymd ? `<span class="d">${MON[Number(ymd.slice(5, 7)) - 1]}<b>${Number(ymd.slice(8, 10))}</b></span>` : `<span class="d">${ic('calendar')}</span>`);
const goLink = (link, place, label) => `<a class="btn line small" href="/family/go/${esc(link.id)}?from=${place}">${esc(label || link.label || 'Open')} ${ic('arrow')}</a>`;

// One tick: a form, so it works without the script. back: where to land after.
function tickForm(kind, x, back, done) {
  return `<form method="post" action="/family/step" class="tickf"><input type="hidden" name="kind" value="${kind}"><input type="hidden" name="id" value="${esc(x.id)}"><input type="hidden" name="done" value="${done ? 0 : 1}"><input type="hidden" name="back" value="${back}">
    <button class="tick" aria-pressed="${done ? 'true' : 'false'}" aria-label="${esc(`${done ? 'Untick' : 'Tick'}: ${x.title}`)}">${ic('check')}</button></form>`;
}

// The go-home checklist, with how many are ready, its program links, and the
// vet booking ticked from "I've booked it".
function checklistCard(list) {
  if (!list.length) return '';
  const done = list.filter((x) => x.done).length;
  return `<section class="tile full c-sand" id="checklist"><div class="between"><h2>${hh('list')}Go-home checklist</h2><span class="small muted">${done} of ${list.length} ready</span></div>
    <div class="progress" aria-hidden="true"><i style="width:${Math.round((done / list.length) * 100)}%"></i></div>
    <ul class="checks">${list.map((x) => `<li${x.done ? ' class="done"' : ''}>${x.auto
      ? `<a class="tick${x.done ? ' on' : ''}" href="/family/vet#booked" aria-label="${esc(x.done ? 'Done' : 'Tap I\'ve booked it on the Vet visit page')}">${ic('check')}</a>`
      : tickForm('checklist', x, 'home', x.done)}<span>${esc(x.title)}</span>${x.link ? `<a class="go" href="/family/go/${esc(x.link.id)}?from=checklist">${esc(x.raw.auto ? 'Open' : 'See')} ${ic('arrow')}</a>` : ''}</li>`).join('')}</ul></section>`;
}

// The dark green band (the owner's layout, 2026-11-21): the food card on the left
// (her bowl picture, the exact food, the bag, how much, a round button to the food
// program; the note under the picture, the owner's call); on the right, stacked, the pet insurance (her shield picture, a round
// button to her insurance program; once the family has marked it done, "{pup} is
// protected!" and no button) and a slim card for one more program with a link, if
// she shows one. The insurance card grows to fill the column when it's alone. A card
// with nothing to show is left out; with only one, it takes the full width.
function foodBand(s, name, food, ins, extra, kennel) {
  const left = [];
  const right = [];
  if (s.food_name) {
    const points = [s.food_bag, s.food_how, 'The same food for the first two weeks'].filter(Boolean);
    left.push(`<div class="fcard"><p class="eyebrow">What ${esc(name)}'s eating now</p><h2 class="card-h">Keep ${esc(name)} on the same food</h2>
    <div class="prodrow"><span class="box pic"><img src="/_kp/f/food-bowl.webp" alt="" width="128" height="128"></span><div><b>${esc(s.food_name)}</b></div></div>
    ${s.food_note ? `<p class="small under">${esc(s.food_note)}</p>` : ''}
    <ul class="ticks">${points.map((x) => `<li>${ic('check')}<span>${esc(x)}</span></li>`).join('')}</ul>
    ${food?.link_url ? `<a class="pill light" href="/family/go/${esc(food.id)}?from=food">Order ${esc(name)}'s food ${ic('arrow')}</a>` : ''}</div>`);
  }
  if (ins) {
    const shield = '<span class="box pic"><img src="/_kp/f/insurance-shield.webp" alt="" width="128" height="128"></span>';
    if (ins.status === 'done') {
      right.push(`<div class="fcard grow"><p class="eyebrow">${ic('check')} Activated</p><h2 class="card-h">${esc(name)} is protected!</h2>
    <div class="prodrow">${shield}<div><b>${esc(ins.name)}</b></div></div>
    <p class="small">Email or call them for questions about coverage or to file a claim.</p></div>`);
    } else {
      const code = ins.portal_per_family ? ins.family_code : ins.code;
      right.push(`<div class="fcard grow"><p class="eyebrow">Pet insurance</p><h2 class="card-h">Activate ${esc(name)}'s pet insurance</h2>
    <div class="prodrow">${shield}<div><b>${esc(ins.name)}</b></div></div>
    ${ins.family_action || ins.description ? `<p class="small under">${esc(ins.family_action || ins.description)}</p>` : ''}
    ${code ? `<p class="small">${ins.portal_per_family ? 'Your code' : 'Code'} <strong>${esc(code)}</strong>${ins.code_note ? ` ${esc(ins.code_note)}` : ''}</p>` : ins.portal_per_family ? `<p class="small under">Your own code will be here once ${esc(kennel)} adds it.</p>` : ''}
    <a class="pill light" href="/family/go/${esc(ins.id)}?from=insurance">${esc(ins.link_label || 'Activate insurance')} ${ic('arrow')}</a>
    <form method="post" action="/family/program" class="did"><input type="hidden" name="product" value="${esc(ins.id)}"><input type="hidden" name="back" value="home"><button class="btn text small">I've activated it</button></form></div>`);
    }
  }
  if (extra && (left.length || right.length)) {
    right.push(`<div class="fcard slim"><div class="slimrow"><span class="box">${ic(TYPE_ICON[extra.portal_type] ?? 'tag')}</span><div><b>${esc(extra.name)}</b>${extra.code ? `<p class="small">Code <strong>${esc(extra.code)}</strong></p>` : ''}</div></div>
    <a class="pill light" href="/family/go/${esc(extra.id)}?from=home">${esc(extra.link_label || 'Shop now')} ${ic('arrow')}</a></div>`);
  }
  if (!left.length && !right.length) return '';
  const col = right.length ? `<div class="stack">${right.join('')}</div>` : '';
  if (!left.length) return `<section class="sec deep bleed food"><div class="duo">${col}</div></section>`;
  return `<section class="sec deep bleed food"><div class="duo${right.length ? ' two' : ''}">${left.join('')}${col}</div></section>`;
}

// A task's status: a word with a small mark (plan 7.1). Red only when overdue.
function taskWord(t, kennel) {
  if (t.done) return `<span class="st ok">${t.by === 'breeder' && t.hers ? `Done by ${esc(kennel)}` : 'Done'}</span>`;
  if (t.hers) return `<span class="st">${esc(kennel)} does this</span>`;
  if (t.overdue) return '<span class="st bad">Overdue</span>';
  if (t.past) return '<span class="st">Past</span>';
  if (t.next) return '<span class="st next">Next</span>';
  return '<span class="st">Later</span>';
}

function taskRow(t, kennel, back, shots) {
  const vetLink = t.auto === 'vet_booking' ? '/family/vet#booked' : t.auto === 'vet_visit' ? '/family/vet#proof' : null;
  const acts = [];
  if (!t.done && !t.hers) {
    if (t.link) acts.push(goLink(t.link, 'timeline', t.button));
    if (vetLink && !(t.auto === 'vet_booking' && t.past)) acts.push(`<a class="btn line small" href="${vetLink}">${t.auto === 'vet_booking' ? 'I\'ve booked it' : 'Upload the record'}</a>`);
  }
  // The potty task opens their schedule, made or not.
  if (t.auto === 'potty') acts.push(`<a class="btn line small" href="/family/potty${t.done ? '#schedule' : ''}">${t.done ? 'See the schedule' : 'Make the schedule'}</a>`);
  if (!t.auto && !t.hers) acts.push(tickForm('task', t, back, t.done).replace('class="tick"', 'class="btn text small"').replace(`>${ic('check')}</button>`, `>${t.done ? 'Undo' : 'Mark done'}</button>`));
  return `<li class="task${t.done ? ' done' : ''}" id="t-${esc(t.id)}">${dayBlock(t.due)}<div><div class="between"><h3>${esc(t.title)}</h3>${taskWord(t, kennel)}</div>
    ${t.body ? `<p class="small">${esc(t.body)}</p>` : ''}${acts.length ? `<div class="acts">${acts.join('')}</div>` : ''}${taskShots(t, shots)}</div></li>`;
}

// "What's next": the family's next open tasks as big numbered steps.
function nextBand(tasks, name, kennel) {
  const next = openTasks(tasks, 3);
  if (!next.length) return '';
  return `<section class="sec sand bleed"><p class="eyebrow">${esc(name)}'s first months</p><h2 class="big-h">What's next</h2>
    ${numSteps(next.map((t) => ({ h: esc(t.title), p: `${t.due ? `By ${esc(formatDay(t.due))}. ` : ''}${esc(t.body ?? '')}`, act: t.link ? `<span class="acts">${goLink(t.link, 'home', t.button)}</span>` : '' })))}
    <p><a class="go" href="/family/timeline">The whole timeline ${ic('arrow')}</a></p></section>`;
}

// ---------- signed in ----------

async function loadContext(env, site, fam) {
  const p = asFamilySees(await placementFor(env, site.id, fam.familyId));
  const s = await getSettings(env, site.id);
  // The website's puppy while it's there, then the copy kept for them (portal/pups.js).
  const pup = await pupOf(env, site.id, p);
  const photos = await photosOf(env, site.id, p);
  return { p, s, pup, photos, main: photos[0] ? `/family/photo/${photos[0].id}` : null };
}

function noPlacement(site, fam) {
  return frame(site, 'Welcome', `<section class="card narrow"><h1>Welcome, ${esc(fam.name)}</h1>
    <p class="muted">${esc(site.kennel_name || site.subdomain)} hasn't added your puppy here yet. Check back soon.</p></section>`, { fam, tab: '/family' });
}

// Her and her vet's contacts for the family (her portal settings), as one-tap
// buttons: call or text her, email her, call the vet who knows the puppy: the
// puppy's own vet on its placement, else her site vet (store.vetOf).
function contactsCard(site, s, p, name, { lead = false } = {}) {
  const kennel = site.kennel_name || site.subdomain;
  const phone = s.her_phone || site.contact_phone;
  const email = s.her_email || site.contact_email;
  const v = vetOf(p, s);
  const vet = v.clinic || v.doctor || v.phone;
  if (!phone && !email && !vet) return '';
  const her = phone || email ? `<div class="contact"><p class="eyebrow">${esc(kennel)}</p><div class="row">
      ${phone ? `<a class="btn line" href="tel:${esc(dialable(phone))}">${ic('phone')} Call</a><a class="btn line" href="sms:${esc(dialable(phone))}">${ic('message')} Text</a>` : ''}
      ${email ? `<a class="btn line" href="mailto:${esc(email)}?subject=${encodeURIComponent(`Question about ${name}`)}">${ic('mail')} Email</a>` : ''}</div>
      ${phone ? `<p class="small muted">${esc(phone)}</p>` : ''}</div>` : '';
  const vetBlock = vet ? `<div class="contact"><p class="eyebrow">${esc(name)}'s vet since birth</p>
      <p><b>${esc([v.clinic, v.doctor].filter(Boolean).join(' · '))}</b></p>
      ${v.note ? `<p class="small">${esc(v.note)}</p>` : ''}
      <div class="row">${v.phone ? `<a class="btn line" href="tel:${esc(dialable(v.phone))}">${ic('phone')} Call the vet</a>` : ''}
      ${v.address ? `<a class="go" href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(v.address)}">${ic('pin')} ${esc(v.address)} ${ic('arrow')}</a>` : ''}</div>
      ${v.phone ? `<p class="small muted">${esc(v.phone)}</p>` : ''}</div>` : '';
  return `<section class="card c-paper contacts" id="contacts">${lead ? `<p class="eyebrow">${hh('home')}The first weeks at home</p><h2>Questions about ${esc(name)}? One tap</h2>` : `<h2>${hh('user')}Contacts</h2>`}${her}${vetBlock}</section>`;
}

// From pickup, for her chosen number of weeks, the contacts lead Home.
const contactsLead = (p, s, now) => Boolean(p.picked_up_at && p.status === 'open' && p.life_status === 'with_family'
  && new Date(now).getTime() - Date.parse(p.picked_up_at) < (s.help_weeks ?? 8) * 7 * 86400000);

// Lost before pickup (plan 7.4): one quiet page. Her note in her words, the way
// back through the status page, and nothing that sells anything.
function lossPage(site, fam, p, main) {
  const kennel = site.kennel_name || site.subdomain;
  const name = pupName(p);
  const statusUrl = /^https:\/\//i.test(fam.statusUrl ?? '') ? fam.statusUrl : null;
  const body = `<section class="card narrow loss">${photoTag(main ? `${main}?s=t` : null, name, 'round')}
    <h1>${p.closed_reason === 'died' ? `We're so sorry about ${esc(name)}` : `About ${esc(name)}`}</h1>
    ${p.loss_note ? p.loss_note.split(/\n{2,}/).map((x) => `<p>${esc(x).replace(/\n/g, '<br>')}</p>`).join('') : `<p class="muted">${esc(kennel)} will write to you here soon.</p>`}
    ${statusUrl ? `<p>You're back on ${esc(kennel)}'s list at your original place. When you're ready, your status page is where you choose your next puppy.</p>
    <p><a class="btn solid" href="${STATUS_PATH}">Go to your status page</a></p>
    <p><a class="go" href="${STATUS_PATH}">Message ${esc(kennel)} ${ic('arrow')}</a></p>` : ''}
    <p class="small"><a href="/family/photos">${esc(name)}'s photos</a> stay here for you.</p></section>`;
  return frame(site, 'Home', body, { fam, tab: '/family' });
}

// ---------- home's pieces (the prototype's tiles and bands, plan 7.2) ----------

// The colour (portal.css, Card colours) of the last section in some html: green, sand,
// paper, or null for one with none of its own (Read next).
function toneOf(html) {
  const c = ` ${[...html.matchAll(/<section class="([^"]*)"/g)].at(-1)?.[1] ?? ''} `;
  if (/ (readnext|hero|bento) /.test(c)) return null;
  if (/ (c-green|mint|deep|green) /.test(c)) return 'green';
  if (/ (c-sand|sand|band|warm) /.test(c)) return 'sand';
  return 'paper';
}

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
// A calendar page: the month on red, the day, the weekday.
const calPage = (ymd) => `<span class="calpage" aria-hidden="true"><b>${MON[Number(ymd.slice(5, 7)) - 1]}</b><span>${Number(ymd.slice(8, 10))}</span><i>${DOW[new Date(`${ymd}T12:00:00Z`).getUTCDay()]}</i></span>`;
// "2:30 pm" from a local "14:30".
function clock(hm) {
  const [h, m] = hm.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}
// Her booked visit, "Thu, Dec 24, 10:30 am", from the local "2026-12-24T10:30" they typed.
const bookedWords = (v) => { const [d, t] = String(v ?? '').split('T'); return d ? `${formatDay(d)}${t ? `, ${clock(t)}` : ''}` : ''; };
// The vet visit is behind them (the owner, 2026-11-21): the record accepted, or uploaded
// and pickup a week ago. Then the Vet visit tab gives way and the page shows it done.
// A record she declined reads to the family as if none were in (store.js declineProof):
// the vet visit asks for it again, and nothing says it was turned down.
const asFamilySees = (p) => (p?.proof_declined_at ? { ...p, proof_file_id: null, proof_uploaded_at: null, proof_accepted_at: null } : p);
const vetDone = (p, now = new Date()) => Boolean(p?.proof_accepted_at || (p?.proof_uploaded_at && p.picked_up_at && new Date(now).getTime() - Date.parse(p.picked_up_at) > 7 * 86400000));
const inDays = (n) => (n > 1 ? `${n} days` : n === 1 ? 'Tomorrow' : n === 0 ? 'Today' : null);
// Numbered steps on soft blobs (the vet visit, what's next).
const numSteps = (items) => `<ol class="numsteps">${items.map((it, i) => `<li${it.done ? ' class="done"' : ''}><span class="num" aria-hidden="true">${it.done ? ic('check') : i + 1}</span><div><h3>${it.h}</h3>${it.p ? `<p>${it.p}</p>` : ''}${it.act ?? ''}</div></li>`).join('')}</ol>`;
// The bar pinned above the tabs: one thing to do now.
const actionBar = (x, look = false) => `<div class="actionbar" role="region" aria-label="Do this now"><div class="in"><span class="ico">${look ? mk.lk({ clock: 'vet', calendar: 'cal', list: 'cal' }[x.icon] ?? x.icon) : ic(x.icon)}</span><p><b>${x.title}</b>${x.sub ?? ''}</p><a class="btn solid small" href="${x.href}">${look && x.icon === 'clock' ? mk.lk('up') : ''}${x.label}</a></div></div>`;
// Before pickup the status page keeps payments, extras and pickup (plan 3.4). The
// family's wording here is the owner's (2026-11-18).
function statusBand(p, s, name, kennel) {
  const row = (icon, title, sub) => `<li><div><span class="badge">${ic(icon)}</span><span><b>${title}</b><span class="small muted">${sub}</span></span></div></li>`;
  const booked = p.pickup_booked_at ? formatAt(p.pickup_booked_at, s.time_zone) : null;
  return `<section class="sec paper bleed"><p class="eyebrow">Until ${esc(name)} comes home</p><h2>${hh('calendar')}Payments, additional services, and pickups</h2>
    <ul class="hl">${row('tag', 'Payments', 'See your payment schedule: payments so far, scheduled due dates, and remaining balances')}
    ${row('gift', 'Additional services', 'Request paid extra packages, like photo sessions and extended homegoing')}
    ${row('calendar', 'Pickup', booked ? esc(booked) : 'Not booked yet · Request your day and time')}
    ${row('message', `Message ${esc(kennel)}`, `Messages move here once ${esc(name)} is home`)}</ul>
    <p><a class="btn solid" href="${STATUS_PATH}">Open your status page</a></p><p class="small muted">Opens signed in. No code needed.</p></section>`;
}

async function homePage(env, site, fam, now = new Date()) {
  const { p, s, pup, main, photos } = await loadContext(env, site, fam);
  if (!p) return noPlacement(site, fam);
  if (isLoss(p)) return lossPage(site, fam, p, main);
  const name = pupName(p);
  const st = stage(p, now);
  const days = daysUntil(p, s, now);
  const kennel = site.kennel_name || site.subdomain;
  const live = active(p);
  const list = live ? await programsFor(env, site.id, p) : [];
  const steps = live ? await stepsFor(env, site.id, p, pup, s, { now }) : { checklist: [], tasks: [] };
  const sex = SEX[pup?.sex];
  const statusUrl = /^https:\/\//i.test(fam.statusUrl ?? '') ? fam.statusUrl : null;
  const when = goHomeWords(p, s);
  const goYmd = p.picked_up_at ? localParts(p.picked_up_at, s.time_zone).ymd : p.pickup_booked_at ? localParts(p.pickup_booked_at, s.time_zone).ymd : p.go_home_on;

  let hello;
  let greeting;
  let calendar;
  let band;
  let action = null;
  if (st === 'before') {
    hello = 'Welcome!';
    greeting = days === null ? `Welcome, ${fam.name}` : days > 1 ? `${name} comes home in ${days} days` : days === 1 ? `${name} comes home tomorrow` : days === 0 ? `${name} comes home today` : `Welcome, ${fam.name}`;
    const expected = p.pickup_booked_at ? vetDeadline(p.pickup_booked_at, s.vet_rule, s.time_zone) : null;
    calendar = `<div class="tile green"><p class="eyebrow">Comes home</p>${goYmd
      ? `<div class="calrow">${calPage(goYmd)}<div><p class="bigline">${esc(inDays(days) ?? formatDay(goYmd))}</p><p class="small">${p.pickup_booked_at ? `Pickup ${esc(clock(localParts(p.pickup_booked_at, s.time_zone).hm))}` : 'Pickup time to come'}</p></div></div>`
      : `<p>${statusUrl ? `<a href="${STATUS_PATH}">Book your pickup on your status page ${ic('arrow')}</a>` : `Not booked yet. ${esc(kennel)} will confirm the day and time with you.`}</p>`}
      <a class="btn onfill small" href="/family/timeline">What to do first</a></div>`;
    band = `<section class="tile warm"><div class="calrow"><span class="ico big">${ic('stethoscope')}</span><div><p class="eyebrow">Before ${esc(name)} comes home</p><h2>Book the vet visit now</h2></div></div>
      <p class="small">Your contract asks for a vet visit ${vetRuleClause(s.vet_rule, esc(name))}.${expected ? ` With pickup ${esc(formatAt(p.pickup_booked_at, s.time_zone))}, that's by <b>${deadlineLine(expected, s)}</b>.` : ''} Vets are often booked days ahead.</p>
      ${p.vet_booked_at ? `<p class="status ok">${ic('check')} Booked${p.vet_booked_for ? ` for ${esc(bookedWords(p.vet_booked_for))}` : ''}${p.vet_clinic ? `, ${esc(p.vet_clinic)}` : ''}</p>` : `<p><a class="btn line small" href="/family/vet">${ic('check')}I've booked it</a></p>`}</section>`;
    if (!p.vet_booked_at) action = { icon: 'calendar', title: 'Book the vet visit', sub: expected ? `Needed by ${esc(formatAt(expected, s.time_zone))}` : `Book ${esc(name)}'s visit, then tell us`, href: '/family/vet', label: 'I\'ve booked it' };
  } else if (st === 'vet') {
    hello = 'Welcome home';
    greeting = `${name} is home`;
    const dl = localParts(p.vet_deadline_at, s.time_zone);
    const hoursLeft = Math.max(0, Math.round((Date.parse(p.vet_deadline_at) - new Date(now).getTime()) / 3600000));
    const dueTime = new Date(p.vet_deadline_at).toLocaleTimeString('en-US', { timeZone: s.time_zone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
    calendar = `<div class="tile green${p.proof_uploaded_at ? '' : ' urgent'}"><p class="eyebrow">${vetRuleShort(s.vet_rule)} vet visit</p><div class="calrow">${calPage(dl.ymd)}<div><p class="bigline">${p.proof_uploaded_at ? (p.proof_accepted_at ? 'Done' : 'Uploaded') : `${hoursLeft} h left`}</p><p class="small">Due by ${esc(dueTime)}</p></div></div>
      ${p.proof_uploaded_at ? `<p class="small"><b>${p.proof_accepted_at ? `${ic('check')} Accepted by ${esc(kennel)}` : `${esc(kennel)} will check it`}</b></p>` : `<a class="btn onfill small" href="/family/vet#proof">${ic('upload')}Upload record</a>`}</div>`;
    band = `<section class="sec sand bleed"><p class="eyebrow">Your contract's ${vetRuleShort(s.vet_rule)} visit</p><h2 class="big-h">${p.proof_uploaded_at ? 'Record uploaded: thank you' : `${esc(name)}'s vet visit`}</h2>
      ${numSteps([
        { done: Boolean(p.vet_booked_at), h: p.vet_booked_at ? `Booked${p.vet_booked_for ? ` for ${esc(bookedWords(p.vet_booked_for))}` : ''}` : 'Book the visit', act: p.vet_booked_at ? '' : '<a class="btn text small" href="/family/vet">Add the booking</a>' },
        { done: Boolean(p.proof_uploaded_at), h: `See the vet by ${esc(formatAt(p.vet_deadline_at, s.time_zone))}`, p: 'Bring this portal\'s Records page.' },
        { done: Boolean(p.proof_uploaded_at), h: p.proof_uploaded_at ? 'Record uploaded' : 'Upload the record', p: p.proof_uploaded_at ? (p.proof_accepted_at ? `Accepted by ${esc(kennel)}.` : `${esc(kennel)} will check it.`) : 'A photo or PDF of the vet\'s record is fine.', act: p.proof_uploaded_at ? '' : '<a class="btn solid small" href="/family/vet#proof">Upload vet record</a>' },
      ])}<p class="small muted">This is a reminder. Your contract sets the requirement and the deadline.</p></section>`;
    if (!p.proof_uploaded_at) action = { icon: 'clock', title: `${esc(timeLeft(p.vet_deadline_at, now))} left`, sub: `Vet visit due ${esc(formatAt(p.vet_deadline_at, s.time_zone))}`, href: '/family/vet#proof', label: 'Upload' };
    const soon = openTasks(steps.tasks.filter((t) => t.auto !== 'vet_visit' && t.auto !== 'vet_booking'), 2);
    if (soon.length) band += `<section class="card c-paper"><div class="between"><h2>${hh('calendar')}Coming up</h2><a class="go" href="/family/timeline">All ${ic('arrow')}</a></div><ul class="tasks">${soon.map((t) => taskRow(t, kennel, 'home')).join('')}</ul></section>`;
  } else {
    hello = 'Hello again';
    const weeks = p.picked_up_at ? Math.floor((new Date(now).getTime() - Date.parse(p.picked_up_at)) / (7 * 86400000)) : 0;
    greeting = weeks >= 1 ? `${weeks} week${weeks === 1 ? '' : 's'} home` : `${name} is home`;
    const done = p.proof_accepted_at ? 'Vet visit done' : p.proof_uploaded_at ? 'Vet record uploaded' : 'Vet visit';
    const next = openTasks(steps.tasks, 1)[0];
    calendar = next
      ? `<div class="tile green"><p class="eyebrow">Next up</p><div class="calrow">${next.due ? calPage(next.due) : `<span class="ico big">${ic('list')}</span>`}<div><p class="bigline small-line">${esc(next.title)}</p></div></div><p class="small">${esc(done)}${p.proof_uploaded_at ? '' : `: upload the record on the <a href="/family/vet">Vet visit</a> page`}.</p></div>`
      : `<div class="tile green"><p class="eyebrow">${esc(done)}</p><p class="bigline">All caught up</p><p class="small">${p.proof_uploaded_at ? 'Thank you.' : `Upload the vet's record on the <a href="/family/vet">Vet visit</a> page.`}</p></div>`;
    band = nextBand(steps.tasks, name, kennel);
    if (next) action = { icon: 'list', title: esc(next.title), sub: next.due ? `By ${esc(formatDay(next.due))}` : '', href: `/family/timeline#t-${esc(next.id)}`, label: 'See it' };
  }
  // During an extended stay (plan 8.2): the week of the stay, the latest update, the skills.
  const stay = st === 'before' && live ? await stayContext(env, site, p, s, now) : null;
  if (stay) {
    const latest = stay.updates[0];
    hello = stay.state === 'staying' ? `Week ${stay.week} of ${stay.total}` : 'Extended stay';
    calendar = `<a class="tile dark" href="/family/stay"><p class="eyebrow">${esc(stay.pe.name)}</p>${stay.state === 'staying' ? `<p class="bigline">Week ${stay.week}</p><p class="small">of ${stay.total}${when ? ` · home ${esc(when)}` : ''}</p>
      <span class="weeks" aria-hidden="true">${Array.from({ length: stay.total }, (_, i) => `<span class="${i + 1 < stay.week ? 'on' : i + 1 === stay.week ? 'now' : ''}"></span>`).join('')}</span>`
      : stay.state === 'booked' ? `<p class="bigline">Starts ${esc(formatDay(stay.pe.starts_on))}</p><p class="small">${when ? `Home ${esc(when)}` : ''}</p>` : `<p class="bigline">Last days of the stay</p><p class="small">${when ? `Home ${esc(when)}` : ''}</p>`}</a>`;
    band = `<section class="sec mint bleed"><p class="eyebrow">${latest ? `As of week ${latest.week}` : 'The stay plan'}</p><h2 class="big-h">How ${esc(name)} is doing</h2>
      ${skillsList(stay.progress, { compact: true })}
      ${latest ? `<p class="small">${esc((latest.note ?? '').slice(0, 220))}${(latest.note ?? '').length > 220 ? '…' : ''}</p>` : `<p class="small">${esc(kennel)} writes an update every ${stay.pe.every_days === 7 ? 'week' : `${stay.pe.every_days} days`}: photos, and how each skill is coming along.</p>`}
      <p><a class="go" href="/family/stay">${latest ? `All ${stay.updates.length} update${stay.updates.length === 1 ? '' : 's'}` : 'The stay'} ${ic('arrow')}</a></p></section>` + band;
  }
  // The checklist from two weeks before go-home by default (the owner's Timing rule,
  // portal/timing.js), or while there's no date yet.
  const checklistFrom = s.timing?.checklist_days_before ?? 14;
  const checklist = st === 'before' && (days === null || days <= checklistFrom) ? checklistCard(steps.checklist) : '';
  const food = list.find((x) => x.portal_type === 'food' && x.link_url);
  const ins = list.find((x) => x.portal_type === 'insurance' && (x.link_url || x.status === 'done'));
  // A third, slim card in the food band: the next program with a link that isn't the food or insurance.
  const extra = list.find((x) => x.link_url && x !== food && x !== ins && x.portal_type !== 'food' && x.portal_type !== 'insurance');
  // The programs below the band: those not already on one of its cards (the owner,
  // 2026-11-21: listed twice, and under "Included with", read as gifts from her).
  const inBand = live && (s.food_name || ins) ? [s.food_name ? food : null, ins, extra] : [];
  const rest = list.filter((x) => !inBand.includes(x));
  // The owner's Home for this site (portal/home.js): each card shows always, only once
  // home, or never, and until some days after pickup. A hidden card is left out; the
  // programs below the band stay as worked out above, so a hidden one doesn't move there.
  const home = s.home ?? portalHomeFor(null);
  const daysHome = p.picked_up_at ? Math.round((Date.parse(localParts(now, s.time_zone).ymd) - Date.parse(localParts(p.picked_up_at, s.time_zone).ymd)) / 86400000) : null;
  const shows = (k) => cardShows(home, k, daysHome);
  const bandS = shows('food') ? s : { ...s, food_name: null };
  const bandIns = shows('insurance') ? ins : null;
  const bandExtra = shows('extra') ? extra : null;
  const lead = contactsLead(p, s, now) && shows('contacts');
  const statusOn = st === 'before' && statusUrl && live && shows('status');
  const recommended = shows('recommended') ? rest : [];
  const readOn = shows('readnext');
  if (p.life_status !== 'with_family' || p.status !== 'open') action = null;

  const born = pup?.born_on ? new Date(`${pup.born_on}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : null;
  const facts = [born ? `<li>${ic('calendar')}Born ${esc(born)}</li>` : '', goYmd ? `<li>${ic('home')}${p.picked_up_at ? 'Came home' : 'Home'} ${esc(formatDay(goYmd).replace(/^\w+, /, ''))}</li>` : ''].join('');
  // The handbook, once she has a chapter families see: first in Quick links (as the
  // prototype has it, in Account's place: Account is in the header), and Read next.
  const chapters = live ? await shownChapters(env, site.id) : [];
  const resources = live ? (await shownResources(env, site.id)).length > 0 : false;
  // The potty schedule, until the age the owner's timing rule says (about 6 months).
  const pottyAge = weeksOld(pup?.born_on, localParts(now, s.time_zone).ymd);
  const potty = live && !s.potty_off && (pottyAge === null || pottyAge < (s.timing?.potty_until_weeks ?? 26));
  const training = live && !s.training_off && (pottyAge === null || pottyAge < TRAINING_QUICK_WEEKS);
  const quick = [...(chapters.length ? [['/family/handbook', 'book', 'Handbook']] : []), ...(resources ? [['/family/resources', 'link', 'Resources']] : []), ...(potty ? [['/family/potty', 'clock', 'Potty schedule']] : []), ...(training ? [['/family/training', 'award', 'Training']] : []), [stay ? '/family/stay' : '/family/timeline', stay ? 'award' : 'calendar', stay ? 'Stay updates' : 'Timeline'], ['/family/vet', 'stethoscope', 'Vet visit'], ['/family/records', 'file', 'Records'], ...(p.picked_up_at ? [['/family/documents', 'syringe', 'Vet documents']] : []),
    ['/family/photos', 'paw', 'Photos'], ['/family/messages', 'message', 'Messages'], ...(chapters.length ? [] : [['/family/account', 'user', 'Account']])];
  // The food band above the contacts (the owner, 2026-11-21). Each piece has its own
  // colour (portal.css, Card colours); Quick links, last and always there, is green
  // unless the piece above it is, as the pieces above come and go by stage.
  // Each section's html, by its key (portal/home.js HOME_SECTIONS), in the order she set.
  const parts = {
    stage: band,
    food: live ? foodBand(bandS, name, food, bandIns, bandExtra, kennel) : '',
    contacts: lead ? contactsCard(site, s, p, name, { lead: true }) : '',
    checklist: shows('checklist') ? checklist : '',
    status: statusOn ? statusBand(p, s, name, kennel) : '',
    recommended: recommended.length ? `<section class="sec sand bleed"><h2>${hh('paw')}Recommended for ${esc(name)}</h2>${programList(recommended, 'home', kennel)}</section>` : '',
    readnext: readOn ? readNext(chapters, photos) : '',
  };
  // Today's order renders exactly as it always has; an order she chose is recoloured so
  // no two cards of one colour stack (CLAUDE.md, tests/portal-colours.test.js).
  const sectionsHtml = home.custom
    ? recolour(home.order.map((k) => parts[k]).filter(Boolean).join('\n  '))
    : `${band}\n  ${HOME_SECTIONS.slice(1).map((k) => parts[k]).join('\n  ').trim()}`;
  // Under its name: its litter's breed (the owner, 2026-12-30), else the litter; a puppy
  // that isn't from one of her litters, the kennel's.
  const breed = pup ? pup.breed || pup.litter_name : site.breed;
  if (isLook(site)) {
    const h = H();
    const c = {
      p, s, st, name, kennel, now, days, goYmd, statusUrl, main, sex, hello, greeting, tasks: steps.tasks, next: openTasks(steps.tasks, 1)[0],
      breed, expected: st === 'before' && p.pickup_booked_at ? vetDeadline(p.pickup_booked_at, s.vet_rule, s.time_zone) : null,
      facts: [born ? ['cal', `Born ${born}`] : null, goYmd ? ['home', `${p.picked_up_at ? 'Came home' : 'Home'} ${formatDay(goYmd).replace(/^\w+, /, '')}`] : null].filter(Boolean),
      contactsLead: lead, rest: recommended, food, ins, extra, order: home.order, phone: s.her_phone || site.contact_phone, email: s.her_email || site.contact_email, v: vetOf(p, s), dialable,
      quick: quick.map(([href, icon, label]) => [href, icon === 'paw' ? 'image' : icon, label]),
      disclosure: list.length ? disclosure(s) : '',
    };
    c.tile = stay ? calendar : mk.homeTile(c, h);
    c.band = stay ? mk.mkCard('star', `How ${esc(name)} is doing`, `${skillsList(stay.progress, { compact: true })}${stay.updates[0] ? `<p class="small">${esc((stay.updates[0].note ?? '').slice(0, 220))}${(stay.updates[0].note ?? '').length > 220 ? '…' : ''}</p>` : ''}`, { aside: `<a class="go" href="/family/stay">All ${mk.lk('chev')}</a>` }) : mk.homeBand(c, h);
    c.food = live ? mk.foodDuo({ s: bandS, name, food, ins: bandIns, extra: bandExtra, kennel }) : '';
    c.checklist = st === 'before' && (days === null || days <= checklistFrom) && shows('checklist') ? mk.checklist(steps.checklist) : '';
    c.statusBand = statusOn ? `<section class="mk"><div class="mk-b pt">${statusBand(p, s, name, kennel).replace(/^<section class="sec paper bleed">/, '<div class="stack sb">').replace(/<\/section>$/, '</div>')}</div></section>` : '';
    c.readNext = readOn ? mk.readNext(chapters.length ? readRows(chapters, photos) : []) : '';
    return frame(site, 'Home', mk.home(c, h), { mkp: true, fam, tab: '/family', action: action ? actionBar(action, true) : '' });
  }
  const body = `
  <section class="hero bleed">${main ? `<img src="${esc(main)}" alt="">` : `<span class="ph" aria-hidden="true">${ic('paw')}</span>`}<div class="cap"><span class="script">${esc(hello)}</span><h1>${esc(greeting)}</h1></div></section>
  <section class="bento">
    <a class="tile pup" href="/family/records">${photoTag(main ? `${main}?s=t` : null, name, 'round')}
      <span class="pname">${esc(name)}${sex ? `<span class="sex ${sex[1]}" aria-label="${sex[1]}">${sex[0]}</span>` : ''}</span>
      ${breed ? `<span class="small muted">${esc(breed)}</span>` : ''}
      ${facts ? `<ul class="pfacts">${facts}</ul>` : ''}</a>
    ${calendar}
  </section>
  ${sectionsHtml}
  <section class="tile quick ${toneOf(sectionsHtml) === 'green' ? 'c-paper' : 'c-green'}"><h2>${hh('link')}Quick links</h2><div class="qgrid">${quick.map(([href, icon, label]) => `<a class="qtile" href="${href}"><span class="ico">${ic(icon)}</span>${label}</a>`).join('')}</div></section>
  ${list.length ? disclosure(s) : ''}`;
  return frame(site, 'Home', body, { fam, tab: '/family', action: action ? actionBar(action) : '' });
}

// ---------- the handbook (portal/handbook.js) ----------

const chapterHref = (c) => `/family/handbook#ch-${esc(c.id)}`;

// Read next on Home (plan 7.2, item 9): her first three chapters as photo rows, with
// their own puppy's photos (after the one at the top of Home); words alone without.
function readNext(chapters, photos) {
  if (!chapters.length) return '';
  return `<section class="readnext"><div class="between"><h2>${hh('book')}Read next</h2><a class="go" href="/family/handbook">Handbook ${ic('arrow')}</a></div><div class="prows">${readRows(chapters, photos).join('')}</div></section>`;
}
function readRows(chapters, photos) {
  const pics = photos.length > 1 ? photos.slice(1) : photos;
  return chapters.slice(0, 3).map((c, i) => {
    const ph = pics.length ? pics[i % pics.length] : null;
    return `<a class="prow${ph ? '' : ' words'}" href="${chapterHref(c)}">${ph ? `<span class="ph"><img src="/family/photo/${esc(ph.id)}?s=t" alt="" loading="lazy"></span>` : ''}<span class="lab">${esc(c.title)}<span class="chev">${ic('chev')}</span></span></a>`;
  });
}

const handbookLink = (x, words, inline) => (inline
  ? `<a class="ext" href="/family/go/${esc(x.id)}?from=handbook">${esc(words)}</a>`
  : `<a class="btn line small" href="/family/go/${esc(x.id)}?from=handbook">${esc(words)} ${ic('arrow')}</a>`);

// The handbook as a flipbook (the owner's buyer-guide book, 2026-11-21): a cover with
// their own puppy to boop, a title page, contents, her chapters (a "---" line starts a
// new page), and an end page. The server writes every page; public/_kp/f/handbook.js
// turns them into the book (spreads on a computer, one page on a phone, swipe, arrows,
// keys, a Contents list). Without the script the pages stack and read top to bottom.
async function handbookPage(env, site, fam, url) {
  const { p, s, main } = await loadContext(env, site, fam);
  const chapters = p && active(p) ? await shownChapters(env, site.id) : [];
  if (!chapters.length) return redirect('/family');
  const kennel = site.kennel_name || site.subdomain;
  const name = pupName(p);
  const programs = await linkablePrograms(env, site.id);
  const vars = { name, kennel };
  // Her photos in the chapters, those still in her photos (one removed shows nothing).
  const want = photoIdsIn(chapters);
  const live = new Map(want.length ? (await env.DB.prepare(`SELECT id, alt FROM photos WHERE site_id = ? AND removed_at IS NULL AND id IN (${want.map(() => '?').join(',')})`).bind(site.id, ...want).all()).results.map((x) => [x.id, x]) : []);
  const photo = (id, caption) => (live.has(id) ? `<figure class="hbphoto"><img src="/family/handbook/photo/${esc(id)}" alt="${esc(caption || live.get(id).alt || '')}" loading="lazy">${caption ? `<figcaption>${esc(caption)}</figcaption>` : ''}</figure>` : '');
  const of = (n) => `${n}${/s$/i.test(n) ? "'" : "'s"}`;
  const face = (cls) => (main ? `<img src="${esc(main)}?s=t" alt="" class="${cls}">` : `<span class="${cls} nopic">${ic('paw')}</span>`);
  const pages = [];
  const page = (html, { id = null, cls = '', head = 'Puppy handbook', go = null } = {}) => pages.push({ html, id, cls, head, go });
  page(`<div class="badge">${face('')}</div><h2>${esc(of(kennel))} puppy handbook</h2><p>Everything we tell every family, in one place: for you and ${esc(name)}.</p>
    <p class="tip">Turn the page with the arrows, a swipe, or your keyboard. Contents jumps to any chapter.</p>`, { cls: 'titlepage', head: '', id: 'title' });
  const tocAt = pages.length;
  page('', { id: 'contents', head: 'Contents' });
  const toc = [];
  const texts = []; // every chapter page's words, for search
  for (const c of chapters) {
    const parts = String(c.body).split(/\n[ \t]*---+[ \t]*(?:\n|$)/);
    parts.forEach((part, i) => {
      const links = linkedPrograms(part, programs).length;
      const id = i ? `ch-${c.id}-${i + 1}` : `ch-${c.id}`;
      if (!i) toc.push({ c, at: pages.length });
      texts.push({ id, title: c.title, at: pages.length, text: plainText(part, vars, programs) });
      page(`${i ? '' : `<h2>${esc(c.title)}</h2>`}${bodyHtml(part, programs, vars, handbookLink, photo)}${links ? `<p class="tip disclose">${esc(s.disclosure || DEFAULT_DISCLOSURE)}</p>` : ''}`,
        { id, head: c.title, go: c.id });
    });
  }
  page(`<p class="happy">Happy puppy days!</p><p>Come back to this book whenever you need it. ${esc(kennel)} is a message away.</p>`, { cls: 'blank end', head: '', id: 'end' });

  // Search: on the Contents page and in the Contents dialog. A plain form (?q=), so it
  // works without the script: the Contents page then lists the pages that match.
  // handbook.js filters as they type instead, from each page's words in data-text.
  const q = String(url.searchParams.get('q') ?? '').trim().slice(0, 80);
  const words = searchWords(q);
  const searchBox = (id) => `<form method="get" action="/family/handbook" role="search" class="hsearch"><label class="sr" for="${id}">Search the handbook</label><input id="${id}" type="search" name="q" value="${esc(q)}" placeholder="Search: crate, food, the first night…" maxlength="80" autocomplete="off"></form>`;
  const tocList = `<ul class="toc">${toc.map(({ c, at }) => `<li><a href="#ch-${esc(c.id)}" data-go="ch-${esc(c.id)}"><span>${esc(c.title)}</span><span>${at + 1}</span></a></li>`).join('')}</ul>`;
  const hit = (x, shown) => `<li data-text="${esc(x.text)}" data-title="${esc(x.title)}"${shown ? '' : ' hidden'}><a href="#${esc(x.id)}" data-go="${esc(x.id)}"><span>${esc(x.title)}</span><span>${x.at + 1}</span></a><small class="snip">${shown ? esc(snippet(x.text, words)) : ''}</small></li>`;
  const found = words.length ? texts.filter((x) => matches(x.title, x.text, words)) : [];
  const none = '<p class="tip nohits">Nothing matches. Try another word.</p>';
  pages[tocAt].html = `<h2>Contents</h2>${searchBox('hq')}${words.length
    ? `${found.length ? `<ul class="toc hits">${found.map((x) => hit(x, true)).join('')}</ul>` : none}<p class="tip"><a href="/family/handbook#contents" data-clear>Every chapter</a></p>`
    : tocList}`;
  const dialogBody = `${searchBox('hq2')}<div class="toc-all"${words.length ? ' hidden' : ''}>${tocList}</div>
    <ul class="toc hits"${words.length ? '' : ' hidden'}>${texts.map((x) => hit(x, found.includes(x))).join('')}</ul>
    <p class="tip nohits"${words.length && !found.length ? '' : ' hidden'}>Nothing matches. Try another word.</p>`;
  const body = `<div class="hb">
  <section class="hb-cover" id="hb-cover">
    <a class="hb-out" href="/family">${ic('home')}Back to the portal</a>
    <p class="kicker">A little book for ${esc(of(name))} family</p>
    <h1>Puppy <span>handbook</span></h1>
    <a class="boop" id="boop" href="#hb-reader" aria-label="Boop ${esc(name)} to open the handbook">${face('face')}<span class="collar"></span><span class="tag">Boop to open</span></a>
    <p class="hint">Tap ${esc(name)} to open the handbook, then flip through it like a book.</p>
  </section>
  <section class="hb-reader" id="hb-reader">
    <div class="bar"><a class="mini" id="hb-home" href="#hb-cover" aria-label="Back to the cover" title="Back to the cover">${face('')}</a><div class="ttl">${esc(of(kennel))} puppy handbook</div>
      <button type="button" class="pill" id="hb-toc">Contents</button><a class="pill" href="/family">Portal</a></div>
    <div class="stage" id="hb-stage"><div class="book" id="hb-book" aria-live="polite">
    ${pages.map((x, i) => `<article class="page ${x.cls}"${x.id ? ` id="${esc(x.id)}"` : ''}><div class="runhead"><span>${esc(x.head)}</span></div><div class="content">${x.html}</div><div class="folio">${i + 1}</div></article>`).join('\n')}
    </div></div>
    <div class="controls"><button type="button" class="nav" id="hb-prev" aria-label="Previous page">&#8592;</button><div class="count" id="hb-count"></div><button type="button" class="nav" id="hb-next" aria-label="Next page">&#8594;</button></div>
  </section>
  <dialog id="hb-tocdlg" aria-labelledby="hb-toctitle"><div class="dlg-head"><h2 id="hb-toctitle">Contents</h2><button type="button" class="x" data-close aria-label="Close">&#215;</button></div>
    <div class="dlg-body">${dialogBody}</div></dialog>
</div>`;
  return frame(site, 'Puppy handbook', body, { fam, bare: true, script: 'handbook.js' });
}

// A photo in her handbook: only one a chapter they can read shows, and only while it's
// in her photos. The 400px copy: a book page is no wider.
async function handbookPhoto(env, site, fam, id) {
  const p = asFamilySees(await placementFor(env, site.id, fam.familyId));
  const ok = p && active(p) && photoIdsIn(await shownChapters(env, site.id)).includes(id);
  const row = ok ? await env.DB.prepare('SELECT r2_key, thumb_key, type FROM photos WHERE id = ? AND site_id = ? AND removed_at IS NULL').bind(id, site.id).first() : null;
  const obj = row && await env.FILES.get(row.thumb_key || row.r2_key);
  if (!obj) return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  return new Response(obj.body, { headers: { 'content-type': row.type || 'image/webp', 'cache-control': 'private, max-age=3600', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'" } });
}

// The first months, grouped by when: what she does before go-home, the first
// week, the first two months, and later. Each task with its day, status, program
// link and Mark done; reminders and her screens see the ticks. offer: a shot task just
// marked done ({ id, added, v, error }): the box to add its shots to Records opens under it,
// the ones it names ticked (family/shots.js).
async function timelinePage(env, site, fam, { error, offer } = {}, now = new Date()) {
  const { p, s, pup } = await loadContext(env, site, fam);
  if (!p) return noPlacement(site, fam);
  const name = pupName(p);
  const kennel = site.kennel_name || site.subdomain;
  if (!active(p)) return frame(site, 'Timeline', `<section class="card"><h1>Timeline</h1><p class="muted">Nothing here now.</p></section>`, { fam, tab: '/family/timeline' });
  const { tasks, checklist, bases } = await stepsFor(env, site.id, p, pup, s, { now });
  const offered = offer?.id ? tasks.find((t) => t.id === offer.id && !t.auto && !t.hers && isShotTask(t)) : null;
  const shots = offered ? { ...offer, today: localParts(now, s.time_zone).ymd, v: offer.v ?? { shots: shotsNamed(offered) } } : null;
  const home = bases.pickup;
  const group = (t) => {
    if (!t.due) return 'Once there\'s a go-home date';
    if (t.hers || (home && t.due < home)) return 'Before go-home';
    if (!home || t.due <= addDays(home, 7)) return 'The first week';
    if (t.due <= addDays(home, 60)) return 'The first two months';
    return 'Later';
  };
  const order = ['Before go-home', 'The first week', 'The first two months', 'Later', 'Once there\'s a go-home date'];
  const groups = order.map((g) => [g, tasks.filter((t) => group(t) === g)]).filter(([, l]) => l.length);
  const list = await programsFor(env, site.id, p);
  const born = pup?.born_on ? `${esc(name)}'s birthday (${esc(formatDay(pup.born_on))})` : null;
  const pickup = home ? `${p.picked_up_at ? 'pickup' : 'go-home'} (${esc(formatDay(home))})` : null;
  if (isLook(site)) {
    const dated = [born, pickup].filter(Boolean).length ? `Dated from ${[born, pickup].filter(Boolean).join(' and ')}. ` : '';
    const page = mk.timeline({ name, kennel, groups, shots, dated, list, disclosure: disclosure(s), checklistLink: stage(p, now) === 'before' && checklist.length }, H());
    return frame(site, 'Timeline', `${errorBox(error)}${page}`, { mkp: true, fam, tab: '/family/timeline', status: error || offer?.error ? 400 : 200 });
  }
  const body = `${errorBox(error)}<section class="band"><p class="eyebrow">${esc(name)}'s first months</p><h1>Timeline</h1>
    <p class="small muted">${[born, pickup].filter(Boolean).length ? `Dated from ${[born, pickup].filter(Boolean).join(' and ')}. ` : ''}Mark a step done and its reminders stop.</p></section>
    ${groups.length ? groups.map(([g, l], i) => `<section class="card ${i % 2 ? 'c-paper' : 'c-green'}"><h2>${hh('calendar')}${esc(g)}</h2><ul class="tasks">${l.map((t) => taskRow(t, kennel, 'timeline', shots)).join('')}</ul></section>`).join('')
      : `<section class="card c-paper"><p class="muted">${esc(kennel)} hasn't added the timeline yet.</p></section>`}
    ${stage(p, now) === 'before' && checklist.length ? `<p class="small"><a class="go" href="/family#checklist">The go-home checklist ${ic('arrow')}</a></p>` : ''}
    ${list.length ? `<section class="card c-sand"><h2>${hh('paw')}Recommended for ${esc(name)}</h2>${programList(list, 'timeline', kennel)}</section>${disclosure(s)}` : ''}`;
  return frame(site, 'Timeline', body, { fam, tab: '/family/timeline', status: error || offer?.error ? 400 : 200 });
}

// Once the first visit's record is in: the way to add its follow-ups (portal/documents.js).
const moreVet = (kennel, card) => card(`<p>Add follow-ups, test results, vaccines and receipts to your vet documents, any time. ${esc(sees(kennel))}</p><p><a class="btn solid" href="/family/documents#add">Add a follow-up document</a></p>`, 'Another paper from the vet?');

// Vet documents (portal/documents.js): the puppy picked, the one from the form, or the
// current one. Open whatever has happened since pickup, so nobody loses their papers.
async function documentsPage(env, site, fam, { pup = null, error, values, note } = {}, now = new Date()) {
  const pups = await papersFor(env, site.id, fam.familyId);
  if (!pups.length) return redirect('/family');
  const p = pups.find((x) => x.id === pup) ?? pups[0];
  const s = await getSettings(env, site.id);
  const body = documentsBody({
    p, pups, docs: await documentsOf(env, site.id, p, s.time_zone), born: (await pupOf(env, site.id, p))?.born_on, kennel: site.kennel_name || site.subdomain,
    today: localParts(now, s.time_zone).ymd, v: values, error,
  });
  return frame(site, 'Vet documents', `${noteBox(note)}${body}`, { fam, page: 'documents', mkp: true, status: error ? 400 : 200 });
}

async function vetPage(env, site, fam, { error, note } = {}, now = new Date()) {
  const { p, s } = await loadContext(env, site, fam);
  if (!p) return noPlacement(site, fam);
  const name = pupName(p);
  const [bookedDay, bookedTime] = (p.vet_booked_for ?? '').split('T');
  const proof = p.proof_file_id ? await getFile(env, site.id, p.proof_file_id) : null;
  const running = stage(p, now) !== 'before';
  if (proof && p.proof_uploaded_at) {
    const kennel = site.kennel_name || site.subdomain;
    const accepted = Boolean(p.proof_accepted_at);
    const seen = p.vet_booked_for ? `Seen ${esc(bookedWords(p.vet_booked_for))}${p.vet_clinic ? ` at ${esc(p.vet_clinic)}` : ''}. ` : p.vet_clinic ? `Seen at ${esc(p.vet_clinic)}. ` : '';
    if (isLook(site)) {
      const page = mk.vetDone({ accepted, kennel, name, seen, uploaded: formatAt(p.proof_uploaded_at, s.time_zone), proofId: proof.id, more: moreVet(kennel, (body, title) => mk.mkCard('file', title, body, { id: 'more' })) });
      return frame(site, 'Vet visit', `${noteBox(note)}${errorBox(error)}${page}`, { mkp: true, fam, tab: fam.vetTab ? '/family/vet' : null, page: 'vet', status: error ? 400 : 200 });
    }
    const done = `${noteBox(note)}${errorBox(error)}
  <section class="card c-sand vethead"><p class="eyebrow">The vet visit</p>
    <h1>${accepted ? `${esc(name)}'s vet visit is done` : 'Record uploaded: thank you'}</h1>
    <p>${seen}Record uploaded ${esc(formatAt(p.proof_uploaded_at, s.time_zone))}.</p>
    <p class="status ok">${ic('check')} ${accepted ? `Accepted by ${esc(kennel)}` : `${esc(kennel)} will check it`}</p>
    <p><a class="btn line small" href="/family/file/${esc(proof.id)}/view">${ic('file')} View the record</a></p>
  </section>
  ${moreVet(kennel, (body, title) => `<section class="card c-green" id="more"><h2>${hh('file')}${title}</h2>${body}</section>`)}
  ${accepted ? '' : `<details class="card c-paper" id="proof"><summary><b>Upload a different record</b></summary>
    <form method="post" action="/family/vet/proof" enctype="multipart/form-data" class="stack">
      <label>A photo or PDF, up to 10 MB<input type="file" name="file" accept="image/*,application/pdf" required></label>
      <button class="btn line">${ic('upload')} Upload</button>
    </form></details>`}`;
    return frame(site, 'Vet visit', done, { fam, tab: fam.vetTab ? '/family/vet' : null, page: 'vet', status: error ? 400 : 200 });
  }
  if (isLook(site)) {
    const due = running && p.vet_deadline_at;
    const page = mk.vet({
      p, name, kennel: site.kennel_name || site.subdomain, proof, day: bookedDay ?? '', time: bookedTime ?? '', proofNote: s.proof_note,
      uploaded: proof ? formatAt(p.proof_uploaded_at, s.time_zone) : '',
      h1: due ? `Due by ${esc(formatAt(p.vet_deadline_at, s.time_zone))}` : `Book ${esc(name)}'s first vet visit`,
      rule: `${esc(vetRuleText(s.vet_rule))}${due ? `: by ${deadlineLine(p.vet_deadline_at, s)}${Date.parse(p.vet_deadline_at) > now.getTime() ? `, ${esc(timeLeft(p.vet_deadline_at, now))} from now` : ''}.` : `. The clock starts when you take ${esc(name)} home.`}`,
    });
    return frame(site, 'Vet visit', `${noteBox(note)}${errorBox(error)}${page}`, { mkp: true, fam, tab: '/family/vet', status: error ? 400 : 200 });
  }
  const body = `${noteBox(note)}${errorBox(error)}
  <section class="card c-sand vethead"><p class="eyebrow">The vet visit</p>
    <h1>${running && p.vet_deadline_at ? `Due by ${esc(formatAt(p.vet_deadline_at, s.time_zone))}` : `Book ${esc(name)}'s first vet visit`}</h1>
    <p>${esc(vetRuleText(s.vet_rule))}${running && p.vet_deadline_at ? `: by ${deadlineLine(p.vet_deadline_at, s)}${Date.parse(p.vet_deadline_at) > now.getTime() ? `, ${esc(timeLeft(p.vet_deadline_at, now))} from now` : ''}.` : `. The clock starts when you take ${esc(name)} home.`}</p>
    ${s.proof_note ? `<p class="muted">What counts as proof: ${esc(s.proof_note)}</p>` : ''}
    <p class="muted small remind">${hh('info')}This page is a reminder. Your contract states the vet visit requirement.</p>
  </section>
  <section class="card c-paper" id="booked"><h2>${hh('calendar')}${p.vet_booked_at ? 'Your appointment' : 'I\'ve booked it'}</h2>
    <form method="post" action="/family/vet/booked" class="stack">
      <div class="two"><label>Day<input type="date" name="day" value="${esc(bookedDay ?? '')}" required></label><label>Time<input type="time" name="time" value="${esc(bookedTime ?? '')}"></label></div>
      <label>Clinic <span class="muted">(if you like)</span><input name="clinic" value="${esc(p.vet_clinic ?? '')}" maxlength="120"></label>
      <button class="btn ${p.vet_booked_at ? 'line' : 'solid'}">${p.vet_booked_at ? 'Save changes' : 'I\'ve booked it'}</button>
    </form></section>
  <section class="card c-green" id="proof"><h2>${hh('file')}Upload the vet's record</h2>
    ${proof ? `<p class="status ok">${ic('check')} Uploaded ${esc(formatAt(p.proof_uploaded_at, s.time_zone))}${p.proof_accepted_at ? `, accepted by ${esc(site.kennel_name || site.subdomain)}` : ''}. <a href="/family/file/${esc(proof.id)}/view">View it</a></p>` : ''}
    <form method="post" action="/family/vet/proof" enctype="multipart/form-data" class="stack">
      <label>A photo or PDF, up to 10 MB<input type="file" name="file" accept="image/*,application/pdf" required></label>
      <button class="btn ${proof ? 'line' : 'solid'}">${ic('upload')} ${proof ? 'Upload a new one' : 'Upload'}</button>
    </form></section>`;
  return frame(site, 'Vet visit', body, { fam, tab: '/family/vet', status: error ? 400 : 200 });
}

// What came home in the puppy's bag (portal/bag.js familyBag; the prototype's Records
// band): each item, its program's line and her button where it's tied to a program.
function bagBand(items, name, kennel, s) {
  const row = (x) => {
    const pr = x.program;
    return `<li><div><span class="badge">${ic(pr ? TYPE_ICON[pr.portal_type] ?? 'gift' : 'gift')}</span><span><b>${esc(x.name)}</b>${pr?.family_action ? `<span class="small muted">${esc(pr.family_action)}</span>` : ''}</span>
      ${pr ? `<a class="btn line small" href="/family/go/${esc(pr.id)}?from=bag">${esc(x.button || 'Get more')} ${ic('arrow')}</a>` : '<span></span>'}</div></li>`;
  };
  return `<section class="band" id="bag"><div class="between"><h2>${hh('gift')}What came home in ${esc(name)}'s bag</h2><span class="small muted">From ${esc(kennel)}</span></div>
    <ul class="hl bag">${items.map(row).join('')}</ul></section>${items.some((x) => x.program) ? disclosure(s) : ''}`;
}

async function documentsPost(env, site, fam, request, path) {
  let pup = null;
  let values;
  try {
    if (Number(request.headers.get('content-length') ?? 0) > MAX_UPLOAD_BYTES + 64 * 1024) throw new PortalError(TOO_BIG);
    const form = await request.formData();
    const get = (k) => String(form.get(k) ?? '');
    pup = get('pup');
    const p = (await papersFor(env, site.id, fam.familyId)).find((x) => x.id === pup);
    if (!p) return redirect('/family/documents');
    const back = `/family/documents?pup=${p.id}&note=`;
    if (path === '/family/documents/remove') { await removeDocument(env, site.id, p, get('doc')); return redirect(`${back}removed`); }
    values = Object.fromEntries(['type', 'on', 'title', 'clinic', 'note'].map((k) => [k, get(k)]));
    const files = form.getAll('file').filter((f) => typeof f !== 'string' && f.size);
    if (files.some((f) => f.size > MAX_FILE_BYTES)) throw new PortalError('One of those is over 10 MB. Try a photo of the page instead.');
    const s = await getSettings(env, site.id);
    const id = await addDocument(env, site.id, p, values, await Promise.all(files.map(async (f) => new Uint8Array(await f.arrayBuffer()))), s.time_zone);
    return redirect(`${back}added#d-${id}`);
  } catch (err) {
    if (err instanceof PortalError) return documentsPage(env, site, fam, { pup, error: err.message, values });
    throw err;
  }
}

// shot: one of the family's own shots open to change; error and v: what they sent.
async function recordsPage(env, site, fam, { shot, error, v } = {}) {
  const { p, s, pup, photos } = await loadContext(env, site, fam);
  if (!p) return noPlacement(site, fam);
  const name = pupName(p);
  const records = await healthRecords(env, site.id, p.id);
  const open = active(p);
  const edit = open && shot ? records.find((r) => r.id === shot && r.added_by === 'family') : null;
  const addShot = open ? shotsPart({ today: localParts(new Date(), s.time_zone).ymd, edit: edit && { ...edit, ...v }, v, error }) : '';
  const status = error ? 400 : 200;
  const bag = active(p) ? await familyBag(env, site.id, p) : [];
  const docs = await documentsOf(env, site.id, p, s.time_zone);
  const vetDocs = p.picked_up_at || docs.length ? latest(docs, pup?.born_on, site.kennel_name || site.subdomain, name) : null;
  const contract = p.contract_file_id ? await getFile(env, site.id, p.contract_file_id) : null;
  const row = (k, v) => (v ? `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>` : '');
  const reg = registrationWords(p, pup);
  if (isLook(site)) {
    const kennel = site.kennel_name || site.subdomain;
    const facts = [['Name', p.call_name && p.call_name !== p.puppy_name ? `${p.call_name} (${p.puppy_name} here)` : p.puppy_name], ['Litter', pup?.litter_name], ['Born', pup?.born_on ? formatDay(pup.born_on) : null],
      ['Sex', pup ? (pup.sex === 'female' ? 'Female' : 'Male') : null], ['Colour', pup?.color], ['Parents', [pup?.dam_call || pup?.dam_name, pup?.sire_call || pup?.sire_name].filter(Boolean).join(' × ') || null],
      ['Microchip', p.microchip], ['Registration', reg], ['Registration number', p.registration_no], [p.picked_up_at ? 'Came home' : 'Coming home', goHomeWords(p, s)]].filter(([, v]) => v);
    const page = mk.records({
      name, kennel, facts, records: records.map((r) => [formatDay(r.given_on), r.name, r.notes, recordKind(r), theirsLine(r, open)]), shotsPart: addShot, contractId: contract?.id, proofId: p.proof_file_id, potty: !s.potty_off, training: !s.training_off,
      vetDocs, bag: mk.bag(bag, name, kennel, disclosure(s)), photos, phone: s.her_phone || site.contact_phone, email: s.her_email || site.contact_email, v: vetOf(p, s), dialable,
    });
    return frame(site, 'Records', page, { mkp: true, fam, tab: '/family/records', status });
  }
  const body = `<section class="card c-sand mypup"><p class="eyebrow">${hh('paw')}My puppy</p><h1 class="script">${esc(name)}</h1>
    <dl class="facts">
      ${row('Name', p.call_name && p.call_name !== p.puppy_name ? `${p.call_name} (${p.puppy_name} here)` : p.puppy_name)}
      ${row('Litter', pup?.litter_name)}${row('Born', pup?.born_on ? formatDay(pup.born_on) : null)}
      ${row('Sex', pup ? (pup.sex === 'female' ? 'Female' : 'Male') : null)}${row('Colour', pup?.color)}
      ${row('Parents', [pup?.dam_call || pup?.dam_name, pup?.sire_call || pup?.sire_name].filter(Boolean).join(' × ') || null)}
      ${row('Microchip', p.microchip)}${row('Registration', reg)}${row('Registration number', p.registration_no)}
      ${row(p.picked_up_at ? 'Came home' : 'Coming home', goHomeWords(p, s))}
    </dl></section>
  <section class="card c-paper" id="shots"><h2>${hh('syringe')}Shots, tests and vet visits</h2>
    ${records.length ? `<table class="records"><thead><tr><th>Date</th><th>What</th><th>Kind</th></tr></thead><tbody>${records.map((r) => `<tr><td>${esc(formatDay(r.given_on))}</td><td>${esc(r.name)}${r.notes ? `<br><span class="muted small">${esc(r.notes)}</span>` : ''}${theirsLine(r, open)}</td><td>${esc(recordKind(r))}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">None recorded yet.</p>'}${addShot}</section>
  ${vetDocs ? `<section class="card c-sand" id="vet-documents"><h2>${hh('stethoscope')}Vet documents</h2>${vetDocs}</section>` : ''}
  <section class="card c-green"><h2>${hh('file')}Papers</h2><ul class="links">
    ${contract ? `<li><a href="/family/file/${esc(contract.id)}/view">${ic('file')} Your contract</a></li>` : '<li class="muted">Your contract will be here once it\'s added.</li>'}
    ${p.proof_file_id ? `<li><a href="/family/file/${esc(p.proof_file_id)}/view">${ic('stethoscope')} Vet visit record</a></li>` : ''}
    ${s.potty_off ? '' : `<li><a href="/family/potty">${ic('clock')} ${esc(name)}'s potty schedule</a></li>`}
    ${s.training_off ? '' : `<li><a href="/family/training">${ic('award')} Training ${esc(name)}</a></li>`}
  </ul></section>
  ${bag.length ? bagBand(bag, name, site.kennel_name || site.subdomain, s) : ''}
  ${contactsCard(site, s, p, name)}
  <section class="card c-green" id="photos"><h2>${hh('image')}Photos of ${esc(name)}</h2>
    ${photos.length ? `<ul class="gallery">${photos.map((ph) => `<li><a href="/family/photo/${esc(ph.id)}/view"><img src="/family/photo/${esc(ph.id)}?s=t" alt="${esc(ph.alt ?? '')}" loading="lazy"></a></li>`).join('')}</ul>` : '<p class="muted">Photos will appear here.</p>'}
    <p class="acts"><a class="btn line small" href="/family/photos#albums">Your own albums</a></p></section>`;
  return frame(site, 'Records', body, { fam, tab: '/family/records', status });
}

// The stay (plan 8.5): the countdown, every skill's progress, the updates newest first.
async function stayPage(env, site, fam, now = new Date()) {
  const { p, s } = await loadContext(env, site, fam);
  const stay = p && active(p) ? await stayContext(env, site, p, s, now) : null;
  if (!stay) return redirect('/family');
  const name = pupName(p);
  const kennel = site.kennel_name || site.subdomain;
  const days = daysUntil(p, s, now);
  const body = `<section class="band"><p class="eyebrow">${esc(stay.pe.name)}</p><h1>${esc(name)}'s stay</h1>
    <p>${stay.state === 'staying' ? `Week ${stay.week} of ${stay.total}. ` : stay.state === 'booked' ? `Starts ${esc(formatDay(stay.pe.starts_on))}. ` : ''}${days !== null && days > 0 ? `${esc(name)} comes home in ${days} day${days === 1 ? '' : 's'}${goHomeWords(p, s) ? `, ${esc(goHomeWords(p, s))}` : ''}.` : ''}</p></section>
    ${stay.progress.length ? `<section class="card c-green"><h2>Skills</h2>${skillsList(stay.progress)}</section>` : ''}
    ${stay.updates.length ? stay.updates.map((u, i) => updateCard(u, stay.skills, name, i % 2 ? 'c-green' : 'c-paper')).join('') : `<section class="card c-paper"><p class="muted">${esc(kennel)}'s first update will be here${stay.pe.starts_on ? ` in the stay's first week` : ''}.</p></section>`}
    <p class="small"><a class="go" href="/family/timeline">${esc(name)}'s timeline ${ic('arrow')}</a></p>`;
  return frame(site, 'Stay', body, { fam, tab: '/family/stay' });
}

// Every puppy of theirs, with her photos (a lost puppy's stay, under its name).
// Then the family's own albums (portal/albums.js).
async function photosPage(env, site, fam, { error, values, note } = {}) {
  const { results: ps } = await env.DB.prepare('SELECT id, puppy_id, puppy_name, call_name FROM portal_placements WHERE site_id = ? AND family_id = ? ORDER BY created_at DESC').bind(site.id, fam.familyId).all();
  const tones = ['c-paper', 'c-green', 'c-sand'];
  const parts = [];
  for (const p of ps) {
    const photos = await photosOf(env, site.id, p);
    parts.push(`<section class="card ${tones[parts.length % 3]}"><h2>${hh('paw')}Photos of ${esc(pupName(p))}</h2>${photos.length ? `<ul class="gallery">${photos.map((ph) => `<li><a href="/family/photo/${esc(ph.id)}/view"><img src="/family/photo/${esc(ph.id)}?s=t" alt="${esc(ph.alt ?? '')}" loading="lazy"></a></li>`).join('')}</ul>` : '<p class="muted">No photos yet.</p>'}</section>`);
  }
  const n = parts.length;
  const cards = albumCards(await albumsOf(env, site.id, fam.familyId, asker(fam)), site.kennel_name || site.subdomain, { error, v: values, tones: [tones[n % 3], tones[(n + 1) % 3]] });
  return frame(site, 'Photos', `${noteBox(note)}${parts.join('')}${cards}`, { fam, tab: '/family/photos', status: error ? 400 : 200 });
}

// Who an album is being read for: her, in "See their portal", gets only what they let her
// see, whatever address she types.
const asker = (fam) => (fam.viewing ? BREEDER : FAMILY);
const ALBUM_NOTES = { made: 'Your album is ready. Add its photos below.', saved: 'Saved.', added: 'Your photos are in.', moved: 'Moved.', removed: 'Removed.', deleted: 'The album is deleted.' };

// An album, or (photoId) one of its photos to change. Null when it isn't there for them.
async function albumPage(env, site, fam, id, photoId = null, { error, note } = {}) {
  const who = asker(fam);
  const kennel = site.kennel_name || site.subdomain;
  const a = await getAlbum(env, site.id, fam.familyId, id, who);
  const p = a && photoId ? await getAlbumPhoto(env, site.id, fam.familyId, photoId, who) : null;
  if (!a || (photoId && p?.album_id !== a.id)) return null;
  const body = p ? photoBody(a, p, await albumsOf(env, site.id, fam.familyId, who), kennel, { error }) : albumBody(a, await albumPhotos(env, site.id, fam.familyId, a.id, who), kennel, { error });
  return frame(site, p ? 'Your photo' : a.name, `${noteBox(note)}${body}`, { fam, tab: '/family/photos', status: error ? 400 : 200 });
}

// Everything a family changes about their albums. A photo is added by the page's script
// (public/_kp/f/portal.js), one a request, and answered in JSON.
async function albumsPost(env, site, fam, request, path) {
  const m = path.match(/^\/family\/albums(?:\/([0-9a-f-]{36})(?:\/(photos|name|sees|delete)|\/photo\/([0-9a-f-]{36})\/(caption|cover|move|remove)))?$/);
  if (!m) return new Response('Not found', { status: 404 });
  const [, id, act, photoId, change] = m;
  const args = [env, site.id, fam.familyId];
  let values = {};
  try {
    if (Number(request.headers.get('content-length') ?? 0) > MAX_ADD_BYTES) throw new PortalError('That photo is too big. Try a screenshot of it.');
    const form = await request.formData();
    const get = (k) => String(form.get(k) ?? '');
    if (act === 'photos') {
      const [full, thumb] = await Promise.all(['full', 'thumb'].map(async (k) => { const f = form.get(k); return f && typeof f !== 'string' ? new Uint8Array(await f.arrayBuffer()) : new Uint8Array(); }));
      return Response.json({ id: await addAlbumPhoto(...args, id, { full, thumb }) }, { headers: { 'cache-control': 'no-store' } });
    }
    values = { name: get('name'), sees: get('sees') };
    if (!id) return redirect(`/family/albums/${await createAlbum(...args, values)}?note=made`);
    if (act === 'name') await renameAlbum(...args, id, values.name);
    if (act === 'sees') await setBreederSees(...args, id, values.sees);
    if (act === 'delete') { await deleteAlbum(...args, id); return redirect('/family/photos?note=deleted#albums'); }
    if (change) {
      await changePhoto(...args, id, photoId, change, get('value'));
      if (change === 'move' || change === 'remove') return redirect(`/family/albums/${id}?note=${change === 'move' ? 'moved' : 'removed'}#photos`);
      return redirect(`/family/albums/${id}/photo/${photoId}?note=saved`);
    }
    return redirect(`/family/albums/${id}?note=saved`);
  } catch (err) {
    if (!(err instanceof PortalError)) throw err;
    if (act === 'photos') return Response.json({ message: err.message }, { status: 400, headers: { 'cache-control': 'no-store' } });
    return (id && await albumPage(env, site, fam, id, photoId, { error: err.message })) || photosPage(env, site, fam, { error: err.message, values: id ? {} : values });
  }
}

// Resources (docs/plans/portal-resources-potty.md section 1): her links and PDFs, under
// her headings, a card each, colours taking turns (portal.css, Card colours). Built from
// the prototype's highlight rows (.hl): a ringed icon, the title, her note, Open.
async function resourcesPage(env, site, fam) {
  const kennel = site.kennel_name || site.subdomain;
  const groups = grouped(await shownResources(env, site.id));
  const row = (r) => {
    const href = r.kind === 'file' ? `/family/resource/${esc(r.id)}/view` : r.product_id ? `/family/go/${esc(r.product_id)}?from=resources` : esc(r.url);
    const ext = r.kind === 'link' && !r.product_id ? ' target="_blank" rel="noopener noreferrer"' : '';
    return `<li><div><span class="badge">${ic(r.kind === 'file' ? 'file' : 'link')}</span><div><b>${esc(r.title)}</b>${r.note ? `<span class="small muted">${esc(r.note)}</span><br>` : ''}
      <a class="go" href="${href}"${ext}>${r.kind === 'file' ? 'Open the PDF' : 'Open'} ${ic('arrow')}</a></div></div></li>`;
  };
  const body = groups.length
    ? `<section class="card c-paper"><h1>Resources</h1><p class="muted">From ${esc(kennel)}, for you and your puppy.</p></section>${groups.map(([h, list], i) => `<section class="card ${i % 2 ? 'c-paper' : 'c-green'}">${h ? `<h2>${hh('link')}${esc(h)}</h2>` : ''}<ul class="hl">${list.map(row).join('')}</ul></section>`).join('')}`
    : `<section class="card"><h1>Resources</h1><p class="muted">${esc(kennel)} hasn't added any yet.</p></section>`;
  return frame(site, 'Resources', body, { fam, page: 'resources', mkp: true });
}

// The potty schedule (plan portal-resources-potty.md section 2): three answers make it,
// then the day's trips for the puppy's age (portal/potty.js), worked out on every visit,
// and her guide under it. Built from the prototype's numbered steps (the answers) and the
// timeline's dated rows (.task, the time in the day block). Hers to switch off.
async function pottyPage(env, site, fam, { error, values } = {}, now = new Date()) {
  const s = await getSettings(env, site.id);
  const p = await placementFor(env, site.id, fam.familyId);
  if (s.potty_off || !p) return redirect('/family');
  const pup = await pupOf(env, site.id, p);
  const name = pupName(p);
  const kennel = site.kennel_name || site.subdomain;
  const weeks = Math.max(8, weeksOld(pup?.born_on, localParts(now, s.time_zone).ymd) ?? 8);
  const lim = limitsLine(weeks);
  const mine = values ?? await getPotty(env, site.id, p.id);
  const made = !values && mine;
  const v = mine ?? POTTY_DEFAULTS;
  const meals = [...v.meals, '', '', '', ''].slice(0, 4);
  const time = (n, val, label, req = true) => `<input type="time" name="${n}" value="${esc(val ?? '')}" aria-label="${esc(label)}"${req ? ' required' : ''}>`;
  const answers = `<form method="post" action="/family/potty" class="stack"><ol class="numsteps">
      <li><span class="num">1</span><div><h3>When is the first person up?</h3>${time('wake', v.wake, 'First person up')}</div></li>
      <li><span class="num">2</span><div><h3>When does ${esc(name)} eat?</h3><p>Two to four meals.</p><div class="two">${meals.map((m, i) => time('meals', m, `Meal ${i + 1}`, i < 2)).join('')}</div></div></li>
      <li><span class="num">3</span><div><h3>Bedtime</h3>${time('bed', v.bed, 'Bedtime')}</div></li>
    </ol><button class="btn solid">${made ? 'Save the times' : `Make ${esc(name)}'s schedule`}</button></form>`;
  const parts = [`${errorBox(error)}<section class="card c-green"><h1>${esc(name)}'s potty schedule</h1>
    <p>At ${weeks} weeks, ${esc(name)} needs to go out at least every <b>${lim.day}</b> while awake, and can hold it about <b>${lim.night}</b> at night. This schedule grows with ${esc(name)}.</p></section>`];
  if (made) {
    // A run of breaks between two fixed trips reads as one row: "Potty breaks", its times.
    const rows = [];
    for (const x of pottySchedule(mine, weeks)) {
      const last = rows.at(-1);
      if (x.kind === 'between' && last?.kind === 'between') last.times.push(x.at);
      else rows.push({ ...x, times: [x.at] });
    }
    const list = (ts) => (ts.length > 1 ? `${ts.slice(0, -1).join(', ')} and ${ts.at(-1)}` : ts[0]);
    parts.push(`<section class="card c-paper" id="schedule"><h2>${hh('clock')}Today's trips outside</h2><ul class="tasks">${rows.map((x) => {
      const [t, ap] = clock(x.at).split(' ');
      const many = x.times.length > 1;
      return `<li class="task"><span class="d"><b>${esc(t)}</b>${esc(ap)}</span><div><h3>${many ? 'Potty breaks' : esc(x.what)}</h3><p class="small muted">${many ? `${esc(list(x.times.map((y) => clock(y))))}. ` : ''}${esc(x.why)}</p></div></li>`;
    }).join('')}</ul>
      <p class="small"><b>Also:</b> after every nap, after play, and after a big drink.</p></section>
      <section class="card c-green"><details><summary>Change the times</summary>${answers}</details>
      <form method="post" action="/family/potty/remove"><button class="btn text small">Start over</button></form></section>`);
  } else {
    parts.push(`<section class="card c-paper"><h2>${hh('clock')}Make ${esc(name)}'s schedule</h2><p>Three answers, and you'll have a schedule made for ${esc(name)}'s age.</p>${answers}</section>`);
  }
  if (!s.potty_guide_off) parts.push(`<section class="card ${made ? 'c-paper' : 'c-green'}" id="guide"><h2>${hh('book')}The potty guide</h2>${guideHtml(guideText(s), { name, kennel }, ic('paw'))}</section>`);
  return frame(site, 'Potty schedule', parts.join(''), { fam, page: 'potty', mkp: true, status: error ? 400 : 200 });
}

// Training (portal/training.js): the AKC's age-based timeline, the puppy's stage first and
// open, or its S.T.A.R. Puppy checklist; each skill opens to its steps. Read-only.
async function trainingPage(env, site, fam, url, now = new Date()) {
  const s = await getSettings(env, site.id);
  const p = await placementFor(env, site.id, fam.familyId);
  if (s.training_off || !p) return redirect('/family');
  const pup = await pupOf(env, site.id, p);
  const name = pupName(p);
  const weeks = weeksOld(pup?.born_on, localParts(now, s.time_zone).ymd);
  const track = trackOf(url.searchParams.get('track'));
  const prog = programOf(track);
  const fill = (x) => esc(x).replace(/\bthe puppy\b/g, esc(name));
  const tabs = TRACKS.map((id) => `<a class="btn ${id === track ? 'solid' : 'line'} small" href="/family/training${id === TRACKS[0] ? '' : `?track=${id}`}"${id === track ? ' aria-current="page"' : ''}>${id === 'akc_timeline' ? 'By age' : 'S.T.A.R. Puppy'}</a>`).join(' ');
  const skill = (x) => `<li class="task"><span class="d">${ic('award')}</span><div><details><summary><b>${esc(x.title)}</b></summary>
      <p class="small">${fill(x.summary)}</p><ol class="small">${x.steps.map((st) => `<li>${fill(st)}</li>`).join('')}</ol></details></div></li>`;
  const body = `<section class="card c-green"><h1>Training ${esc(name)}</h1>
      <p>${track === 'akc_timeline' ? `What to teach ${esc(name)}, stage by stage${weeks !== null ? `, from where ${esc(name)} is now (${weeks} weeks)` : ''}.` : `The skills of the AKC's S.T.A.R. Puppy class, to work through before ${esc(name)} turns one.`} Tap a skill for its steps.</p>
      <div class="acts">${tabs}</div><p class="small muted">From the <a href="${esc(prog.official_url)}" target="_blank" rel="noopener noreferrer">${esc(prog.name)}</a>.</p></section>
    ${sections(track, weeks).map((g, i) => `<section class="card ${i % 2 ? 'c-green' : 'c-paper'}"><h2>${hh('award')}${esc(g.label)}</h2>${g.open && track === 'akc_timeline' ? `<p class="small muted">Where ${esc(name)} is now.</p>` : ''}${g.note ? `<p class="small">${fill(g.note)}</p>` : ''}<ul class="tasks">${g.skills.map(skill).join('')}</ul></section>`).join('')}
`;
  return frame(site, 'Training', body, { fam, page: 'training', mkp: true });
}

// Messages with her, from pickup on (plan 2); before that, the status page.
async function messagesPage(env, site, fam, { error, draft = '' } = {}) {
  const kennel = site.kennel_name || site.subdomain;
  const s = await getSettings(env, site.id);
  if (!(await messagesOpen(env, site.id, fam.familyId))) {
    const statusUrl = /^https:\/\//i.test(fam.statusUrl ?? '') ? fam.statusUrl : null;
    const email = s.her_email || site.contact_email;
    return frame(site, 'Messages', `<section class="card"><h1>Messages</h1>
      <p>Until your puppy comes home, ${statusUrl ? `message ${esc(kennel)} from your status page.` : `contact ${esc(kennel)} directly.`} Messages here open on pickup day.</p>
      ${statusUrl ? `<p><a class="btn solid" href="${STATUS_PATH}">Message ${esc(kennel)} ${ic('arrow')}</a></p>` : email ? `<p><a class="btn line" href="mailto:${esc(email)}">${ic('mail')} Email ${esc(kennel)}</a></p>` : ''}</section>`, { fam, status: error ? 400 : 200 });
  }
  const list = await thread(env, site.id, fam.familyId);
  if (!fam.viewing) await markRead(env, site.id, fam.familyId, 'breeder');
  const body = `${errorBox(error)}<section class="card" id="messages"><h1>Messages with ${esc(kennel)}</h1>
    ${list.length ? `<ol class="thread">${list.map((m) => `<li class="${m.sender === 'family' ? 'mine' : 'theirs'}"><p class="small muted">${m.sender === 'family' ? 'You' : esc(kennel)} · ${esc(formatAt(m.sent_at, s.time_zone, { weekday: false }))}</p>${m.body.split(/\n{2,}/).map((x) => `<p>${esc(x).replace(/\n/g, '<br>')}</p>`).join('')}</li>`).join('')}</ol>` : `<p class="muted">Questions about your puppy go to ${esc(kennel)} here. You'll get an email when they answer.</p>`}
    <form method="post" action="/family/messages" class="stack"><label>Your message<textarea name="body" rows="4" maxlength="${MAX_MESSAGE}" required>${esc(draft)}</textarea></label><button class="btn solid">Send</button></form>
    <p class="small muted">For an emergency, call your vet.</p></section>`;
  return frame(site, 'Messages', body, { fam, status: error ? 400 : 200 });
}

async function accountPage(env, site, fam, { error } = {}) {
  const emails = await familyEmails(env, fam.familyId);
  const kennel = site.kennel_name || site.subdomain;
  return frame(site, 'Account', `<section class="card"><h1>${esc(fam.name)}</h1>
    <h2>Email addresses</h2><ul class="links">${emails.map((e) => `<li>${esc(e.email)}</li>`).join('')}</ul>
    <p class="muted small">Any of these can sign in. To add or change one, ask ${esc(kennel)}.</p>
    <p class="muted small">Vet visit reminders always go to every address: they're part of your contract.</p>
    <form method="post" action="/family/signout"><button class="btn line">Sign out</button></form></section>
    ${errorBox(error)}<details class="card"><summary><b>Delete our account</b></summary>
    <p>This deletes your sign-in, email addresses, messages and photo albums here, now and for good. ${esc(kennel)} keeps the record of your puppy's sale, vet visit, contract and vet documents, as your contract needs. Save a copy of any documents or photos you want first.</p>
    <form method="post" action="/family/account/delete" class="stack"><label>Type <strong>delete</strong> to confirm<input name="confirm" autocomplete="off" required></label><button class="btn line">Delete our account</button></form></details>`, { fam, status: error ? 400 : 200 });
}

// ---------- seeing their portal (plan family-view.md) ----------

// The band at the top of every page while she's viewing: whose portal, read-only,
// Refresh and Stop viewing. Her wording (manage/wording.js, familyview.*).
function viewBand(fam, path, refused) {
  const say = fam.say;
  return `<div class="note" role="status"><p><b>${esc(say('familyview.band', { family: fam.name }))}</b></p>${refused ? `<p>${esc(say('familyview.nochange'))}</p>` : ''}
  <form method="post" action="/family/view/exit" class="two"><a class="btn line" href="${esc(path)}">${esc(say('familyview.refresh'))}</a><button class="btn line">${esc(say('familyview.stop'))}</button></form></div>`;
}

// Her portal with the sample family (portal/sample.js): the band says so, and moves
// the day she's seeing it from, after the prototype's "Today is" bar: three days in
// one tap, then a day or a week either way. Plain links (her view refuses every
// post), to /family/sample.
function sampleBand(fam, path, refused) {
  const say = fam.say;
  const { day, born } = fam.sampleRows;
  const days = say.n('familyview.sample_count', Math.abs(day));
  const when = day < 0 ? say('familyview.sample_before', { days }) : day === 0 ? say('familyview.sample_goday') : say('familyview.sample_after', { days });
  const back = encodeURIComponent(path);
  const to = (d) => `/family/sample?d=${d}&amp;back=${back}`;
  const nudge = (n, key) => { const d = Math.min(SAMPLE_DAYS.max, Math.max(SAMPLE_DAYS.min, day + n)); return `<a class="btn line" href="${to(d)}">${esc(say(key))}</a>`; };
  const preset = (d, key) => `<a class="btn ${d === day ? 'solid' : 'line'}" href="${to(d)}"${d === day ? ' aria-current="true"' : ''}>${esc(say(key))}</a>`;
  return `<div class="note" role="status"><p><b>${esc(say('familyview.sample_band'))}</b></p>
  ${refused ? `<p>${esc(say('familyview.sample_nochange'))}</p>` : ''}<p>${esc(say('familyview.sample_now', { when, born: formatDay(born) }))}</p>
  <p>${preset(SAMPLE_PRESETS[0], 'familyview.sample_week_before')} ${preset(SAMPLE_PRESETS[1], 'familyview.sample_day_after')} ${preset(SAMPLE_PRESETS[2], 'familyview.sample_month_after')}</p>
  <p class="two">${nudge(-1, 'familyview.sample_day_earlier')}${nudge(1, 'familyview.sample_day_later')}</p>
  <p class="two">${nudge(-7, 'familyview.sample_week_earlier')}${nudge(7, 'familyview.sample_week_later')}</p>
  <form method="post" action="/family/view/exit"><button class="btn line">${esc(say('familyview.stop'))}</button></form></div>`;
}

// Where a refused tap goes back to: the portal page it was sent from.
function viewBack(request, url) {
  try {
    const from = new URL(request.headers.get('referer') ?? '');
    if (from.origin === url.origin && isPortalPath(from.pathname) && !from.pathname.startsWith('/family/view')) return from.pathname;
  } catch { /* no referer */ }
  return '/family';
}

// When viewing stops, or a link no longer works: a page saying so, the cookie
// cleared, and the way back to her Site Manager.
async function viewEnded(env, site, why, familyId = null) {
  const say = sayer({ every: await everyWording(env), site: siteWording(await loadBuild(env, site.id)) }, { kennel: site.kennel_name || site.subdomain });
  const tail = familyId?.startsWith('/') ? familyId : familyId ? `/f/${encodeURIComponent(familyId)}` : '';
  const back = `https://manage.${env.ROOT_DOMAIN}/s/${encodeURIComponent(site.subdomain)}/portal${tail}`;
  const title = why === 'sample_stopped' ? 'familyview.sample_ended_title' : 'familyview.ended_title';
  const res = frame(site, say(title), `<section class="card narrow"><h1>${esc(say(title))}</h1>
  <p>${esc(say(`familyview.${why}`))}</p>
  <p><a class="btn line" href="${esc(back)}">${esc(say('familyview.back'))}</a></p></section>`, { status: why.endsWith('stopped') ? 200 : 403 });
  res.headers.append('set-cookie', viewCookie('', 0));
  return res;
}

// "Open your status page" and every other link to it: signed in on the way (plan 3.4).
const STATUS_PATH = '/family/status-page';

// ---------- routes ----------

function sameOrigin(request, url) {
  const origin = request.headers.get('origin');
  if (origin) return origin === url.origin;
  const s = request.headers.get('sec-fetch-site');
  return s === 'same-origin' || s === 'none';
}

// A family whose session slid gets its cookie again with the answer (review finding 02-5).
export async function servePortal(request, env, ctx, subdomain, opts) {
  const slid = {};
  return withCookie(await portalRoutes(request, env, ctx, subdomain, opts, slid), slid.cookie);
}

async function portalRoutes(request, env, ctx, subdomain, { onDomain = false } = {}, slid = {}) {
  const url = new URL(request.url);
  if (!(await schemaReady(env.DB))) return htmlPage('Back soon', '<h1>Back soon</h1><p>Please try again in a few minutes.</p>', { status: 503, headers: { 'retry-after': '300' } });
  const site = await env.DB.prepare(`SELECT s.id, s.subdomain, s.kennel_name, s.status, s.portal_on, s.contact_phone, s.contact_email, s.logo_photo_id, s.monogram, s.breed, d.hostname AS domain
    FROM sites s LEFT JOIN custom_domains d ON d.site_id = s.id AND d.status = 'active' WHERE s.subdomain = ?`).bind(subdomain).first();
  if (!site || !site.portal_on || site.status === 'closed' || site.status === 'suspended') return htmlPage('Not found', '<h1>Not found</h1><p>There is no page at this address.</p>', { status: 404 });
  if (site.domain && !onDomain && env.ALLOW_HOST_OVERRIDE !== '1') {
    return new Response(null, { status: 301, headers: { location: `https://${site.domain}${url.pathname}${url.search}`, 'cache-control': 'no-store' } });
  }
  const path = url.pathname.replace(/\/+$/, '') || '/family';
  const post = request.method === 'POST';
  if (!post && request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { allow: 'GET, HEAD, POST' } });
  if (post && !sameOrigin(request, url)) return new Response('Forbidden', { status: 403 });
  // Her chosen look (portal/looks.js), for the pages; photos and files don't need it.
  if (!/^\/family\/(photo|album-photo|media|file|go|handbook\/photo)\//.test(path)) site.portalLook = lookOf(await env.DB.prepare('SELECT look FROM portal_settings WHERE site_id = ?').bind(site.id).first());

  // Seeing their portal (plan family-view.md): her view link, once, to a view cookie
  // that wins over a family session in the same browser while it lasts.
  if (path === '/family/view' && !post) {
    const value = await redeemViewLink(env, site.id, url.searchParams.get('t'));
    if (value) return redirect('/family', { 'set-cookie': viewCookie(value) });
    return viewEnded(env, site, 'used');
  }
  const view = await currentView(env, request, site);
  if (path === '/family/view/exit' && post) {
    // The preview goes back to the Portal tab, and its day goes with it.
    if (view?.sample) {
      const res = await viewEnded(env, site, 'sample_stopped', '/setup');
      res.headers.append('set-cookie', sampleCookie('', 0));
      return res;
    }
    return viewEnded(env, site, 'stopped', view?.familyId);
  }
  if (view?.stale) return viewEnded(env, site, 'expired');
  // Read-only: no write of any kind (sign-in too), back to the page she was on, with a note.
  if (view && post) return redirect(`${viewBack(request, url)}?viewing=nochange`);
  // The sample preview's day (portal/sample.js), then back to the page she was on.
  if (path === '/family/sample' && !post) {
    if (!view?.sample) return redirect('/family');
    const day = sampleDayOf(url.searchParams.get('d')) ?? SAMPLE_DAYS.start;
    const back = url.searchParams.get('back') ?? '';
    const to = /^\/family(\/[a-z0-9/-]*)?$/.test(back) && !back.startsWith('/family/view') && !back.startsWith('/family/sample') ? back : '/family';
    return redirect(to, { 'set-cookie': sampleCookie(day) });
  }

  try {
    if (path === '/family/signin' && post) {
      const form = await request.formData();
      const { email } = await startFamilySignIn(env, request, site, form.get('email'));
      return codePage(site, { email });
    }
    if (path === '/family/signin/verify' && post) {
      const form = await request.formData();
      try {
        return redirect('/family', { 'set-cookie': await verifyFamilySignIn(env, site, form.get('email'), form.get('code')) });
      } catch (err) {
        if (err instanceof AuthError) return codePage(site, { email: String(form.get('email') ?? ''), error: err.message });
        throw err;
      }
    }
  } catch (err) {
    if (err instanceof AuthError) return signInPage(site, { error: err.message });
    throw err;
  }
  // The status page's one tap (plan 3.4): a link KennelOS signed, once, for 10 minutes.
  if (path === '/family/handoff') {
    const familyId = await redeemHandoff(env, site, url.searchParams.get('t'));
    if (familyId) return redirect('/family', { 'set-cookie': await startSession(env, site.id, familyId) });
    return signInPage(site, { note: 'That link has been used or has expired. Sign in with your email instead, or open the portal again from your status page.' });
  }
  if (path === '/family/welcome') {
    const cookie = await acceptInvite(env, site, url.searchParams.get('t'));
    if (cookie) return redirect('/family', { 'set-cookie': cookie });
    return signInPage(site, { note: 'That sign-in link has been used or has expired. Sign in with your email instead.' });
  }

  if (view) view.say = sayer({ every: await everyWording(env), site: siteWording(await loadBuild(env, site.id)) }, { kennel: site.kennel_name || site.subdomain });
  // Her sample preview: the made-up family stands in from here on, on this request only.
  if (view?.sample) {
    const names = { family: view.say('familyview.sample_family'), pup: view.say('familyview.sample_pup'), litter: view.say('familyview.sample_litter') };
    view.sampleRows = await sampleRows(env.DB, site, await getSettings(env, site.id), sampleDay(request), { names });
    view.name = names.family;
    env = { ...env, DB: sampleDb(env.DB, view.sampleRows) };
  }
  const fam = view ?? await currentFamily(env, request, site);
  if (path === '/family/signout' && post) {
    if (fam) await signOutFamily(env, fam);
    return redirect('/family', { 'set-cookie': familyCookie('', 0) });
  }
  if (!fam) return path === '/family' ? signInPage(site) : redirect('/family');
  if (!view) slid.cookie = fam.cookie;
  const current = asFamilySees(await placementFor(env, site.id, fam.familyId));
  fam.loss = isLoss(current);
  fam.stay = Boolean(!fam.loss && current && active(current) && !current.picked_up_at && await stayFor(env, site.id, current.id));
  fam.vetDone = Boolean(!fam.loss && current && vetDone(current));
  // The Vet visit tab: until 24 hours (the site's timing rule) past the deadline, gone
  // early once a record is in (vet.js vetTabShown). Home keeps a line asking for the
  // record after that.
  fam.vetTab = !current || vetTabShown(current, new Date(), current.vet_deadline_at ? (await getSettings(env, site.id)).timing : undefined);
  fam.handbook = !fam.loss && (await shownChapters(env, site.id)).length > 0;
  // On Messages itself they're read as the page shows them.
  fam.unread = fam.loss || path === '/family/messages' ? 0 : await unreadFrom(env, site.id, fam.familyId, 'breeder');
  if (fam.viewing) fam.band = fam.sample ? sampleBand(fam, path, url.searchParams.get('viewing') === 'nochange') : viewBand(fam, path, url.searchParams.get('viewing') === 'nochange');

  if (!post) {
    // Her view never signs anyone in as the family: their plain link instead.
    if (path === STATUS_PATH) {
      const to = fam.viewing ? (/^https:\/\//i.test(fam.statusUrl ?? '') ? fam.statusUrl : null) : await statusPageLink(env, site, fam.familyId);
      if (!to) return redirect('/family');
      return new Response(null, { status: 303, headers: { location: to, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
    }
    if (path === '/family') return homePage(env, site, fam);
    if (path === '/family/vet') return vetPage(env, site, fam, { note: url.searchParams.get('note') === 'booked' ? 'Saved. Thank you!' : url.searchParams.get('note') === 'uploaded' ? 'Uploaded. Thank you!' : null });
    if (path === '/family/documents') return documentsPage(env, site, fam, { pup: url.searchParams.get('pup'), note: { added: 'Added.', removed: 'Removed.' }[url.searchParams.get('note')] });
    if (path === '/family/records') return recordsPage(env, site, fam, { shot: url.searchParams.get('shot') });
    if (fam.loss && ['/family/timeline', '/family/vet', '/family/records', '/family/messages', '/family/handbook', '/family/resources', '/family/potty', '/family/training'].includes(path)) return redirect('/family');
    if (path === '/family/timeline') {
      const added = url.searchParams.get('added');
      return timelinePage(env, site, fam, { offer: { id: added ?? url.searchParams.get('shots'), added: Boolean(added) } });
    }
    if (path === '/family/handbook') return handbookPage(env, site, fam, url);
    const hp = path.match(/^\/family\/handbook\/photo\/([0-9a-f-]{36})$/);
    if (hp) return handbookPhoto(env, site, fam, hp[1]);
    const albumNote = ALBUM_NOTES[url.searchParams.get('note')];
    if (path === '/family/photos') return photosPage(env, site, fam, { note: albumNote });
    const al = path.match(/^\/family\/albums\/([0-9a-f-]{36})(?:\/photo\/([0-9a-f-]{36}))?$/);
    const alPage = al && await albumPage(env, site, fam, al[1], al[2], { note: albumNote });
    if (alPage) return alPage;
    const ap = path.match(/^\/family\/album-photo\/([0-9a-f-]{36})(\/view)?$/);
    if (ap) {
      const photo = await getAlbumPhoto(env, site.id, fam.familyId, ap[1], asker(fam));
      if (!ap[2]) return albumPhotoResponse(env, request, photo, url.searchParams.get('s') === 't', asker(fam));
      if (photo) return viewerPage({ title: photo.caption || photo.album, back: `/family/albums/${photo.album_id}`, words: { ...FAMILY_WORDS, failed: 'This photo won\'t show here right now. Try again in a minute.' }, items: [{ src: `/family/album-photo/${photo.id}`, type: photo.type }] });
    }
    if (path === '/family/stay') return stayPage(env, site, fam);
    const mm = path.match(/^\/family\/media\/([0-9a-f-]{36})$/);
    if (mm) return mediaResponse(env, await mediaFor(env, site.id, fam.familyId, mm[1]));
    if (path === '/family/messages') return messagesPage(env, site, fam);
    if (path === '/family/resources') return resourcesPage(env, site, fam);
    if (path === '/family/potty') return pottyPage(env, site, fam);
    if (path === '/family/training') return trainingPage(env, site, fam, url);
    const rf = path.match(/^\/family\/resource\/([0-9a-f-]{36})$/);
    const rv = path.match(/^\/family\/resource\/([0-9a-f-]{36})\/view$/);
    const res = rv && (await shownResources(env, site.id)).find((x) => x.id === rv[1] && x.kind === 'file');
    if (res) return viewerPage({ title: res.title, back: '/family/resources', items: [{ src: `/family/resource/${res.id}`, type: res.type }] });
    if (rf) return resourceFile(env, site.id, rf[1], { family: true });
    if (path === '/family/account') return accountPage(env, site, fam);
    // A file or photo on a page with Back (portal/viewer.js).
    const vw = path.match(/^\/family\/(file|photo|media)\/([0-9a-f-]{36})\/view$/);
    if (vw) { const res = vw[1] === 'file' ? await viewFile(env, site, fam, vw[2]) : viewPhoto(vw[2], vw[1]); if (res) return res; }
    let m = path.match(/^\/family\/photo\/([0-9a-f-]{36})$/);
    if (m) return servePhoto(env, site, fam, m[1], url.searchParams.get('s') === 't');
    m = path.match(/^\/family\/file\/([0-9a-f-]{36})$/);
    if (m) return serveFile(env, site, fam, m[1]);
    m = path.match(/^\/family\/go\/([\w-]{1,64})$/);
    if (m) return goToProgram(env, site, fam, m[1], url.searchParams.get('from'));
    return frame(site, 'Not found', '<section class="card"><p>There\'s nothing here.</p><p><a href="/family">Home</a></p></section>', { status: 404, fam });
  }

  if (path === '/family/messages') {
    const form = await request.formData();
    try {
      await familyWrites(env, site, fam, form.get('body'));
    } catch (err) {
      if (err instanceof PortalError) return messagesPage(env, site, fam, { error: err.message, draft: String(form.get('body') ?? '') });
      throw err;
    }
    return redirect('/family/messages#messages');
  }
  if (path === '/family/account/delete') {
    const form = await request.formData();
    if (String(form.get('confirm') ?? '').trim().toLowerCase() !== 'delete') return accountPage(env, site, fam, { error: 'Type delete to confirm.' });
    await eraseFamily(env, site.id, fam.familyId, 'family');
    return new Response(frame(site, 'Account deleted', `<section class="card narrow"><h1>Your account is deleted</h1><p>Your sign-in, addresses, messages and photo albums are gone. ${esc(site.kennel_name || site.subdomain)} keeps the record of your puppy's sale, contract and vet documents. Thank you for being a ${esc(site.kennel_name || site.subdomain)} family.</p></section>`).body, { status: 200, headers: { ...HEADERS, 'set-cookie': familyCookie('', 0) } });
  }
  if (path === '/family/documents' || path === '/family/documents/remove') return documentsPost(env, site, fam, request, path);
  if (path === '/family/albums' || path.startsWith('/family/albums/')) return albumsPost(env, site, fam, request, path);
  const p = current;
  if (!p) return redirect('/family');
  // Their potty schedule's answers, changed or removed.
  if (path === '/family/potty' || path === '/family/potty/remove') {
    if (fam.loss) return redirect('/family');
    const form = await request.formData();
    const values = { wake: String(form.get('wake') ?? ''), bed: String(form.get('bed') ?? ''), meals: form.getAll('meals').map(String) };
    try {
      if (path === '/family/potty/remove') await removePotty(env, site.id, p.id);
      else await savePotty(env, site.id, p.id, values);
    } catch (err) {
      if (err instanceof PortalError) return pottyPage(env, site, fam, { error: err.message, values: { ...values, meals: values.meals.filter(Boolean) } });
      throw err;
    }
    return redirect(path === '/family/potty' ? '/family/potty#schedule' : '/family/potty');
  }
  // Their own shots and deworming: added from Records or a timeline task, changed, removed.
  const sm = path.match(/^\/family\/shots(?:\/(change|remove))?$/);
  if (sm) {
    if (fam.loss || !active(p)) return redirect('/family');
    const form = await request.formData();
    const get = (k) => String(form.get(k) ?? '');
    const today = localParts(new Date(), (await getSettings(env, site.id)).time_zone).ymd;
    const v = { given_on: get('given_on'), notes: get('notes'), ...(sm[1] ? { type: get('type'), name: get('name') } : { shots: form.getAll('shots').map(String), other: get('other'), medicine: get('medicine') }) };
    const task = !sm[1] && get('task');
    try {
      if (sm[1] === 'remove') await removeShot(env, site.id, p.id, get('id'));
      else if (sm[1]) await changeShot(env, site.id, p.id, get('id'), v, today);
      else await addShots(env, site.id, p.id, v, today);
      return redirect(task ? `/family/timeline?added=${encodeURIComponent(task)}#t-${encodeURIComponent(task)}` : '/family/records#shots');
    } catch (err) {
      if (!(err instanceof PortalError)) throw err;
      return task ? timelinePage(env, site, fam, { offer: { id: task, v, error: err.message } }) : recordsPage(env, site, fam, { shot: sm[1] ? get('id') : null, error: err.message, v: sm[1] === 'remove' ? {} : v });
    }
  }
  // Ticks and "I've done this": back to the page they came from.
  if (path === '/family/step' || path === '/family/program') {
    const form = await request.formData();
    const back = { home: '/family', timeline: '/family/timeline' }[String(form.get('back'))] ?? '/family';
    try {
      if (!active(p)) throw new PortalError('Nothing to tick now.');
      if (path === '/family/step') {
        const kind = String(form.get('kind'));
        if (kind !== 'checklist' && kind !== 'task') throw new PortalError('Unknown list.');
        const id = String(form.get('id') ?? '');
        const done = form.get('done') === '1';
        const step = await setDone(env, site.id, p, kind, id, done, 'family');
        if (done && kind === 'task' && isShotTask(step)) return redirect(`/family/timeline?shots=${encodeURIComponent(id)}#t-${encodeURIComponent(id)}`);
        return redirect(`${back}${kind === 'checklist' ? '#checklist' : `#t-${encodeURIComponent(String(form.get('id') ?? ''))}`}`);
      }
      await setProgramStatus(env, site.id, p, String(form.get('product') ?? ''), 'done', 'family');
      return redirect(back);
    } catch (err) {
      if (err instanceof PortalError) return timelinePage(env, site, fam, { error: err.message });
      throw err;
    }
  }
  try {
    if (path === '/family/vet/booked') {
      const form = await request.formData();
      await recordVetBooking(env, site.id, p.id, { day: form.get('day'), time: form.get('time'), clinic: form.get('clinic') });
      return redirect('/family/vet?note=booked');
    }
    if (path === '/family/vet/proof') {
      if (Number(request.headers.get('content-length') ?? 0) > MAX_FILE_BYTES + 64 * 1024) throw new PortalError('That file is over 10 MB. Try a photo of the page instead.');
      const form = await request.formData();
      const file = form.get('file');
      if (!file || typeof file === 'string') throw new PortalError('Choose a file.');
      await saveFile(env, site.id, p.id, { kind: 'proof', bytes: new Uint8Array(await file.arrayBuffer()), name: file.name, by: 'family' });
      return redirect('/family/vet?note=uploaded');
    }
  } catch (err) {
    if (err instanceof PortalError) return vetPage(env, site, fam, { error: err.message });
    throw err;
  }
  return new Response('Not found', { status: 404 });
}
