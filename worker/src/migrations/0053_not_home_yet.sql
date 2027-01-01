-- A dog of hers that hasn't come home yet: bought, and still with its breeder, a trainer
-- or a handler. KennelOS's (the not_home section). It's in none of the Dogs page's own
-- groups; a Dog cards block shows it by Lives = Not home yet (content/fields.js
-- residence). Additive only.
ALTER TABLE dogs ADD COLUMN not_home INTEGER NOT NULL DEFAULT 0;
