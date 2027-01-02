-- The flag on a dog's card, where its parents were born (render/flags.js): the breeder's own
-- switch, on her kennel details. On for every site until she turns it off. Additive only.
ALTER TABLE sites ADD COLUMN show_flags INTEGER NOT NULL DEFAULT 1;
