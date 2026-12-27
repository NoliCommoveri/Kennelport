// Her side of the families' albums (portal/albums.js): only the albums a family lets her
// see, to look at. With none there's no card, and nothing says there might be more.
// Every read here is as BREEDER. Wording: palbums.*, docview.*.
//
// Each of these answers says vary: * (unkept): the Site Manager's app keeps the last copy
// of a screen to open offline (public/_kp/m/sw.js), and a browser refuses to keep one
// that says so. Without it an album turned off could still open with no signal.
import { escapeHtml as esc } from '../../lib/html.js';
import { defaultSay } from '../../manage/wording.js';
import { BREEDER, albumsOf, getAlbum, albumPhotos, getAlbumPhoto, albumPhotoResponse } from '../albums.js';
import { viewOne } from './documents.js';

export const unkept = (res) => { res.headers.set('vary', '*'); return res; };

export async function albumsCard(env, site, familyId, say = defaultSay) {
  const albums = await albumsOf(env, site.id, familyId, BREEDER);
  if (!albums.length) return '';
  const base = `/s/${esc(site.subdomain)}/portal/f/${esc(familyId)}`;
  return `<section class="card" id="albums"><h2>${esc(say('palbums.title'))}</h2><p class="hint">${esc(say('palbums.hint'))}</p>
    <div class="ph-list">${albums.map((a) => `<div>${a.cover ? `<a href="${base}/album/${esc(a.id)}"><img src="${base}/album-photo/${esc(a.cover)}?s=t" alt="" loading="lazy"></a>` : ''}
      <a class="rowlink" href="${base}/album/${esc(a.id)}"><b>${esc(a.name)}</b></a><br><span class="small muted">${esc(say.n('palbums.count', a.n))}</span></div>`).join('')}</div></section>`;
}

// /album/<id>, /album-photo/<id> (the file, ?s=t its small one) and /album-photo/<id>/view.
// Null for anything she can't see, the same as for one that was never there.
export async function albumRoute(env, request, site, family, action, { url, page, home, say = defaultSay }) {
  const m = action?.match(/^(album|album-photo)\/([0-9a-f-]{36})(\/view)?$/);
  if (!m) return undefined;
  const base = `${home}/f/${family.id}`;
  if (m[1] === 'album') {
    const a = !m[3] && await getAlbum(env, site.id, family.id, m[2], BREEDER);
    if (!a) return null;
    const photos = await albumPhotos(env, site.id, family.id, a.id, BREEDER);
    return unkept(page(a.name, `<span class="eyebrow">${esc(family.name)}</span><h1>${esc(a.name)}</h1>
      <section class="card"><p class="hint">${esc(say('palbums.hint'))}</p>${photos.length ? `<div class="ph-list">${photos.map((p) => `<div><a href="${esc(base)}/album-photo/${esc(p.id)}/view"><img src="${esc(base)}/album-photo/${esc(p.id)}?s=t" alt="${esc(p.caption || say('portalphotos.photo'))}" loading="lazy"></a>${p.caption ? `<span class="small">${esc(p.caption)}</span>` : ''}</div>`).join('')}</div>` : `<p class="muted">${esc(say('palbums.none'))}</p>`}</section>`, { back: `${base}#albums`, backLabel: family.name }));
  }
  const p = await getAlbumPhoto(env, site.id, family.id, m[2], BREEDER);
  if (!m[3]) return albumPhotoResponse(env, request, p, url.searchParams.get('s') === 't', BREEDER);
  return p ? unkept(viewOne({ title: p.caption || p.album, src: `${base}/album-photo/${p.id}`, type: p.type, back: `${base}/album/${p.album_id}` }, say)) : null;
}
