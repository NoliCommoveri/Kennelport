-- Two things from the owner, 2026-12-31. Additive only: two new columns, empty for every
-- record today.
--
-- portal_placements.vet_settled: how she closed a vet visit that was missed, or whose
-- record she declined: 'went' (they went, no record came) or 'missed' (they didn't go).
-- It leaves Needs you on Today then (portal/vet.js vetNeedsHer). A record uploaded or
-- accepted later clears it, and so does her Undo.
-- portal_health_records.added_by: 'family' for a shot or deworming the family added
-- themselves (portal/shots.js), theirs to change or remove; empty for hers and KennelOS's.
ALTER TABLE portal_placements ADD COLUMN vet_settled TEXT;
ALTER TABLE portal_health_records ADD COLUMN added_by TEXT;
