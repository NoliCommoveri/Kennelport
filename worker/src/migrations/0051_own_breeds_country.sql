-- The dog, litter and puppy editors (docs/plans/done/editor-redesign.md, section 8). Additive
-- only: three new columns, and values filled in only where there was none.
--
-- sites.country: the breeder's own country, hers to set in Kennel details. It starts as
-- United States, or as the country the owner had already set for the site in the build
-- tools (rules.dogs.home_country), which it replaces.
-- litters.breed: a breed she typed for a litter, over the one its parents give.
-- portal_pups.breed: the litter's breed on a family's kept puppy.
ALTER TABLE sites ADD COLUMN country TEXT DEFAULT 'United States';
ALTER TABLE litters ADD COLUMN breed TEXT;
ALTER TABLE portal_pups ADD COLUMN breed TEXT;

UPDATE sites SET country = (SELECT trim(json_extract(b.build, '$.rules.dogs.home_country')) FROM site_builds b WHERE b.site_id = sites.id)
WHERE EXISTS (SELECT 1 FROM site_builds b WHERE b.site_id = sites.id AND json_valid(b.build) AND trim(COALESCE(json_extract(b.build, '$.rules.dogs.home_country'), '')) != '');

-- kennelos_origin's 16: this dog's breed is KennelOS's (kennelos/bundle.js). Set for the
-- breeds it has already sent, before the next statement fills in the rest.
UPDATE dogs SET kennelos_origin = COALESCE(kennelos_origin, 0) | 16
WHERE source = 'kennelos' AND ancestors IS NOT NULL AND trim(COALESCE(breed, '')) != '';

-- Until now every dog read as the kennel's breed, and every family's puppy too. A dog
-- with no breed of its own gets the one it reads as today, so nothing is lost.
UPDATE dogs SET breed = (SELECT trim(s.breed) FROM sites s WHERE s.id = dogs.site_id)
WHERE trim(COALESCE(breed, '')) = '' AND EXISTS (SELECT 1 FROM sites s WHERE s.id = dogs.site_id AND trim(COALESCE(s.breed, '')) != '');

-- A litter's comes from its parents; one whose parents aren't both dogs on the site has
-- nothing to work it out from, so it gets the kennel's.
UPDATE litters SET breed = (SELECT trim(s.breed) FROM sites s WHERE s.id = litters.site_id)
WHERE (dam_id IS NULL OR sire_id IS NULL) AND EXISTS (SELECT 1 FROM sites s WHERE s.id = litters.site_id AND trim(COALESCE(s.breed, '')) != '');

UPDATE portal_pups SET breed = (SELECT trim(s.breed) FROM sites s WHERE s.id = portal_pups.site_id)
WHERE EXISTS (SELECT 1 FROM sites s WHERE s.id = portal_pups.site_id AND trim(COALESCE(s.breed, '')) != '');
