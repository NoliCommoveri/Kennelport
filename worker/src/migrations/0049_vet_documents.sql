-- Vet documents (docs/plans/portal-family-uploads.md section 2): any vet paper a family
-- adds to their puppy, at any time, beside the first visit's record. Each is one or more
-- portal_files rows, one a page, of kind 'record' (allowed since 0023, never saved until
-- now); doc_id is what its pages share. The first visit's record (kind 'proof') sent from
-- the same form carries them too; one from the Vet visit page leaves them NULL, and is a
-- document of one page. dated_on: the date on the paper. seen_at: when the breeder first
-- opened it (Today's "New vet document" until then).
-- Additive only.
ALTER TABLE portal_files ADD COLUMN doc_id TEXT;
ALTER TABLE portal_files ADD COLUMN doc_type TEXT;
ALTER TABLE portal_files ADD COLUMN title TEXT;
ALTER TABLE portal_files ADD COLUMN clinic TEXT;
ALTER TABLE portal_files ADD COLUMN note TEXT;
ALTER TABLE portal_files ADD COLUMN dated_on TEXT;
ALTER TABLE portal_files ADD COLUMN seen_at TEXT;
CREATE INDEX IF NOT EXISTS idx_portal_files_new ON portal_files (site_id, kind, seen_at);
