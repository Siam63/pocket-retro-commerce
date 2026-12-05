CREATE TABLE import_batches (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('sale','expense','cost')),
  row_count INTEGER NOT NULL CHECK(row_count BETWEEN 1 AND 250),
  recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) STRICT;
ALTER TABLE ledger ADD COLUMN import_id TEXT REFERENCES import_batches(id);
CREATE INDEX ledger_import ON ledger(import_id);
CREATE TRIGGER import_no_update BEFORE UPDATE ON import_batches BEGIN
  SELECT RAISE(ABORT,'Import audit is append-only');
END;
CREATE TRIGGER import_no_delete BEFORE DELETE ON import_batches BEGIN
  SELECT RAISE(ABORT,'Import audit is append-only');
END;
CREATE TABLE import_checks (
  id TEXT PRIMARY KEY REFERENCES import_batches(id)
) STRICT;
CREATE TRIGGER import_check_count BEFORE INSERT ON import_checks
WHEN (SELECT count(*) FROM ledger WHERE import_id = NEW.id) !=
     (SELECT row_count FROM import_batches WHERE id = NEW.id)
BEGIN
  SELECT RAISE(ABORT,'Import row conflict');
END;

CREATE TABLE procurement (
  id INTEGER PRIMARY KEY,
  reference TEXT NOT NULL COLLATE NOCASE UNIQUE,
  sku TEXT NOT NULL,
  purchase_day TEXT NOT NULL,
  payload TEXT NOT NULL CHECK(json_valid(payload)),
  actor TEXT NOT NULL,
  recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  reversal_of INTEGER UNIQUE REFERENCES procurement(id),
  receipt_of INTEGER UNIQUE REFERENCES procurement(id)
) STRICT;
CREATE TRIGGER procurement_no_update BEFORE UPDATE ON procurement BEGIN
  SELECT RAISE(ABORT,'Procurement is append-only');
END;
CREATE TRIGGER procurement_no_delete BEFORE DELETE ON procurement BEGIN
  SELECT RAISE(ABORT,'Procurement is append-only');
END;

CREATE INDEX ledger_sale_reference ON ledger(upper(ltrim(reference,'#'))) WHERE kind='sale' AND reversal_of IS NULL;
CREATE TRIGGER ledger_sale_reference_alias BEFORE INSERT ON ledger
WHEN NEW.kind='sale' AND NEW.reversal_of IS NULL AND EXISTS (
  SELECT 1 FROM ledger WHERE kind='sale' AND reversal_of IS NULL AND scope=NEW.scope
    AND upper(ltrim(reference,'#'))=upper(ltrim(NEW.reference,'#'))
) BEGIN
  SELECT RAISE(IGNORE);
END;
