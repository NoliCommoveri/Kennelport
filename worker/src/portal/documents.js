// Vet documents (docs/plans/portal-family-uploads.md section 2): any vet paper a family
// adds, for as long as they like, on the puppy it's for. The breeder sees every one, and
// the family's page says so (family/documents.js; hers is admin/documents.js).
//
// A document is one or more portal_files rows sharing a doc_id, a page each. The first
// visit's record keeps its own path (store.js saveFile, declineProof): it alone answers
// the contract. A document here never touches the deadline, the reminders or the
// acceptance, unless the family says it is that first visit and none is in.
import { PortalError, MAX_FILE_BYTES, sniff, applyChanges, historyStatements } from './store.js';
import { dropCameraData } from './camera.js';
import { localParts } from './vet.js';
import { isLoss } from './account.js';

// What it is, as the family reads it (hers are the owner's: pdocs.type.*).
export const DOC_TYPES = {
  vet_visit: 'Vet visit', vaccine: 'Vaccines', test: 'Test results', treatment: 'Surgery or treatment', receipt: 'Receipt', insurance: 'Insurance', other: 'Other',
};
export const FIRST_VISIT = 'first_visit';
export const MAX_PAGES = 10;
// All of one document's pages together: more than this and the Worker runs short of memory.
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
export const TOO_BIG = 'Those pages are over 25 MB together. Add them as two documents.';
export const MAX_DOCS = 200;
export const MAX_DOC_BYTES = 500 * 1024 * 1024;

const line = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max) || null;
const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v ?? '') && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;

// The first visit's record as the family sees it: one she declined reads as not in.
const proofIn = (p) => Boolean(p.proof_file_id && !p.proof_declined_at);

// A family's puppies that can have papers, the current one first: all but one lost, or
// backed out of, before pickup. One that has died since, or left them, still counts.
export async function papersFor(env, siteId, familyId) {
  const { results } = await env.DB.prepare("SELECT * FROM portal_placements WHERE site_id = ? AND family_id = ? ORDER BY status = 'open' DESC, created_at DESC").bind(siteId, familyId).all();
  return results.filter((p) => !isLoss(p) && (p.status === 'open' || p.picked_up_at));
}

// Files as documents, newest first by the date on them.
export function asDocuments(rows, tz) {
  const docs = new Map();
  for (const f of rows) {
    const id = f.doc_id ?? f.id;
    if (!docs.has(id)) {
      docs.set(id, {
        id, placementId: f.placement_id, first: f.kind === 'proof', type: f.kind === 'proof' ? FIRST_VISIT : DOC_TYPES[f.doc_type] ? f.doc_type : 'other', title: f.title, clinic: f.clinic, note: f.note,
        on: f.dated_on ?? localParts(f.uploaded_at, tz).ymd, at: f.uploaded_at, isNew: f.kind === 'record' && !f.seen_at, pages: [],
      });
    }
    docs.get(id).pages.push(f.id);
  }
  return [...docs.values()].sort((a, b) => b.on.localeCompare(a.on) || b.at.localeCompare(a.at));
}

// One puppy's documents. A family sees the first visit's record only as their Vet visit
// page has it: never one replaced or declined. She sees every one (`all`).
export async function documentsOf(env, siteId, p, tz, { all = false } = {}) {
  const { results } = await env.DB.prepare("SELECT * FROM portal_files WHERE site_id = ? AND placement_id = ? AND kind IN ('proof', 'record') ORDER BY uploaded_at, rowid").bind(siteId, p.id).all();
  const docs = asDocuments(results, tz).map((d) => ({ ...d, current: d.first && d.pages.includes(p.proof_file_id) }));
  return all ? docs : docs.filter((d) => !d.first || (d.current && proofIn(p)));
}

// The puppy's age on a day: weeks up to 16, months up to 2 years, then years.
export function ageOn(born, day) {
  if (!born || !day || day < born) return null;
  const weeks = Math.floor((Date.parse(day) - Date.parse(born)) / (7 * 86400000));
  if (weeks < 16) return { unit: 'weeks', n: weeks };
  const months = (Number(day.slice(0, 4)) - Number(born.slice(0, 4))) * 12 + Number(day.slice(5, 7)) - Number(born.slice(5, 7)) - (day.slice(8) < born.slice(8) ? 1 : 0);
  return months < 24 ? { unit: 'months', n: months } : { unit: 'years', n: Math.floor(months / 12) };
}

// The first visit is still to come in: its choice shows on the form.
export const firstVisitOpen = (p) => p.status === 'open' && p.life_status === 'with_family' && !proofIn(p);

