/* Pocket Retro: versioned, non-destructive November 2026 storefront inventory reset.
   New accessories are listed at 0 until actual receipt, not incoming stock.
   Explicit store pause prevents reservations based on stale pending-order expiries.
*/
import { ensureEditionsV3 } from './_editions_v3.js';
const VERSION = 'pr-store-update-2026-11-30-v1';
export async function ensureStore2026(db) {
  if (!db) throw new Error('Database unavailable');
  await ensureEditionsV3(db);
  await db.prepare('CREATE TABLE IF NOT EXISTS pr_store_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)').run();
  await db.prepare('CREATE TABLE IF NOT EXISTS pr_store_migrations (version TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)').run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS referral_vouchers (
    code TEXT PRIMARY KEY, created_at INTEGER NOT NULL,
    redeemed_order_id TEXT, note TEXT NOT NULL DEFAULT ''
  )`).run();
  const already = await db.prepare('SELECT version FROM pr_store_migrations WHERE version=?').bind(VERSION).first();
  if (already) return;
  const timestamp = Math.floor(Date.now() / 1000);
  // D1 batch is a transaction. Current quantities reset exactly once.
  await db.batch([
    db.prepare(`INSERT OR IGNORE INTO products
      (id,name,description,price_cents,stock,image,active,sort_order)
      VALUES('silicone-case','R36S Silicone Protective Case + Wrist Strap',
      'Flexible black silicone protective shell with wrist strap • console not included',
      999,0,'/images/r36s-silicone-case.webp',1,980)`),
    db.prepare(`UPDATE products SET name='R36S Silicone Protective Case + Wrist Strap',
      description='Flexible black silicone protective shell with wrist strap • console not included',
      price_cents=999, image='/images/r36s-silicone-case.webp', active=1,sort_order=980
      WHERE id='silicone-case'`),
    db.prepare(`UPDATE products SET name='Hard Shell Carrying Case + 2 Screen Protectors',
      description='Protective hard-shell carrying case + 2 screen protectors',
      price_cents=1499,active=1,sort_order=999 WHERE id='bundle'`),
    db.prepare("UPDATE products SET stock=0"),
    db.prepare("INSERT OR REPLACE INTO pr_store_settings(key,value) VALUES('store_paused','1')"),
    db.prepare("INSERT OR REPLACE INTO pr_store_settings(key,value) VALUES('inventory_reset_at',?)").bind(String(timestamp)),
    db.prepare('INSERT OR IGNORE INTO pr_store_migrations(version,applied_at) VALUES(?,?)').bind(VERSION,timestamp)
  ]);
}
export async function isStorePaused(db) {
  const row=await db.prepare("SELECT value FROM pr_store_settings WHERE key='store_paused'").first();
  return row?.value === '1';
}
export async function inventoryResetAt(db) {
  const row=await db.prepare("SELECT value FROM pr_store_settings WHERE key='inventory_reset_at'").first();
  return row ? Number(row.value) : 0;
}
