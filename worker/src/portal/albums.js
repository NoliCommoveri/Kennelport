// Families' photo albums (docs/plans/portal-family-uploads.md section 3): their own
// photos, in albums they name, and for each album whether the breeder can see it, No to
// start. The family's pages are family/albums.js; hers, admin/albums.js.
//
// The rule that matters most: an album they haven't let her see never reaches her. It's
// kept here, where albums are read, and not only by the pages: every read says who is
// asking (FAMILY or BREEDER), and for the breeder the album's own switch is part of the
// query. "See their portal" (view.js) reads as BREEDER. Nothing about an album is written
// to portal_history, so there's nothing there to hide when one is turned off.
import { PortalError, sniff } from './store.js';
import { dropCameraData } from './camera.js';
import { checkPhoto, PhotoError, MAX_PHOTO_BYTES, MAX_THUMB_BYTES } from '../photos.js';

export const FAMILY = 'family';
export const BREEDER = 'breeder';
export const MAX_ALBUMS = 30;
export const MAX_ALBUM_PHOTOS = 500;
export const MAX_ADD_BYTES = MAX_PHOTO_BYTES + MAX_THUMB_BYTES + 64 * 1024;
const NO_ALBUM = 'That album isn\'t here any more.';
const NO_PHOTO = 'That photo isn\'t here any more.';
const FULL = `Your albums are full: they hold up to ${MAX_ALBUM_PHOTOS} photos. Remove some you don't need first.`;

const line = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max) || null;
const now = () => new Date().toISOString();

// What the asker may see, for a query with the album as `a`. No asker given is a mistake
// in the code, never "everything".
function seenBy(who) {
  if (who === FAMILY) return '';
  if (who === BREEDER) return " AND a.breeder_sees = 1 AND EXISTS (SELECT 1 FROM portal_families af WHERE af.id = a.family_id AND af.status = 'active' AND af.deleted_at IS NULL)";
  throw new Error('Albums: say who is asking.');
}

const NEWEST = 'ORDER BY p.added_at DESC, p.rowid DESC';
const ALBUM = `SELECT a.*, (SELECT COUNT(*) FROM portal_album_photos p WHERE p.album_id = a.id) AS n,
  COALESCE((SELECT p.id FROM portal_album_photos p WHERE p.id = a.cover_id AND p.album_id = a.id), (SELECT p.id FROM portal_album_photos p WHERE p.album_id = a.id ${NEWEST} LIMIT 1)) AS cover
  FROM portal_albums a WHERE a.site_id = ? AND a.family_id = ?`;

export async function albumsOf(env, siteId, familyId, who) {
  return (await env.DB.prepare(`${ALBUM}${seenBy(who)} ORDER BY a.created_at DESC, a.rowid DESC`).bind(siteId, familyId).all()).results;
}

export async function getAlbum(env, siteId, familyId, id, who) {
  return env.DB.prepare(`${ALBUM}${seenBy(who)} AND a.id = ?`).bind(siteId, familyId, id).first();
}

const PHOTO = 'SELECT p.*, a.name AS album FROM portal_album_photos p JOIN portal_albums a ON a.id = p.album_id WHERE p.site_id = ? AND p.family_id = ? AND a.family_id = p.family_id';

export async function albumPhotos(env, siteId, familyId, albumId, who) {
  return (await env.DB.prepare(`${PHOTO}${seenBy(who)} AND p.album_id = ? ${NEWEST}`).bind(siteId, familyId, albumId).all()).results;
}

export async function getAlbumPhoto(env, siteId, familyId, id, who) {
  return env.DB.prepare(`${PHOTO}${seenBy(who)} AND p.id = ?`).bind(siteId, familyId, id).first();
}

// A photo's file. The family's browser may keep it but asks again every time, so nothing
// shows from what a browser kept once it's gone or turned off; hers keeps nothing.
export async function albumPhotoResponse(env, request, photo, thumb, who) {
  if (!photo) return notFound();
  const tag = `"${photo.id}${thumb ? '-t' : ''}"`;
  const headers = {
    'content-type': photo.type, 'content-disposition': `inline; filename="photo-${photo.added_at.slice(0, 10)}-${photo.id.slice(0, 4)}.${photo.type === 'image/webp' ? 'webp' : 'jpg'}"`,
    'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'",
    ...(who === FAMILY ? { 'cache-control': 'private, no-cache', etag: tag } : { 'cache-control': 'private, no-store', vary: '*' }),
  };
  if (who === FAMILY && request.headers.get('if-none-match')?.replace(/^W\//, '') === tag) return new Response(null, { status: 304, headers });
  const obj = await env.FILES.get(thumb ? photo.thumb_key : photo.r2_key);
  return obj ? new Response(obj.body, { headers }) : notFound();
}
const notFound = () => new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });

