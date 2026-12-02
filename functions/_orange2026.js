/**
 * Pocket Retro | Transparent Orange R36S Standard Edition (16 GB).
 * Idempotent, additive D1 migration. Never resets or increases existing stock.
 */
const VERSION = 'pr-transparent-orange-standard-2026-12-v1';
const ID = 'orange';
const NAME = 'R36S Standard Edition · Transparent Orange';
const DESCRIPTION = 'Single RAM-chip layout • 16GB • 15,000+ games';
const IMAGE = '/images/r36s-transparent-orange.webp';
const SORT_ORDER = 7;
const SALE_CENTS = 5999;
const REGULAR_CENTS = 6999;
const HOLIDAY_END = Date.parse('2027-01-01T05:00:00Z');

export async function ensureTransparentOrange(db) {
  if (!db) throw new Error('D1 database unavailable');
  const already = await db.prepare(
    'SELECT version FROM pr_store_migrations WHERE version=?'
  ).bind(VERSION).first();
  if (already) return;

  const currentPrice = Date.now() < HOLIDAY_END ? SALE_CENTS : REGULAR_CENTS;
  // The price is server-controlled, and existing manual pricing always wins.
  // The stock, active and no_box columns are never changed on an existing SKU.
  await db.batch([
    db.prepare(`INSERT OR IGNORE INTO products
      (id,name,description,price_cents,stock,image,active,sort_order)
      VALUES(?,?,?,?,0,?,1,?)`
    ).bind(ID, NAME, DESCRIPTION, currentPrice, IMAGE, SORT_ORDER),
    db.prepare(`UPDATE products SET name=?,description=?,image=?,sort_order=?,
      price_cents=CASE WHEN EXISTS
        (SELECT 1 FROM pr_manual_prices WHERE id=products.id)
        THEN price_cents ELSE ? END
      WHERE id=?`
    ).bind(NAME, DESCRIPTION, IMAGE, SORT_ORDER, currentPrice, ID),
    db.prepare(`INSERT OR IGNORE INTO pr_store_migrations(version,applied_at)
      VALUES(?,?)`
    ).bind(VERSION, Math.floor(Date.now()/1000))
  ]);
}
