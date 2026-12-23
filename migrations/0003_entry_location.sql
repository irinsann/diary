-- 0003_entry_location.sql: Add optional location name and coordinates to diary entries

ALTER TABLE entries ADD COLUMN location TEXT;
ALTER TABLE entries ADD COLUMN latitude REAL;
ALTER TABLE entries ADD COLUMN longitude REAL;

CREATE INDEX IF NOT EXISTS idx_entries_location
  ON entries (location)
  WHERE deleted_at IS NULL AND location IS NOT NULL;
