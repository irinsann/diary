-- 0001_init.sql: D1 schema for 日迹 (Riji) personal diary

CREATE TABLE IF NOT EXISTS entries (
  id TEXT PRIMARY KEY,
  content TEXT NOT NULL,
  entry_date TEXT NOT NULL,           -- YYYY-MM-DD (local diary date)
  created_at TEXT NOT NULL,           -- ISO-8601 UTC timestamp
  updated_at TEXT NOT NULL,           -- ISO-8601 UTC timestamp
  deleted_at TEXT,                    -- NULL = active; ISO timestamp = in trash
  pinned INTEGER NOT NULL DEFAULT 0,
  embedding_status TEXT NOT NULL DEFAULT 'pending' -- pending | indexed | failed
);

CREATE INDEX IF NOT EXISTS idx_entries_active_date
  ON entries (deleted_at, pinned DESC, entry_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_entries_entry_date
  ON entries (entry_date);

CREATE INDEX IF NOT EXISTS idx_entries_embedding_status
  ON entries (embedding_status) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS tags (
  name TEXT PRIMARY KEY,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS entry_tags (
  entry_id TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  tag_name TEXT NOT NULL REFERENCES tags(name) ON DELETE CASCADE,
  PRIMARY KEY (entry_id, tag_name)
);

CREATE INDEX IF NOT EXISTS idx_entry_tags_tag
  ON entry_tags (tag_name);

CREATE TABLE IF NOT EXISTS media (
  md5 TEXT PRIMARY KEY,               -- 32-char lowercase hex MD5 of lossless original bytes
  r2_key TEXT NOT NULL UNIQUE,        -- images/<md5>.<ext>
  ext TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size INTEGER NOT NULL,
  width INTEGER,
  height INTEGER,
  original_name TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS entry_media (
  entry_id TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  media_md5 TEXT NOT NULL REFERENCES media(md5) ON DELETE RESTRICT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (entry_id, media_md5)
);

CREATE INDEX IF NOT EXISTS idx_entry_media_md5
  ON entry_media (media_md5);

CREATE VIRTUAL TABLE IF NOT EXISTS entries_fts USING fts5(
  entry_id UNINDEXED,
  content,
  tokenize = 'unicode61'
);

CREATE TABLE IF NOT EXISTS ai_summaries (
  id TEXT PRIMARY KEY,
  period_type TEXT NOT NULL,          -- week | month | custom
  period_key TEXT NOT NULL,           -- e.g. 2026-W52, 2026-12, 2026-12-01..2026-12-23
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  summary_md TEXT NOT NULL,
  highlights_json TEXT,
  entry_count INTEGER NOT NULL DEFAULT 0,
  model TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (period_type, period_key)
);

CREATE INDEX IF NOT EXISTS idx_ai_summaries_created
  ON ai_summaries (created_at DESC);
