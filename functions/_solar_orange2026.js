/** Pocket Retro: one-time Solar Orange name update.
 * Only changes products.name for id=orange; never touches inventory, prices,
 * customer orders, vouchers or previously completed order-item snapshots.
 */
const VERSION = 'pr-solar-orange-name-2026-12-v1';
export async function ensureSolarOrangeName(db) {
  const done = await db.prepare(
    'SELECT version FROM pr_store_migrations WHERE version=?'
  ).bind(VERSION).first();
  if (done) return;
  await db.batch([
    db.prepare('UPDATE products SET name=? WHERE id=?')
      .bind('R36S Standard Edition · Solar Orange', 'orange'),
    db.prepare('INSERT OR IGNORE INTO pr_store_migrations(version,applied_at) VALUES(?,?)')
      .bind(VERSION, Math.floor(Date.now() / 1000))
  ]);
}
