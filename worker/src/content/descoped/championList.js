// Descoped (the owner, 2027-01-01): her own list of the titles that make a champion, on the
// Dogs screen. Any championship counts now (content/champions.js). To bring the list back:
//
//   content/rules.js   DEFAULT_RULES.dogs: champion_titles: CHAMPION_TITLES
//                      DOG_FIELDS: champion_titles: { t: 'text', max: 120, req: true }
//   render/parts.js    recordCtx: championTitles: rulesOf(snap).dogs?.champion_titles
//   content/fields.js  championAncestors and the champion field: inChampionList(t, rc.championTitles)
//                      in place of isChampionship(t)
//   manage/builder.js  Descended from a champion: field('dogs.champion_titles',
//                      rules.dogs.champion_titles, { label: 'Titles that make a champion', cls: '' })
//                      and the key in that card's Back to standard
export const CHAMPION_TITLES = 'CH GCH GCHB GCHS GCHG GCHP';
const key = (t) => String(t).toUpperCase().replace(/\./g, '').trim();
export const championTitleSet = (text) => new Set(String(text ?? '').split(/[\s,;/]+/).map(key).filter(Boolean));
// A title in the list: whole, or any word of it ("RO CH" is a CH), a repeat number ignored.
export function inChampionList(title, text = CHAMPION_TITLES) {
  const set = championTitleSet(text);
  const words = key(title).split(/\s+/).map((w) => w.replace(/(?<=[A-Z])\d{1,2}$/, ''));
  return set.has(key(title)) || words.some((w) => set.has(w));
}
