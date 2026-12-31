// The box a family adds shots and deworming in (portal/shots.js): the same one on Records
// and under a shot task they've just marked done. No prototype screen: built from the
// portal's forms (.stack) and tick rows (.yesno), so it works in every look.
import { escapeHtml as esc } from '../../lib/html.js';
import { SHOTS } from '../shots.js';

const like = '<span class="muted">(if you like)</span>';
const problem = (error) => (error ? `<p class="error" role="alert">${esc(error)}</p>` : '');
const dayField = (v, today) => `<label>Date given<input type="date" name="given_on" value="${esc(v ?? today)}" max="${esc(today)}" required></label>`;
const noteField = (v) => `<label><span>Note ${like}</span><input name="notes" value="${esc(v ?? '')}" maxlength="400" placeholder="Clinic, next one due"></label>`;

// A tick box and its name in one pill (.btn): a plain label's words would sit under the
// box in the looks.
const tick = (s, on) => `<label class="btn small check"><input type="checkbox" name="shots" value="${s.key}"${on ? ' checked' : ''}> ${esc(s.name)}</label>`;

// v: what's ticked and typed ({ shots, other, medicine, given_on, notes }); task: the
// timeline task it's for, with its Not now.
export function shotsBox({ today, v = {}, task = null, error }) {
  const on = new Set(v.shots ?? []);
  return `<form method="post" action="/family/shots" class="stack">${problem(error)}${task ? '' : `<p class="small">Tick everything given on the same day.</p>`}${task ? `<input type="hidden" name="task" value="${esc(task)}">` : ''}
    <fieldset class="yesno"><legend>What was given?</legend>${SHOTS.map((s) => tick(s, on.has(s.key))).join('')}</fieldset>
    <label><span>Another shot ${like}</span><input name="other" value="${esc(v.other ?? '')}" maxlength="120"></label>
    <label><span>Deworming medicine ${like}</span><input name="medicine" value="${esc(v.medicine ?? '')}" maxlength="120"></label>
    ${dayField(v.given_on, today)}${noteField(v.notes)}
    <div class="acts row"><button class="btn solid small">Add to Records</button>${task ? `<a class="btn text small" href="/family/timeline#t-${esc(task)}">Not now</a>` : ''}</div></form>`;
}

// One of theirs, to change or remove.
export function shotEdit({ r, today, error }) {
  return `<form method="post" action="/family/shots/change" class="stack">${problem(error)}<input type="hidden" name="id" value="${esc(r.id)}">
    <label>Kind<select name="type">${[['vaccine', 'Shot'], ['deworming', 'Deworming']].map(([k, w]) => `<option value="${k}"${r.type === k ? ' selected' : ''}>${w}</option>`).join('')}</select></label>
    <label>What was given<input name="name" value="${esc(r.name)}" maxlength="120" required></label>
    ${dayField(r.given_on, today)}${noteField(r.notes)}
    <div class="acts row"><button class="btn solid small">Save</button><a class="btn text small" href="/family/records#shots">Cancel</a></div></form>
  <form method="post" action="/family/shots/remove"><input type="hidden" name="id" value="${esc(r.id)}"><button class="btn text small">Remove it</button></form>`;
}

// Under a record of theirs, in the list.
export const theirsLine = (r, open) => (r.added_by === 'family' ? `<br><span class="small muted">Added by you</span>${open ? ` <a class="small" href="/family/records?shot=${esc(r.id)}#shots" aria-label="Change ${esc(r.name)}">Change</a>` : ''}` : '');

// Records' part under the list: the box folded, or one of theirs open to change.
export function shotsPart({ today, edit, v, error }) {
  if (edit) return shotEdit({ r: edit, today, error });
  return `<details${error ? ' open' : ''}><summary class="btn line small">Add a shot or deworming</summary>${shotsBox({ today, v, error })}</details>`;
}

// Under a task: the box once it's marked done, or that it's in.
export function taskShots(t, shots) {
  if (!t.done || shots?.id !== t.id) return '';
  if (shots.added) return '<p class="small" role="status"><b>Added.</b> <a href="/family/records#shots">See Records</a></p>';
  return `<p class="small"><b>Add what was given to Records?</b></p>${shotsBox({ today: shots.today, v: shots.v, task: t.id, error: shots.error })}`;
}