// Everything is checked before anything is kept, so a document is in whole or not at all.
export async function addDocument(env, siteId, p, input, files, tz, at = new Date()) {
  const first = input.type === FIRST_VISIT;
  if (first ? !firstVisitOpen(p) : !DOC_TYPES[input.type]) throw new PortalError('Choose what kind of document it is.');
  if (!isDay(input.on)) throw new PortalError('Give the date on the document.');
  if (input.on > localParts(at, tz).ymd) throw new PortalError('That date hasn\'t come yet.');
  if (!files.length) throw new PortalError('Choose a photo or a PDF.');
  if (files.length > MAX_PAGES) throw new PortalError(`Up to ${MAX_PAGES} pages a document. Add the rest as another one.`);
  if (files.reduce((n, x) => n + x.length, 0) > MAX_UPLOAD_BYTES) throw new PortalError(TOO_BIG);
  const pages = files.map((raw) => {
    if (raw.length > MAX_FILE_BYTES) throw new PortalError('One of those is over 10 MB. Try a photo of the page instead.');
    const type = sniff(raw);
    if (!type) throw new PortalError('One of those isn\'t a photo or a PDF.');
    // Not every device can show one, and this can't take the camera's data out of it. The
    // page's script turns an iPhone's into a JPEG before it's sent.
    if (type === 'image/heic') throw new PortalError('That photo is in a format some phones can\'t open. Send a screenshot of it, or a PDF.');
    const bytes = dropCameraData(raw, type);
    if (!bytes) throw new PortalError('One of those photos couldn\'t be read. Try taking it again.');
    const id = crypto.randomUUID();
    return { id, type, bytes, key: `sites/${siteId}/portal/${p.id}/${id}` };
  });
  const size = pages.reduce((n, x) => n + x.bytes.length, 0);
  const used = await env.DB.prepare("SELECT COUNT(DISTINCT doc_id) AS n, COALESCE(SUM(bytes), 0) AS bytes FROM portal_files WHERE site_id = ? AND placement_id = ? AND kind = 'record'").bind(siteId, p.id).first();
  if (!first && (used.n >= MAX_DOCS || used.bytes + size > MAX_DOC_BYTES)) throw new PortalError('There\'s no room for more documents. Remove one you don\'t need first.');

  const doc = pages[0].id;
  const t = at.toISOString();
  const title = line(input.title, 80) ?? (first ? 'First vet visit' : DOC_TYPES[input.type]);
  try {
    for (const x of pages) await env.FILES.put(x.key, x.bytes, { httpMetadata: { contentType: x.type } });
    await env.DB.batch([
      ...pages.map((x) => env.DB.prepare(`INSERT INTO portal_files (id, site_id, placement_id, kind, r2_key, type, bytes, uploaded_by, uploaded_at, doc_id, doc_type, title, clinic, note, dated_on)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'family', ?, ?, ?, ?, ?, ?, ?)`)
        .bind(x.id, siteId, p.id, first ? 'proof' : 'record', x.key, x.type, x.bytes.length, t, doc, first ? 'vet_visit' : input.type, title, line(input.clinic, 120), line(input.note, 600), input.on)),
      ...(first ? [] : historyStatements(env, siteId, 'portal_placements', p.id, { document: [null, title] }, 'family', t)),
    ]);
  } catch (err) {
    await env.FILES.delete(pages.map((x) => x.key));
    throw err;
  }
  if (first) await applyChanges(env, siteId, p, { proof_file_id: doc, proof_uploaded_at: t, proof_accepted_at: null, proof_declined_at: null, vet_settled: null }, 'family');
  return doc;
}

// The family takes out a document they added, for both sides. Never the first visit's
// record: that one is only replaced, from the Vet visit page, until she accepts it.
export async function removeDocument(env, siteId, p, docId) {
  const { results } = await env.DB.prepare("SELECT r2_key, title FROM portal_files WHERE site_id = ? AND placement_id = ? AND doc_id = ? AND kind = 'record' AND uploaded_by = 'family'").bind(siteId, p.id, docId).all();
  if (!results.length) throw new PortalError('That document isn\'t here any more.');
  await env.DB.batch([
    env.DB.prepare("DELETE FROM portal_files WHERE site_id = ? AND placement_id = ? AND doc_id = ? AND kind = 'record'").bind(siteId, p.id, docId),
    ...historyStatements(env, siteId, 'portal_placements', p.id, { document_removed: [null, results[0].title] }, 'family', new Date().toISOString()),
  ]);
  await env.FILES.delete(results.map((f) => f.r2_key));
}

// ---------- hers ----------

// She has opened it: Today stops listing it.
export async function markSeen(env, siteId, file) {
  if (file.kind !== 'record' || file.seen_at) return;
  await env.DB.prepare('UPDATE portal_files SET seen_at = ? WHERE site_id = ? AND placement_id = ? AND doc_id = ? AND seen_at IS NULL').bind(new Date().toISOString(), siteId, file.placement_id, file.doc_id).run();
}

// Every page of the document a file belongs to, in order; a contract, or a record from
// the Vet visit page, is a page by itself.
export async function pagesOf(env, siteId, file) {
  if (!file.doc_id) return [file];
  return (await env.DB.prepare('SELECT * FROM portal_files WHERE site_id = ? AND placement_id = ? AND doc_id = ? ORDER BY uploaded_at, rowid').bind(siteId, file.placement_id, file.doc_id).all()).results;
}

// Documents she hasn't seen yet, one line a family, for Today.
export async function newDocuments(env, siteId) {
  return (await env.DB.prepare(`SELECT f.id, f.name, COUNT(DISTINCT d.doc_id) AS n, MIN(COALESCE(p.call_name, p.puppy_name)) AS pup FROM portal_files d
      JOIN portal_placements p ON p.id = d.placement_id JOIN portal_families f ON f.id = p.family_id
    WHERE d.site_id = ? AND d.kind = 'record' AND d.seen_at IS NULL AND f.status = 'active' AND f.deleted_at IS NULL GROUP BY f.id`).bind(siteId).all()).results;
}

// Erased families' documents, by placement: hers to keep for the guarantee.
export async function erasedDocuments(env, siteId, tz) {
  const { results } = await env.DB.prepare(`SELECT d.* FROM portal_files d JOIN portal_placements p ON p.id = d.placement_id JOIN portal_families f ON f.id = p.family_id
    WHERE d.site_id = ? AND f.status = 'erased' AND (d.kind = 'record' OR (d.kind = 'proof' AND d.doc_id IS NOT NULL)) ORDER BY d.uploaded_at, d.rowid`).bind(siteId).all();
  const out = new Map();
  for (const d of asDocuments(results, tz)) out.set(d.placementId, [...(out.get(d.placementId) ?? []), d]);
  return out;
}
