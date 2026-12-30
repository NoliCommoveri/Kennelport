// A dog, litter or puppy's editor in a test: what its page carries, and its Save.
import * as editor from '../../public/_kp/m/editor.js';
export const editorOf = (html) => JSON.parse(html.match(/<script type="application\/json" id="ed-data">([\s\S]*?)<\/script>/)[1]);

// Saves the record as its page has it, with `change` (an object, or a function given the
// record) made to it. post(path, body) → Response. Returns the answer: { data } or { error, field }.
export async function saveEditor(get, post, path, change = {}) {
  const { rec, saved, ctx } = editorOf(await get(path));
  if (typeof change === 'function') change(rec); else Object.assign(rec, change);
  const res = await post(ctx.post.replace(/^\/s\/[^/]+/, ''), { _ed: JSON.stringify({ rec, was: saved }) });
  return res.json();
}

// The pedigree the editor draws: path ("sire.dam") → { name, id, make }.
export function pedigreeWith(data) {
  return editor.pedigree(data.rec, data.ctx);
}
