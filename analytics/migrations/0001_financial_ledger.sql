CREATE TABLE ledger (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('sale','expense','cost','target','tax')),
  scope TEXT NOT NULL,
  reference TEXT NOT NULL COLLATE NOCASE,
  day TEXT NOT NULL,
  cents INTEGER NOT NULL CHECK (cents >= 0),
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  actor TEXT NOT NULL,
  recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  reversal_of INTEGER UNIQUE REFERENCES ledger(id)
) STRICT;

CREATE INDEX ledger_reporting ON ledger (kind, day);
CREATE TRIGGER ledger_no_update BEFORE UPDATE ON ledger BEGIN
  SELECT RAISE(ABORT, 'Ledger is append-only');
END;
CREATE TRIGGER ledger_no_delete BEFORE DELETE ON ledger BEGIN
  SELECT RAISE(ABORT, 'Ledger is append-only');
END;

CREATE INDEX ledger_reference ON ledger (kind, scope, reference);
CREATE TRIGGER ledger_unique_entry BEFORE INSERT ON ledger
WHEN NEW.reversal_of IS NULL AND EXISTS (
  SELECT 1 FROM ledger l
  WHERE l.kind=NEW.kind AND l.scope=NEW.scope AND l.reference=NEW.reference AND l.reversal_of IS NULL
    AND (l.kind IN ('sale','expense') OR NOT EXISTS (SELECT 1 FROM ledger r WHERE r.reversal_of=l.id))
) BEGIN
  SELECT RAISE(IGNORE);
END;
