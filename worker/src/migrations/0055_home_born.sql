-- The dogs in her pedigrees she confirmed were born in her own country (content/homeBorn.js):
-- { country, ids }, KennelOS's ids. NULL: none confirmed. Additive only.
ALTER TABLE sites ADD COLUMN home_born TEXT;
