-- Also created on first use by functions/_playmat-designs.js.
CREATE TABLE IF NOT EXISTS playmat_designs(
  id TEXT PRIMARY KEY, name TEXT NOT NULL, line TEXT NOT NULL, tags TEXT NOT NULL, status TEXT NOT NULL,
  rights TEXT NOT NULL, rights_note TEXT NOT NULL, price_cad INTEGER, price_usd INTEGER,
  image_version INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS playmat_images(
  design_id TEXT NOT NULL, size TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(design_id,size));
