CREATE TABLE IF NOT EXISTS meta_delivery_attempts (
  event_id TEXT NOT NULL REFERENCES meta_events(id) ON DELETE CASCADE,
  attempt INTEGER NOT NULL,
  observed INTEGER NOT NULL,
  reason TEXT NOT NULL,
  http_status INTEGER,
  meta_code INTEGER,
  meta_subcode INTEGER,
  retryable INTEGER NOT NULL,
  PRIMARY KEY (event_id, attempt)
);
CREATE INDEX IF NOT EXISTS meta_delivery_attempts_observed ON meta_delivery_attempts(observed);
