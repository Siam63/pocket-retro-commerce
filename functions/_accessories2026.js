/* One-time, additive accessory catalogue migration. Never changes existing stock. */
const VERSION = 'pr-accessories-filters-2026-12-v1';
export async function ensureAdditionalAccessories(db) {
  const existing = await db.prepare('SELECT version FROM pr_store_migrations WHERE version=?')
    .bind(VERSION).first();
  if (existing) return;
  await db.batch([
    db.prepare(`INSERT OR IGNORE INTO products
      (id,name,description,price_cents,stock,image,active,sort_order)
      VALUES('screen-protectors-2','Screen Protectors x2',
      'Two replacement screen protectors for the R36S handheld console',399,0,
      '/images/r36s-screen-protectors.svg',1,981)`),
    db.prepare(`INSERT OR IGNORE INTO products
      (id,name,description,price_cents,stock,image,active,sort_order)
      VALUES('sd-card-reader','SD Card Reader',
      'USB microSD card reader for compatible memory cards',699,0,
      '/images/r36s-sd-card-reader.svg',1,982)`),
    db.prepare('INSERT OR IGNORE INTO pr_manual_prices(id,list_cents,sale_cents) VALUES(?,?,?)')
      .bind('screen-protectors-2',499,399),
    db.prepare('INSERT OR IGNORE INTO pr_manual_prices(id,list_cents,sale_cents) VALUES(?,?,?)')
      .bind('sd-card-reader',899,699),
    db.prepare('INSERT OR IGNORE INTO pr_store_migrations(version,applied_at) VALUES(?,?)')
      .bind(VERSION,Math.floor(Date.now()/1000)),
  ]);
}

const STORAGE_VERSION = 'pr-single-ram-16gb-2026-12-v1';
export async function ensureStandardStorage(db) {
  const prior = await db.prepare('SELECT version FROM pr_store_migrations WHERE version=?')
    .bind(STORAGE_VERSION).first();
  if (prior) return;
  // Do not modify Dual RAM descriptions or historical order line items.
  await db.batch([
    db.prepare(`UPDATE products SET description=REPLACE(description,'64GB','16GB')
      WHERE id IN ('blue','green','white','purple','black','tblack','red','orange','yellow')
      AND name LIKE '%Standard Edition%'`),
    db.prepare('INSERT OR IGNORE INTO pr_store_migrations(version,applied_at) VALUES(?,?)')
      .bind(STORAGE_VERSION,Math.floor(Date.now()/1000)),
  ]);
}

// One-time photo-only update for the two customer-supplied accessory images.
// It never resets stock, price, active state or historical order records.
const PHOTO_REFRESH_VERSION = 'pr-accessory-photo-refresh-2026-12-v1';
export async function ensureAccessoryImageRefresh2026(db) {
  const done = await db.prepare('SELECT version FROM pr_store_migrations WHERE version=?')
    .bind(PHOTO_REFRESH_VERSION).first();
  if (done) return;
  await db.batch([
    db.prepare('UPDATE products SET image=? WHERE id=?')
      .bind('/images/r36s-screen-protectors.webp', 'screen-protectors-2'),
    db.prepare('UPDATE products SET image=? WHERE id=?')
      .bind('/images/r36s-sd-card-reader.webp', 'sd-card-reader'),
    db.prepare('INSERT OR IGNORE INTO pr_store_migrations(version,applied_at) VALUES(?,?)')
      .bind(PHOTO_REFRESH_VERSION, Math.floor(Date.now()/1000)),
  ]);
}
