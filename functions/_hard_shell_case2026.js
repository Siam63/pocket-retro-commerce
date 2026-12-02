/**
 * Pocket Retro: additive standalone hard-shell case accessory.
 * Versioned migration runs once when /api/products or /api/admin/products loads.
 * Never resets stock, alters existing products, or changes historical orders.
 */
const VERSION = 'pr-standalone-hard-shell-case-2026-12-v1';

export async function ensureHardShellCase(db) {
  const applied = await db.prepare(
    'SELECT version FROM pr_store_migrations WHERE version=?'
  ).bind(VERSION).first();
  if (applied) return;

  await db.batch([
    db.prepare(`INSERT OR IGNORE INTO products
      (id,name,description,price_cents,stock,image,active,sort_order)
      VALUES(?,?,?,?,?,?,?,?)`
    ).bind(
      'hard-shell-case-only',
      'Hard Shell Carrying Case',
      'Black zippered hard-shell carrying case for R36S handhelds. '
        + 'Approx. 6.69 × 3.94 in (17.0 × 10.0 cm). '
        + 'Case only; console and screen protectors not included.',
      999,  // CAD $9.99 sale price
      0,    // No physical stock quantity provided; do not presell
      '/images/r36s-hard-shell-case.webp',
      1,    // Shown as SOLD OUT until owner sets actual stock
      984
    ),
    db.prepare(`INSERT OR IGNORE INTO pr_manual_prices
      (id,list_cents,sale_cents) VALUES(?,?,?)`
    ).bind('hard-shell-case-only', 1199, 999),
    db.prepare(`INSERT OR IGNORE INTO pr_store_migrations
      (version,applied_at) VALUES(?,?)`
    ).bind(VERSION, Math.floor(Date.now() / 1000)),
  ]);
}
