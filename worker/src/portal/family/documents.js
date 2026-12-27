// The family's vet documents (portal/documents.js): the page's cards, and the card on
// Records. No prototype screen: built from the timeline's dated rows (.task), the card
// colours and the portal's forms.
import { escapeHtml as esc } from '../../lib/html.js';
import { ic } from './icons.js';
import { DOC_TYPES, FIRST_VISIT, MAX_PAGES, ageOn, firstVisitOpen } from '../documents.js';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const hh = (icon) => `<span class="hico" aria-hidden="true">${ic(icon)}</span>`;
const typeWord = (d) => (d.first ? 'First vet visit' : DOC_TYPES[d.type]);
const ageWord = (a) => (a ? `${a.n} ${a.n === 1 ? a.unit.slice(0, -1) : a.unit} old` : null);
const nameOf = (p) => p.call_name || p.puppy_name;

export const sees = (kennel) => `${kennel} can see every document you add here.`;

function row(d, born, { kennel, remove = false, p }) {
  const title = d.title || (d.first ? 'First vet visit' : DOC_TYPES[d.type]);
  const facts = [typeWord(d) === title ? null : typeWord(d), ageWord(ageOn(born, d.on)), d.clinic].filter(Boolean);
  const open = `<a class="btn line small" href="/family/file/${esc(d.pages[0])}/view" aria-label="Open ${esc(title)}">Open${d.pages.length > 1 ? ` (${d.pages.length} pages)` : ''}</a>`;
  return `<li class="task" id="d-${esc(d.id)}"><span class="d">${MON[Number(d.on.slice(5, 7)) - 1]}<b>${Number(d.on.slice(8))}</b></span><div><h3>${esc(title)}</h3>
    ${facts.length ? `<p class="small muted">${esc(facts.join(' · '))}</p>` : ''}${d.note ? `<p class="small">${esc(d.note)}</p>` : ''}
    <div class="acts">${open}</div>${remove && !d.first ? `<details class="docrm"><summary class="small">Remove</summary><form method="post" action="/family/documents/remove"><input type="hidden" name="pup" value="${esc(p.id)}"><input type="hidden" name="doc" value="${esc(d.id)}"><p class="small">This takes it off your page and ${esc(kennel)}'s, for good.</p><button class="btn line small">Remove ${esc(title)}</button></form></details>` : ''}</div></li>`;
}

// Records' card: the latest three, and the way to the rest.
export function latest(docs, born, kennel, name) {
  return `${docs.length ? `<ul class="tasks">${docs.slice(0, 3).map((d) => row(d, born, { kennel })).join('')}</ul>` : `<p class="muted">Keep ${esc(name)}'s vet papers together here, from the first visit on.</p>`}
    <p class="small">${esc(sees(kennel))}</p>
    <div class="acts"><a class="btn solid small" href="/family/documents#add">Add a document</a>${docs.length ? `<a class="btn line small" href="/family/documents">${docs.length > 3 ? `See all ${docs.length}` : 'See them all'}</a>` : ''}</div>`;
}

export function documentsBody({ p, pups, docs, born, kennel, today, v = {}, error }) {
  const name = nameOf(p);
  const first = firstVisitOpen(p);
  const options = [...(first ? [[FIRST_VISIT, `${name}'s first vet visit (your contract's)`]] : []), ...Object.entries(DOC_TYPES).map(([k, w]) => [k, first && k === 'vet_visit' ? 'Any other vet visit' : w])];
  const years = [...new Set(docs.map((d) => d.on.slice(0, 4)))];
  const form = `<form method="post" action="/family/documents" enctype="multipart/form-data" class="stack" data-pages-form>
      <input type="hidden" name="pup" value="${esc(p.id)}">
      <label>What is it?<select name="type" required><option value="">Choose…</option>${options.map(([k, w]) => `<option value="${k}"${v.type === k ? ' selected' : ''}>${esc(w)}</option>`).join('')}</select></label>
      <div class="two"><label>Date on it<input type="date" name="on" value="${esc(v.on ?? today)}" max="${esc(today)}" required></label>
        <label><span>Clinic <span class="muted">(if you like)</span></span><input name="clinic" value="${esc(v.clinic ?? '')}" maxlength="120"></label></div>
      <label><span>Title <span class="muted">(if you like)</span></span><input name="title" value="${esc(v.title ?? '')}" maxlength="80" placeholder="Ear infection follow-up"></label>
      <label><span>Note <span class="muted">(if you like)</span></span><textarea name="note" rows="2" maxlength="600">${esc(v.note ?? '')}</textarea></label>
      <label>A PDF, or a photo of each page (up to ${MAX_PAGES})<input type="file" name="file" accept="image/*,application/pdf" multiple required data-pages></label>
      <p class="small" role="status" data-pages-say></p>
      <p class="note">${esc(sees(kennel))}</p>
      <button class="btn solid">${ic('upload')} Add the document</button>
    </form>`;
  return `<section class="card c-sand"><p class="eyebrow">${esc(name)}</p><h1>Vet documents</h1>
    <p>Keep every visit, test and receipt here, for as long as you like.</p><p class="small"><b>${esc(sees(kennel))}</b></p>
    ${pups.length > 1 ? `<nav class="acts" aria-label="Which puppy">${pups.map((x) => `<a class="btn small ${x.id === p.id ? 'solid' : 'line'}" href="/family/documents?pup=${esc(x.id)}"${x.id === p.id ? ' aria-current="true"' : ''}>${esc(nameOf(x))}</a>`).join('')}</nav>` : ''}</section>
  <section class="card c-green" id="add"><h2>${hh('upload')}Add a document</h2>${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}${form}</section>
  ${docs.length ? years.map((y, i) => `<section class="card ${i % 2 ? 'c-green' : 'c-paper'}"><h2>${hh('file')}${y}</h2><ul class="tasks">${docs.filter((d) => d.on.startsWith(y)).map((d) => row(d, born, { kennel, remove: true, p })).join('')}</ul></section>`).join('')
    : `<section class="card c-paper"><p class="muted">Nothing here yet.</p></section>`}`;
}