// ---------- the family's changes ----------

const albumName = (v) => { const name = line(v, 60); if (!name) throw new PortalError('Give the album a name.'); return name; };
async function theirs(env, siteId, familyId, id) {
  const a = await getAlbum(env, siteId, familyId, id, FAMILY);
  if (!a) throw new PortalError(NO_ALBUM);
  return a;
}

export async function createAlbum(env, siteId, familyId, { name, sees }) {
  const id = crypto.randomUUID();
  const t = now();
  const on = sees === '1';
  const r = await env.DB.prepare(`INSERT INTO portal_albums (id, site_id, family_id, name, breeder_sees, seen_from, created_at, updated_at)
    SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM portal_albums WHERE site_id = ? AND family_id = ?) < ?`)
    .bind(id, siteId, familyId, albumName(name), on ? 1 : 0, on ? t : null, t, t, siteId, familyId, MAX_ALBUMS).run();
  if (!r.meta.changes) throw new PortalError(`You can have up to ${MAX_ALBUMS} albums. Delete one you don't need first.`);
  return id;
}

export async function renameAlbum(env, siteId, familyId, id, name) {
  await theirs(env, siteId, familyId, id);
  await env.DB.prepare('UPDATE portal_albums SET name = ?, updated_at = ? WHERE id = ? AND family_id = ?').bind(albumName(name), now(), id, familyId).run();
}

// Whether the breeder sees it. Only a clear Yes turns it on; anything else is No.
export async function setBreederSees(env, siteId, familyId, id, sees) {
  await theirs(env, siteId, familyId, id);
  const t = now();
  await (sees === '1'
    ? env.DB.prepare('UPDATE portal_albums SET breeder_sees = 1, seen_from = ?, updated_at = ? WHERE id = ? AND family_id = ? AND breeder_sees = 0').bind(t, t, id, familyId)
    : env.DB.prepare('UPDATE portal_albums SET breeder_sees = 0, seen_from = NULL, updated_at = ? WHERE id = ? AND family_id = ?').bind(t, id, familyId)).run();
}

export async function deleteAlbum(env, siteId, familyId, id) {
  await theirs(env, siteId, familyId, id);
  const { results } = await env.DB.prepare('SELECT r2_key, thumb_key FROM portal_album_photos WHERE album_id = ? AND family_id = ?').bind(id, familyId).all();
  await dropFiles(env, results.flatMap((p) => [p.r2_key, p.thumb_key]));
  await env.DB.batch([
    env.DB.prepare('DELETE FROM portal_album_photos WHERE album_id = ? AND family_id = ?').bind(id, familyId),
    env.DB.prepare('DELETE FROM portal_albums WHERE id = ? AND family_id = ?').bind(id, familyId),
  ]);
}

// One picture's bytes, checked and without the camera's data. The browser has already
// made it smaller (public/_kp/f/portal.js); nothing here trusts that.
function picture(raw, maxBytes) {
  if (raw.length > maxBytes) throw new PortalError('That photo is too big. Try a screenshot of it.');
  const type = sniff(raw);
  const bytes = type === 'image/jpeg' || type === 'image/webp' ? dropCameraData(raw, type) : null;
  const unread = 'That photo couldn\'t be read. Try a screenshot of it, or a different one.';
  if (!bytes) throw new PortalError(unread);
  try {
    const { width, height } = checkPhoto(bytes, { maxBytes });
    return { bytes, type, width, height, size: bytes.length };
  } catch (err) {
    if (err instanceof PhotoError) throw new PortalError(unread);
    throw err;
  }
}

