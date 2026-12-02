/* Pocket Retro: seasonal prices and SKU-level No Box condition.
 * Prices live in D1 so all checkout totals remain server-authoritative.
 * Holiday ends 2027-01-01 00:00 in Toronto (EST), NOT Jan 1 2026.
 */
import { ensureStore2026 } from './_store2026.js';
import { ensureAdditionalAccessories, ensureStandardStorage, ensureAccessoryImageRefresh2026 } from './_accessories2026.js';
import { ensurePremiumTemperedGlass } from './_tempered_glass2026.js';
import { ensureHardShellCase } from './_hard_shell_case2026.js';
import { ensureCardHolder2026 } from './_card_holder2026.js';
import { ensureTransparentOrange } from './_orange2026.js';
import { ensureSolarOrangeName } from './_solar_orange2026.js';

export const HOLIDAY_END = Date.parse('2027-01-01T05:00:00Z');
export const HOLIDAY_PRICES = Object.freeze({
  blue:[5499,6499], green:[5499,6499], white:[5499,6499],
  purple:[5999,6999], black:[5999,6999], tblack:[5999,6999], red:[6499,7499], orange:[5999,6999],
  'blue-dual':[6499,7999], 'green-dual':[6499,7999], 'white-dual':[6499,7999],
  'purple-dual':[6999,8499], 'black-dual':[6999,8499], 'lake-blue-dual':[6999,8499],
  'red-dual':[7499,8999]
});

export function holidayIsActive() { return Date.now() < HOLIDAY_END; }
export function holidayMeta(product) {
  if (product.list_cents != null) return {original_price_cents: product.sale_cents == null ? null : product.list_cents, sale_percentage: product.sale_cents == null || !product.list_cents ? 0 : Math.round((product.list_cents-product.sale_cents)*100/product.list_cents), no_box: Number(product.no_box)===1};
  const prices = HOLIDAY_PRICES[String(product.id||'')];
  const active = holidayIsActive() && Boolean(prices) && Number(product.price_cents) === prices?.[0];
  return {
    original_price_cents: active ? prices[1] : null,
    sale_percentage: active ? Math.round((prices[1]-prices[0])*100/prices[1]) : 0,
    no_box: Number(product.no_box||0) === 1
  };
}

export async function ensureHoliday2026(db) {
  await ensureStore2026(db);
  // The No Box condition belongs to a SKU, NOT to shipping or the checkout form.
  const columns = (await db.prepare('PRAGMA table_info(products)').all()).results || [];
  if (!columns.some(x => x.name === 'no_box')) {
    try { await db.prepare('ALTER TABLE products ADD COLUMN no_box INTEGER NOT NULL DEFAULT 0').run(); }
    catch(e) { if (!/duplicate column/i.test(String(e))) throw e; }
  }
  await db.prepare('CREATE TABLE IF NOT EXISTS pr_manual_prices (id TEXT PRIMARY KEY, list_cents INTEGER NOT NULL, sale_cents INTEGER)').run();
  await ensureAdditionalAccessories(db);
  await ensureStandardStorage(db);
  await ensureAccessoryImageRefresh2026(db);
  await ensurePremiumTemperedGlass(db);
  await ensureHardShellCase(db);
  await ensureCardHolder2026(db);
  await ensureTransparentOrange(db);
  await ensureSolarOrangeName(db);
  const target = holidayIsActive() ? 'active' : 'ended';
  const prev = await db.prepare("SELECT value FROM pr_store_settings WHERE key='holiday_2026_state'").first();
  if (prev?.value === target) return;
  const statements = Object.entries(HOLIDAY_PRICES).map(([id,[sale,regular]]) =>
    db.prepare('UPDATE products SET price_cents=? WHERE id=? AND NOT EXISTS (SELECT 1 FROM pr_manual_prices WHERE id=products.id)').bind(target === 'active' ? sale : regular,id)
  );
  statements.push(db.prepare("INSERT OR REPLACE INTO pr_store_settings(key,value) VALUES('holiday_2026_state',?)").bind(target));
  await db.batch(statements);
}
