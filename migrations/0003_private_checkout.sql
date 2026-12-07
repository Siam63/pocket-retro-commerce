CREATE TABLE IF NOT EXISTS private_checkout_sessions (
  invitation_hash TEXT PRIMARY KEY,
  session_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  handed_off INTEGER NOT NULL DEFAULT 0 CHECK (handed_off IN (0, 1))
);
