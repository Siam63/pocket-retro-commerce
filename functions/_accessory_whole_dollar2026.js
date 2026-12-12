/**
 * Pocket Retro D1: one-time, additive rounding of existing accessory prices to whole CAD dollars.
 * Does not touch console SKUs, inventory, names, visibility, images, or historical orders.
 * Compare-at prices are rounded too. Clear an obsolete sale comparison when the two
 * rounded numbers are equal, rather than display a misleading sale.
 */
const VERSION = 'pr-accessory-whole-dollar-2026-12-v1';
const IDS = Object.freeze([
  'silicone-case', 'bundle', 'screen-protectors-2', 'sd-card-reader',
  'tempered-glass-2pack', 'hard-shell-case-only', 'sd-tf-card-holder'
]);

export async function ensureWholeDollarAccessoryPrices(db) {
  const done = await db.prepare('SELECT version FROM pr_store_migrations WHERE version=?')
    .bind(VERSION).first();
  if (done) return;
  const placeholders = IDS.map(() => '?').join(',');
  const round = expr => `CAST((${expr} + 50) / 100 AS INTEGER) * 100`;
  await db.batch([
    db.prepare(`UPDATE products SET price_cents=${round('price_cents')}
      WHERE id IN (${placeholders})`).bind(...IDS),
    db.prepare(`UPDATE pr_manual_prices SET
      sale_cents=CASE WHEN sale_cents IS NULL THEN NULL
        WHEN ${round('sale_cents')} >= ${round('list_cents')} THEN NULL
        ELSE ${round('sale_cents')} END,
      list_cents=${round('list_cents')}
      WHERE id IN (${placeholders})`).bind(...IDS),
    db.prepare('INSERT OR IGNORE INTO pr_store_migrations(version,applied_at) VALUES(?,?)')
      .bind(VERSION, Math.floor(Date.now()/1000))
  ]);
}
