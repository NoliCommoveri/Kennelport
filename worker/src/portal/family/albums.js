// A family's own albums (portal/albums.js): the cards on Photos, an album's page, and the
// page for one photo's caption, cover, album and removal. From the prototype's famPhotos
// (its gallery and photo tiles); the forms have no prototype screen and are built from the
// portal's cards and forms.
//
// None of these say how many albums or photos a family has in all, or that there are
// none: "See their portal" draws them too, without the albums she isn't shown.
import { escapeHtml as esc } from '../../lib/html.js';
import { ic } from './icons.js';

const hh = (icon) => `<span class="hico" aria-hidden="true">${ic(icon)}</span>`;
const count = (n) => `${n} photo${n === 1 ? '' : 's'}`;
const pill = (a, kennel) => (a.breeder_sees ? `<span class="st ok">${esc(kennel)} can see</span>` : '<span class="st">Just you</span>');
const src = (id) => `/family/album-photo/${esc(id)}`;
const errorBox = (msg) => (msg ? `<p class="error" role="alert">${esc(msg)}</p>` : '');
const rule = (kennel) => `${kennel} sees an album only if you say so, and you can change that any time.`;

// The two cards on Photos. `tones`: their colours, unlike the card above them.
export function albumCards(albums, kennel, { error, v = {}, tones = ['c-green', 'c-paper'] } = {}) {
  const tile = (a) => `<li><a class="album" href="/family/albums/${esc(a.id)}"><span class="ph">${a.cover ? `<img src="${src(a.cover)}?s=t" alt="" loading="lazy">` : ic('image')}</span><b>${esc(a.name)}</b><span class="small muted">${count(a.n)}</span>${pill(a, kennel)}</a></li>`;
  const yes = v.sees === '1';
  return `<section class="card ${tones[0]}" id="albums"><h2>${hh('image')}Your albums</h2>
    <p>A place for your own photos. ${esc(rule(kennel))}</p>
    ${albums.length ? `<ul class="albums">${albums.map(tile).join('')}</ul>` : ''}
    <p class="small muted">Keep your own copy of the photos that matter most.</p></section>
  <details class="card ${tones[1]}" id="new-album"${error || !albums.length ? ' open' : ''}><summary><b>New album</b></summary>${errorBox(error)}
    <form method="post" action="/family/albums" class="stack"><label>Its name<input name="name" value="${esc(v.name ?? '')}" maxlength="60" required placeholder="First summer"></label>
      <fieldset class="yesno"><legend>Can ${esc(kennel)} see this album?</legend><label><input type="radio" name="sees" value="0"${yes ? '' : ' checked'}> No</label><label><input type="radio" name="sees" value="1"${yes ? ' checked' : ''}> Yes</label></fieldset>
      <button class="btn solid">Make the album</button></form></details>`;
}

export function albumBody(a, photos, kennel, { error } = {}) {
  const here = `/family/albums/${esc(a.id)}`;
  const k = esc(kennel);
  const item = (p, i) => `<li><a href="${src(p.id)}/view"><img src="${src(p.id)}?s=t" alt="${esc(p.caption || `Photo ${i + 1}`)}" loading="lazy"></a>${p.caption ? `<p class="small">${esc(p.caption)}</p>` : ''}<a class="edit small" href="${here}/photo/${esc(p.id)}" aria-label="Edit ${esc(p.caption || `photo ${i + 1}`)}">Edit</a></li>`;
  return `${errorBox(error)}<section class="card c-sand"><p class="eyebrow">Your album</p><h1>${esc(a.name)}</h1>
    <p class="albumline"><span class="small muted">${count(a.n)}</span>${pill(a, kennel)}</p>
    <p><a class="btn line small" href="/family/photos#albums">All your albums</a></p></section>
  <section class="card c-green" id="add"><h2>${hh('upload')}Add photos</h2>
    <label>Choose as many as you like<input type="file" accept="image/*" multiple data-album-add="${here}/photos"></label>
    <p class="small" role="status" data-album-say></p><noscript><p class="small">To add photos, open this page in Safari or Chrome.</p></noscript></section>
  <section class="card c-paper" id="photos"><h2>${hh('image')}Photos</h2>${photos.length ? `<ul class="gallery mine">${photos.map(item).join('')}</ul>` : '<p class="muted">The photos you add show here.</p>'}</section>
  <section class="card c-sand" id="who"><h2>${hh('user')}Who can see it</h2>
    <form method="post" action="${here}/sees" class="stack">${a.breeder_sees
      ? `<p><b>${k} can see this album</b>: its photos and captions, and any you add later.</p><p><button class="btn solid" name="sees" value="0">Hide it from ${k}</button></p>`
      : `<p><b>Just you.</b> ${k} can't see this album. If you let them, they see its photos and captions, and any you add later, until you hide it again.</p><p><button class="btn line" name="sees" value="1">Let ${k} see it</button></p>`}</form></section>
  <section class="card c-green" id="name"><h2>${hh('tag')}Change its name</h2>
    <form method="post" action="${here}/name" class="stack"><label>Its name<input name="name" value="${esc(a.name)}" maxlength="60" required></label><p><button class="btn line">Save the name</button></p></form>
    <details class="docrm"><summary class="small">Delete this album</summary><form method="post" action="${here}/delete"><p class="small">This deletes the album and every photo in it, for good. Save a copy of any you want first.</p><button class="btn line small">Delete ${esc(a.name)}</button></form></details></section>`;
}

// One photo: its caption, then where it goes.
export function photoBody(a, p, albums, kennel, { error } = {}) {
  const here = `/family/albums/${esc(a.id)}/photo/${esc(p.id)}`;
  const others = albums.filter((x) => x.id !== a.id);
  return `${errorBox(error)}<section class="card c-paper"><p><a class="btn line small" href="/family/albums/${esc(a.id)}#photos">Back to ${esc(a.name)}</a></p>
    <h1>${esc(p.caption || 'Your photo')}</h1>
    <a class="onephoto" href="${src(p.id)}/view"><img src="${src(p.id)}" alt="${esc(p.caption || 'Your photo')}" width="${p.width}" height="${p.height}"></a>
    <form method="post" action="${here}/caption" class="stack"><label>Caption<input name="value" value="${esc(p.caption ?? '')}" maxlength="200" placeholder="First day at the lake"></label><p><button class="btn solid">Save the caption</button></p></form></section>
  <section class="card c-green"><h2>${hh('image')}In ${esc(a.name)}</h2>
    ${a.cover === p.id ? '<p>This photo is the album\'s cover.</p>' : `<form method="post" action="${here}/cover"><p><button class="btn line">Make it the cover</button></p></form>`}
    ${others.length ? `<form method="post" action="${here}/move" class="stack"><label>Move it to<select name="value" required><option value="">Choose an album…</option>${others.map((x) => `<option value="${esc(x.id)}">${esc(x.name)} (${x.breeder_sees ? `${esc(kennel)} can see` : 'just you'})</option>`).join('')}</select></label><p><button class="btn line">Move it</button></p></form>` : ''}
    <details class="docrm"><summary class="small">Remove this photo</summary><form method="post" action="${here}/remove"><p class="small">This deletes it for good.</p><button class="btn line small">Remove the photo</button></form></details></section>`;
}
