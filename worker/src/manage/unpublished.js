// What her home screen (manage/index.js siteHome) says about her website itself:
//
// - unpublished(): everything Publish would send, wherever it came from (her own
//   edits, KennelOS, the owner's build), for the one notice about it. Worked out from
//   the draft against the live site each time, never stored, so it goes by itself once
//   she publishes (here or from KennelOS) or undoes the edit. One Publish sends the
//   whole draft, so there is only ever one.
// - needsPhotos(): the dogs and litters on her site with no photo yet, for Needs you.
//   Also worked out each time, so it goes once a photo is added.
import { escapeHtml as esc } from '../lib/html.js';
import { draftChanges } from '../publish.js';
import { defaultSay } from './wording.js';

const LISTED = 3;

// → { first, list } with something to publish, else null. `first`: never published.
export async function unpublished(env, site, say = defaultSay) {
  // The demo is never published (kennelos/demo.js).
  if (site.demo_step != null) return null;
  const row = await env.DB.prepare('SELECT draft_changed_at, published_snapshot_id FROM sites WHERE id = ?').bind(site.id).first();
  // The mark only says something was touched, and draftChanges clears it when nothing
  // on the site moved. Its date isn't compared with the publish's: an edit saved while
  // a publish was running would be missed.
  if (!row?.draft_changed_at) return null;
  const list = await draftChanges(env, site.id, say);
  return list.length ? { first: !row.published_snapshot_id, list } : null;
}

export const changesLine = (u, say) => (u.first ? say('home.changes.first') : say.n('home.changes', u.list.length));

// The first few changes under that line, as Publish words them.
export function changesList(u, say) {
  if (u.first) return '';
  const more = u.list.length - LISTED;
  return `<ul class="changes small">${u.list.slice(0, LISTED).map((c) => `<li><span>${esc(c.text)}</span></li>`).join('')}${more > 0 ? `<li><span class="muted">${esc(say('home.changes.more', { n: more }))}</span></li>` : ''}</ul>`;
}

// Needs you: one line for dogs, one for litters, each { href, label, note, icon }.
// Only what's on her site and hers: not another kennel's (outside), not a retired or
// remembered dog, and a litter only once it's born. A litter's photo is any tagged
// with it or one of its puppies, a puppy's own, or an album of it.
export async function needsPhotos(env, siteId, say = defaultSay) {
  const live = (id) => `EXISTS (SELECT 1 FROM photos ph WHERE ph.id = ${id} AND ph.site_id = ?1 AND ph.removed_at IS NULL)`;
  const [dogs, litters] = (await env.DB.batch([
    env.DB.prepare(`SELECT d.id, d.call_name AS name FROM dogs d
      WHERE d.site_id = ?1 AND d.show_on_site = 1 AND d.hidden_by_kennelos = 0 AND d.outside = 0 AND d.status = 'active' AND NOT ${live('d.photo_id')}
      ORDER BY d.sort, d.call_name`).bind(siteId),
    env.DB.prepare(`SELECT l.id, l.name FROM litters l
      WHERE l.site_id = ?1 AND l.show_on_site = 1 AND l.hidden_by_kennelos = 0 AND l.outside = 0 AND l.stage = 'current'
        AND NOT EXISTS (SELECT 1 FROM photo_tags t WHERE t.site_id = ?1 AND ${live('t.photo_id')}
          AND (t.subject = 'litter:' || l.id OR t.subject IN (SELECT 'puppy:' || p.id FROM puppies p WHERE p.litter_id = l.id)))
        AND NOT EXISTS (SELECT 1 FROM puppies p WHERE p.litter_id = l.id AND ${live('p.photo_id')})
        AND NOT EXISTS (SELECT 1 FROM albums a, json_each(a.photos) j WHERE a.site_id = ?1 AND a.litter_id = l.id AND ${live('j.value')})
      ORDER BY l.sort, l.name`).bind(siteId),
  ])).map((r) => r.results);
  const line = (rows, path, key) => {
    if (!rows.length) return [];
    const names = rows.slice(0, LISTED).map((r) => r.name).join(', ');
    return [{
      href: rows.length === 1 ? `${path}/${rows[0].id}` : path, icon: 'camera', label: say.n(key, rows.length),
      note: rows.length > LISTED ? say('home.needs.photos.more', { names, n: rows.length - LISTED }) : names,
    }];
  };
  return [...line(dogs, '/dogs', 'home.needs.dog_photos'), ...line(litters, '/litters', 'home.needs.litter_photos')];
}
