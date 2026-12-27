-- Families' photo albums (docs/plans/portal-family-uploads.md section 3): a family's own
-- photos, in albums they name. Additive only: two new tables, empty until a family makes
-- an album. Never the site's photos table, which feeds her library and the website.
--
-- portal_albums: breeder_sees = 0 (the start): the breeder is never told the album is
-- there. seen_from: when the family last turned it on. cover_id: the photo they chose,
-- null for the newest.
CREATE TABLE IF NOT EXISTS portal_albums (
  id           TEXT PRIMARY KEY,
  site_id      TEXT NOT NULL REFERENCES sites(id),
  family_id    TEXT NOT NULL REFERENCES portal_families(id),
  name         TEXT NOT NULL,
  cover_id     TEXT,
  breeder_sees INTEGER NOT NULL DEFAULT 0,
  seen_from    TEXT,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_portal_albums_family ON portal_albums (site_id, family_id);

-- portal_album_photos: a photo in one album; its files are at r2_key and thumb_key, under
-- sites/<site>/portal/family/<family>/. bytes: both files. added_at: when it was put in
-- the album it's in now.
CREATE TABLE IF NOT EXISTS portal_album_photos (
  id         TEXT PRIMARY KEY,
  site_id    TEXT NOT NULL REFERENCES sites(id),
  album_id   TEXT NOT NULL REFERENCES portal_albums(id),
  family_id  TEXT NOT NULL REFERENCES portal_families(id),
  r2_key     TEXT NOT NULL,
  thumb_key  TEXT NOT NULL,
  type       TEXT NOT NULL,
  bytes      INTEGER NOT NULL,
  width      INTEGER NOT NULL,
  height     INTEGER NOT NULL,
  caption    TEXT,
  added_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_portal_album_photos_album ON portal_album_photos (album_id, added_at);
CREATE INDEX IF NOT EXISTS idx_portal_album_photos_family ON portal_album_photos (site_id, family_id);
