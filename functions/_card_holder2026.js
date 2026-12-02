/**
 * Pocket Retro — black SD / TF (microSD) card holder with ejector pin.
 * Adds an independent SKU once; never adjusts any existing stock or order.
 * This migration runs from the existing D1 catalogue initialization flow.
 */
const VERSION = 'pr-sd-tf-card-holder-2026-12-v1';

export async function ensureCardHolder2026(db) {
  const applied = await db.prepare(
    'SELECT version FROM pr_store_migrations WHERE version=?'
  ).bind(VERSION).first();
  if (applied) return;

  await db.batch([
    db.prepare(`INSERT OR IGNORE INTO products
      (id,name,description,price_cents,stock,image,active,sort_order)
      VALUES(?,?,?,?,?,?,?,?)`
    ).bind(
      'sd-tf-card-holder',
      'SD/TF Card Holder + Ejector Tool',
      'Compact black SD and TF (microSD) memory card storage holder with an ejector tool. '
        + 'Size: 4 × 3 cm (1.57 × 1.18 in). Memory cards not included.',
      299,   // CAD $2.99 current sale price
      0,     // No in-hand quantity supplied; initially SOLD OUT
      '/images/r36s-sd-tf-card-holder.webp',
      1,     // Visible in Accessories filter
      985    // Last, after other accessories
    ),
    db.prepare(`INSERT OR IGNORE INTO pr_manual_prices
      (id,list_cents,sale_cents) VALUES(?,?,?)`
    ).bind('sd-tf-card-holder',349,299),
    db.prepare(`INSERT OR IGNORE INTO pr_store_migrations
      (version,applied_at) VALUES(?,?)`
    ).bind(VERSION, Math.floor(Date.now()/1000)),
  ]);
}
