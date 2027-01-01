// Tags (docs/plans/kennelos-contract.md Part D): short labels on a dog or a pup, each
// a pill. Two sources, both kept in the site's build (`build.tags`), shown in the
// snapshot as `tags`:
//
//   rules: the owner's tags by rule, each a kind (dog or puppy), its words, its pill
//          and conditions over the fields (content/fields.js, B2), all of which hold;
//   own:   the tags the owner allows the breeder for this site (words and pill), which
//          she ticks on a dog in her Site Manager (dogs.tags: their ids).
//
// A tag is a field like any other (fields.js `tags`): a condition, a grouping, a card
// item. A tag rule's own conditions never read tags (that would go round in circles):
// a condition on tags in one is dropped.
import { cleanWhere, WHERE_MAX, TICK_OPS } from './fields.js';
import { pillKey } from './model.js';

export const TAGS_MAX = 20;
export const TAG_WORDS_MAX = 30;
export const TAG_KINDS = Object.freeze({ dog: 'Dogs', puppy: 'Pups' });
// The conditions the Tags screen offers, in its order (the owner, 2027-01-01): each its
// field (content/fields.js), what it asks, and `ops`, where it can ask only some things.
// Every other one is in descoped/tagConditions.js, ready to move back here; a tag made with
// one before keeps it, and keeps working.
export const TAG_CONDITIONS = Object.freeze({
  dog: [
    { field: 'import', help: 'The dog itself was imported.' },
    { field: 'import_descended', help: 'An ancestor was imported, and the dog itself wasn\'t.' },
    { field: 'champion', help: 'The dog has a championship, from any registry and at any level.' },
    { field: 'champion_descended', help: 'An ancestor has a championship, from any registry and at any level.' },
    { field: 'descends_from', ops: ['includes'], help: 'The dog you choose is in its pedigree, up to four generations back.' },
  ],
  puppy: [],
});
// Whether a new tag can be on pups: no, while no condition of theirs is offered.
export const PUP_TAGS = false;
// A tag's pill colour is one of its scheme's (content/model.js PILL_KEYS), drawn in the
// site's pill style like every other pill.
export const TAG_ID = /^t[a-z0-9]{6,20}$/;

export const newTagId = () => `t${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
const words = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, TAG_WORDS_MAX);
const pill = (v) => pillKey(v);
// A dog's tag can also run as the ribbon across its card's photo (render/parts.js
// dogCard), as a pup's status can; kept only where it's on, so stored tags read as before.
const ribbon = (kind, t) => (kind === 'dog' && t?.ribbon === true ? { ribbon: true } : {});

// A stored or posted list, cleaned: unknown keys dropped, ids kept (a new one made
// where missing), at most TAGS_MAX of each.
export function cleanTags(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const seen = new Set();
  const id = (v) => {
    let x = TAG_ID.test(String(v ?? '')) ? String(v) : newTagId();
    while (seen.has(x)) x = newTagId();
    seen.add(x);
    return x;
  };
  const rules = (Array.isArray(src.rules) ? src.rules : []).slice(0, TAGS_MAX).map((t) => {
    const kind = Object.hasOwn(TAG_KINDS, t?.kind) ? t.kind : 'dog';
    return { id: id(t?.id), kind, words: words(t?.words), pill: pill(t?.pill), ...ribbon(kind, t), where: cleanWhere(kind, t?.where).filter((c) => c.field !== 'tags') };
  });
  const own = (Array.isArray(src.own) ? src.own : []).slice(0, TAGS_MAX).map((t) => ({ id: id(t?.id), words: words(t?.words), pill: pill(t?.pill), ...ribbon('dog', t) }));
  return { rules, own };
}

export const noTags = () => ({ rules: [], own: [] });

// ---------- the owner's Tags screen, from its form ----------

// Names: t.<id>.kind | .words | .pill | .ribbon (a dog's tag: a checkbox, so read only
// where its words came too, i.e. the tag was on the screen), and its conditions as a data block's
// (b.<id>.where.<i>.field | .op | .value, content/blocks.js recordsFromForm); own.<id>.words |
// .pill | .ribbon. What was pressed (`act`): rule+ (a new tag by rule, of kind .addkind), own+ (a
// new tag of hers), del:<id>, cond+:<id> (with b.<id>.addcond), cond-:<id>:<i>.
export function tagsFromForm(current, get, getAll) {
  const cur = cleanTags(current);
  const ticked = (k, t) => (get(`${k}.words`) == null ? t.ribbon === true : get(`${k}.ribbon`) != null);
  const rules = cur.rules.map((t) => {
    const k = (f) => `b.${t.id}.${f}`;
    const kind = Object.hasOwn(TAG_KINDS, get(`t.${t.id}.kind`)) ? String(get(`t.${t.id}.kind`)) : t.kind;
    const where = [];
    for (let i = 0; i < WHERE_MAX; i++) {
      const field = get(k(`where.${i}.field`));
      if (field == null) continue;
      const was = t.where[i];
      const op = String(get(k(`where.${i}.op`)) ?? '');
      const changed = !was || was.field !== field || kind !== t.kind;
      where.push({ field: String(field), op, value: changed ? '' : TICK_OPS.includes(op) ? getAll(k(`where.${i}.value`)) : get(k(`where.${i}.value`)) });
    }
    return { ...t, kind, words: get(`t.${t.id}.words`) ?? t.words, pill: get(`t.${t.id}.pill`) ?? t.pill, ribbon: ticked(`t.${t.id}`, t), where: kind === t.kind ? where : [] };
  });
  const own = cur.own.map((t) => ({ ...t, words: get(`own.${t.id}.words`) ?? t.words, pill: get(`own.${t.id}.pill`) ?? t.pill, ribbon: ticked(`own.${t.id}`, t) }));
  let next = { rules, own };
  const [verb, id, i] = String(get('act') ?? '').split(':');
  if (verb === 'rule+' && rules.length < TAGS_MAX) {
    const kind = Object.hasOwn(TAG_KINDS, get('addkind')) ? String(get('addkind')) : 'dog';
    next.rules = [...rules, { id: newTagId(), kind, words: '', pill: 'res', where: [] }];
  }
  if (verb === 'own+' && own.length < TAGS_MAX) next.own = [...own, { id: newTagId(), words: '', pill: 'res' }];
  if (verb === 'del') next = { rules: rules.filter((t) => t.id !== id), own: own.filter((t) => t.id !== id) };
  if (verb === 'cond+') {
    const field = String(get(`b.${id}.addcond`) ?? '');
    next.rules = rules.map((t) => (t.id === id && field && field !== 'tags' && t.where.length < WHERE_MAX ? { ...t, where: [...t.where, { field, op: '', value: '' }] } : t));
  }
  if (verb === 'cond-') next.rules = rules.map((t) => (t.id === id ? { ...t, where: t.where.filter((_, n) => n !== Number(i)) } : t));
  return cleanTags(next);
}

// A tag with no words never shows; the screen says so.
export const shownTags = (list) => list.filter((t) => t.words);
