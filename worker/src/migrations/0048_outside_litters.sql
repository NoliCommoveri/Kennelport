-- Outside litters (docs/plans/done/outside-litters.md): litters she lists for another
-- kennel, like the foster puppies she raises for a kennel with its own waitlist.
-- `outside` keeps them out of her own litter sections (the Puppies page, Home, her
-- waitlist's litter question) unless a block's conditions ask for them, as outside
-- dogs are (0029). outside_name and outside_url: the kennel that bred them and its
-- website, as she types them. outside_waitlist_url: that litter's own waitlist, which
-- its waitlist and full-registration buttons open. Additive only.
ALTER TABLE litters ADD COLUMN outside INTEGER NOT NULL DEFAULT 0;
ALTER TABLE litters ADD COLUMN outside_name TEXT;
ALTER TABLE litters ADD COLUMN outside_url TEXT;
ALTER TABLE litters ADD COLUMN outside_waitlist_url TEXT;
