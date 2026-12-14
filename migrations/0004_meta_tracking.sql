CREATE TABLE IF NOT EXISTS meta_sessions (
  id TEXT PRIMARY KEY,
  expires INTEGER NOT NULL,
  attribution TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS meta_checkouts (
  reference TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  user_agent TEXT NOT NULL,
  client_ip TEXT,
  source_url TEXT NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS meta_checkouts_session ON meta_checkouts(session_id);
CREATE TABLE IF NOT EXISTS meta_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  occurred INTEGER NOT NULL,
  session_id TEXT,
  visit_id TEXT,
  source TEXT,
  campaign TEXT,
  cents INTEGER,
  currency TEXT,
  payload TEXT,
  state TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt INTEGER NOT NULL DEFAULT 0,
  test INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS meta_events_time ON meta_events(occurred);
CREATE INDEX IF NOT EXISTS meta_events_delivery ON meta_events(state,next_attempt);
CREATE TABLE IF NOT EXISTS meta_rate (
  key TEXT PRIMARY KEY,
  bucket INTEGER NOT NULL,
  count INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS meta_legacy_orders (
  order_id TEXT PRIMARY KEY,
  reference TEXT NOT NULL
);
