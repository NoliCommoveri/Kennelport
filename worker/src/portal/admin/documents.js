// Her side of the vet documents (portal/documents.js): the card on a family's screen, and
// any file or photo there on a page with Back (portal/viewer.js). Wording: pdocs.*,
// docview.*.
import { escapeHtml as esc } from '../../lib/html.js';
import { defaultSay } from '../../manage/wording.js';
import { formatDay } from '../vet.js';
import { pupOf } from '../pups.js';
import { papersFor, documentsOf, pagesOf, markSeen, ageOn, DOC_TYPES, FIRST_VISIT } from '../documents.js';
import { viewerPage } from '../viewer.js';
import { pupName } from './parts.js';

const TYPES = [FIRST_VISIT, ...Object.keys(DOC_TYPES)];

export const docLink = (site, id) => `/s/${esc(site.subdomain)}/portal/file/${esc(id)}/view`;

export async function documentsCard(env, site, familyId, currentId, tz, url, say = defaultSay) {
  const t = (k, v) => esc(say(k, v));
  const here = `/s/${esc(site.subdomain)}/portal/f/${esc(familyId)}`;
  const pups = [];
  for (const p of await papersFor(env, site.id, familyId)) pups.push({ p, docs: await documentsOf(env, site.id, p, tz, { all: true }), born: (await pupOf(env, site.id, p))?.born_on });
  if (!pups.length) return '';
  const types = TYPES.filter((k) => pups.some((x) => x.docs.some((d) => d.type === k)));
  const only = types.includes(url.searchParams.get('docs')) ? url.searchParams.get('docs') : null;
  const row = (d, born, p) => {
    const age = ageOn(born, d.on);
    const type = say(`pdocs.type.${d.type}`);
    const facts = [d.title && d.title !== type ? type : null, age ? say.n(`pdocs.age.${age.unit}`, age.n) : null, d.clinic, d.pages.length > 1 ? say('pdocs.pages', { n: d.pages.length }) : null].filter(Boolean);
    return `<li><span class="grow"><a class="rowlink" href="${docLink(site, d.pages[0])}"><b>${esc(d.title || type)}</b></a>${d.isNew ? ` <span class="st next">${t('pdocs.new')}</span>` : ''}<br>
      <span class="small muted">${esc([`${formatDay(d.on)}, ${d.on.slice(0, 4)}`, ...facts].join(' · '))}</span>${d.note ? `<br><span class="small">${esc(d.note)}</span>` : ''}
      ${p.id === currentId ? `<br><a class="small" href="${here}?doc=${esc(d.id)}#records">${t('pdocs.to_records')}</a>` : ''}</span></li>`;
  };
  const list = ({ p, docs, born }) => {
    const shown = only ? docs.filter((d) => d.type === only) : docs;
    return `${pups.length > 1 ? `<h3>${esc(pupName(p))}</h3>` : ''}${shown.length ? `<ul class="list">${shown.map((d) => row(d, born, p)).join('')}</ul>` : `<p class="muted">${t('pdocs.none')}</p>`}`;
  };
  return `<section class="card" id="documents"><h2>${t('pdocs.title')}</h2><p class="hint">${t('pdocs.hint')}</p>
    ${types.length > 1 ? `<nav class="filters" aria-label="${t('pdocs.filter')}">${[null, ...types].map((k) => `<a href="${here}${k ? `?docs=${k}` : ''}#documents"${k === only ? ' aria-current="page"' : ''}>${t(k ? `pdocs.type.${k}` : 'pdocs.all')}</a>`).join('')}</nav>` : ''}
    ${pups.map(list).join('')}</section>`;
}

// Add to health records: her form's values, from the document she chose. She saves it.
export async function recordFrom(env, site, p, tz, id) {
  const d = id && (await documentsOf(env, site.id, p, tz, { all: true })).find((x) => x.id === id);
  if (!d) return null;
  return { type: d.type === 'vaccine' ? 'vaccine' : d.type === 'vet_visit' || d.first ? 'vet_visit' : 'other', given_on: d.on, name: d.title || '', notes: d.clinic || '' };
}

const words = (say) => Object.fromEntries(['back', 'save', 'page', 'opening', 'failed'].map((k) => [k, say(`docview.${k}`)]));

export async function viewDocument(env, site, file, say = defaultSay) {
  await markSeen(env, site.id, file);
  const f = await env.DB.prepare("SELECT f.id FROM portal_placements p JOIN portal_families f ON f.id = p.family_id WHERE p.id = ? AND p.site_id = ? AND f.status = 'active' AND f.deleted_at IS NULL").bind(file.placement_id, site.id).first('id');
  const home = `/s/${site.subdomain}/portal`;
  return viewerPage({
    title: file.title || say(file.kind === 'contract' ? 'docview.contract' : 'docview.record'), back: f ? `${home}/f/${f}${file.kind === 'contract' ? '' : '#documents'}` : home, manage: true, words: words(say),
    items: (await pagesOf(env, site.id, file)).map((x) => ({ src: `${home}/file/${x.id}`, type: x.type })),
  });
}

// A resource's PDF, or a puppy's photo from the family's screen, the same way.
export const viewOne = ({ title, src, type, back }, say = defaultSay) => viewerPage({ title, back, manage: true, words: words(say), items: [{ src, type }] });
