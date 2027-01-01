-- A dog of hers that hasn't come home yet: bought, and still with its breeder, a trainer
-- or a handler. KennelOS's (the not_home section). It's in none of the Dogs page's own
-- groups; a Dog cards block shows it by Lives = Not home yet (content/fields.js
-- residence). Additive only.
ALTER TABLE dogs ADD COLUMN not_home INTEGER NOT NULL DEFAULT 0;

-- A dog's pedigree page (docs/plans/done/pedigree-page.md): shown or not, dog by dog, and its
-- registration number (the registration_numbers section, else typed), which only a pedigree
-- shows. Ancestors' registries and numbers are in dogs.ancestors. Additive only.
ALTER TABLE dogs ADD COLUMN show_pedigree INTEGER;
ALTER TABLE dogs ADD COLUMN registration_number TEXT;
