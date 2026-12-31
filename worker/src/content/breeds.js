// Which breed a dog or a litter is (docs/plans/done/editor-redesign.md, section 8). A dog's
// is its own (dogs.breed); a litter's comes from its parents unless she typed one
// (litters.breed). The kennel's breed (sites.breed) is a line about the kennel.
const t = (v) => String(v ?? '').trim();

// A litter's: hers, else its parents': one breed when they share it, both when they
// don't ("Boston Terrier × French Bulldog", the dam's first), none until both have one.
export function litterBreed(own, dam, sire) {
  if (t(own)) return t(own);
  if (!t(dam) || !t(sire)) return '';
  return t(dam).toLowerCase() === t(sire).toLowerCase() ? t(dam) : `${t(dam)} × ${t(sire)}`;
}

// The breed all these dogs share, or '' (none of them has one, or they differ).
export function sharedBreed(dogs) {
  const all = new Map(dogs.map((d) => t(d.breed)).filter(Boolean).map((b) => [b.toLowerCase(), b]));
  return all.size === 1 ? [...all.values()][0] : '';
}

// A dog's breed as a snapshot shows it. One published before dogs had their own
// (site.own_breeds) shows the kennel's on every dog, as it did, until she publishes.
export const shownBreed = (snap, d) => t(snap.site.own_breeds ? d.breed : snap.site.breed);