export async function addAlbumPhoto(env, siteId, familyId, albumId, { full, thumb }) {
  await theirs(env, siteId, familyId, albumId);
  const f = picture(full, MAX_PHOTO_BYTES);
  const t = picture(thumb, MAX_THUMB_BYTES);
  if (f.type !== t.type) throw new PortalError('That photo couldn\'t be added. Try again.');
  const room = 'SELECT COUNT(*) FROM portal_album_photos WHERE site_id = ? AND family_id = ?';
  if (await env.DB.prepare(`SELECT (${room}) AS n`).bind(siteId, familyId).first('n') >= MAX_ALBUM_PHOTOS) throw new PortalError(FULL);
  const id = crypto.randomUUID();
  const key = `sites/${siteId}/portal/family/${familyId}/${id}`;
  try {
    await env.FILES.put(key, f.bytes, { httpMetadata: { contentType: f.type } });
    await env.FILES.put(`${key}.t`, t.bytes, { httpMetadata: { contentType: t.type } });
    // Checked again as it goes in: the album may have gone, or another phone filled the room.
    const r = await env.DB.prepare(`INSERT INTO portal_album_photos (id, site_id, album_id, family_id, r2_key, thumb_key, type, bytes, width, height, added_at)
      SELECT ?, ?, a.id, a.family_id, ?, ?, ?, ?, ?, ?, ? FROM portal_albums a WHERE a.id = ? AND a.family_id = ? AND (${room}) < ?`)
      .bind(id, siteId, key, `${key}.t`, f.type, f.size + t.size, f.width, f.height, now(), albumId, familyId, siteId, familyId, MAX_ALBUM_PHOTOS).run();
    if (!r.meta.changes) throw new PortalError((await getAlbum(env, siteId, familyId, albumId, FAMILY)) ? FULL : NO_ALBUM);
  } catch (err) {
    await dropFiles(env, [key, `${key}.t`]);
    throw err;
  }
  return id;
}

// A caption, the cover, another album, or gone.
export async function changePhoto(env, siteId, familyId, albumId, id, act, value) {
  const p = await getAlbumPhoto(env, siteId, familyId, id, FAMILY);
  if (!p || p.album_id !== albumId) throw new PortalError(NO_PHOTO);
  if (act === 'caption') await env.DB.prepare('UPDATE portal_album_photos SET caption = ? WHERE id = ? AND family_id = ?').bind(line(value, 200), id, familyId).run();
  if (act === 'cover') await env.DB.prepare('UPDATE portal_albums SET cover_id = ?, updated_at = ? WHERE id = ? AND family_id = ?').bind(id, now(), albumId, familyId).run();
  if (act === 'move') {
    await theirs(env, siteId, familyId, String(value ?? ''));
    await env.DB.prepare('UPDATE portal_album_photos SET album_id = ?, added_at = ? WHERE id = ? AND family_id = ?').bind(value, now(), id, familyId).run();
  }
  if (act === 'remove') {
    await dropFiles(env, [p.r2_key, p.thumb_key]);
    await env.DB.prepare('DELETE FROM portal_album_photos WHERE id = ? AND family_id = ?').bind(id, familyId).run();
  }
}

// ---------- the family itself moved or gone ----------

// R2 deletes at most 1,000 files a call.
export async function dropFiles(env, keys) {
  for (let i = 0; i < keys.length; i += 1000) await env.FILES.delete(keys.slice(i, i + 1000));
}

export async function familyAlbumFiles(env, siteId, familyId) {
  return (await env.DB.prepare('SELECT r2_key, thumb_key FROM portal_album_photos WHERE site_id = ? AND family_id = ?').bind(siteId, familyId).all()).results.flatMap((p) => [p.r2_key, p.thumb_key]);
}

export const albumDeletes = (env, familyId) => ['portal_album_photos', 'portal_albums'].map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE family_id = ?`).bind(familyId));

// ---------- hers ----------

// Recent activity: photos she can see now, a line a family a day. A photo already there
// when the album was turned on counts from then.
export async function newAlbumPhotos(env, siteId, since) {
  return (await env.DB.prepare(`SELECT family_id, name, COUNT(*) AS n, MAX(at) AS at FROM (
      SELECT f.id AS family_id, f.name, MAX(p.added_at, COALESCE(a.seen_from, p.added_at)) AS at FROM portal_album_photos p
        JOIN portal_albums a ON a.id = p.album_id JOIN portal_families f ON f.id = a.family_id WHERE a.site_id = ?${seenBy(BREEDER)})
    WHERE at > ? GROUP BY family_id, substr(at, 1, 10) ORDER BY at DESC LIMIT 15`).bind(siteId, since).all()).results;
}
