/**
 * Additive, idempotent catalogue migration for the premium R36S tempered glass two-pack.
 * Does not change existing product stock, pricing, images, historical orders, or vouchers.
 */
const VERSION = 'pr-tempered-glass-2pack-2026-12-v1';

export async function ensurePremiumTemperedGlass(db) {
  const done = await db.prepare(
    'SELECT version FROM pr_store_migrations WHERE version=?'
  ).bind(VERSION).first();
  if (done) return;

  await db.batch([
    db.prepare(`INSERT OR IGNORE INTO products
      (id,name,description,price_cents,stock,image,active,sort_order)
      VALUES(?,?,?,?,?,?,?,?)`
    ).bind(
      'tempered-glass-2pack',
      'Tempered Glass Screen Protectors x2',
      '2-pack of curved-edge tempered glass screen protectors for R36S. '
        + 'Size 2.36 × 3.05 in (approx. 60 × 77.5 mm). '
        + 'Fingerprint-resistant, anti-scratch, HD-clear finish.',
      699,  // $6.99 CAD sale price
      0,    // Do not advertise incoming stock as available
      '/images/r36s-tempered-glass-2pack.webp',
      1,    // Listed on site, but SOLD OUT until owner restocks
      983
    ),
    db.prepare(`INSERT OR IGNORE INTO pr_manual_prices
      (id,list_cents,sale_cents) VALUES(?,?,?)`
    ).bind('tempered-glass-2pack', 899, 699), // $8.99 crossed out, $6.99 sale
    db.prepare(`INSERT OR IGNORE INTO pr_store_migrations
      (version,applied_at) VALUES(?,?)`
    ).bind(VERSION, Math.floor(Date.now() / 1000)),
  ]);
}
