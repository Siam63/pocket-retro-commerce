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
import { ensureWholeDollarAccessoryPrices } from './_accessory_whole_dollar2026.js';
import { retireLiteEditions2026 } from './_retire_lite2026.js';

export const HOLIDAY_END = Date.parse('2027-01-01T05:00:00Z');
const legacyConsoleEdition = Object.freeze({
  blue:'standard', green:'standard', white:'standard', purple:'standard', black:'standard',
  tblack:'standard', red:'standard', orange:'standard', 'lake-blue':'standard',
  'blue-dual':'dual', 'green-dual':'dual', 'white-dual':'dual', 'purple-dual':'dual',
  'black-dual':'dual', 'lake-blue-dual':'dual', 'red-dual':'dual', 'orange-dual':'dual'
});
const holidaySavings = Object.freeze({
  blue:1000, green:1000, white:1000, purple:1000, black:1000, tblack:1000, red:1000, orange:1000,
  'blue-dual':1500, 'green-dual':1500, 'white-dual':1500, 'purple-dual':1500,
  'black-dual':1500, 'lake-blue-dual':1500, 'red-dual':1500
});
const retailVersion = 'pr-console-retail-2026-12-08';
// Historical one-time price. Current prices come from Shopify and public/catalogue.js.
const retailCents = 6500;

export function holidayIsActive() { return Date.now() < HOLIDAY_END; }
export function holidayMeta(product) {
  if (product.list_cents != null) return {original_price_cents: product.sale_cents == null ? null : product.list_cents, sale_percentage: product.sale_cents == null || !product.list_cents ? 0 : Math.round((product.list_cents-product.sale_cents)*100/product.list_cents), no_box: Number(product.no_box)===1};
  const saving = Object.hasOwn(holidaySavings, product.id) ? holidaySavings[product.id] : 0;
  const active = holidayIsActive() && saving > 0;
  const regular = Number(product.price_cents) + saving;
  return {
    original_price_cents: active ? regular : null,
    sale_percentage: active ? Math.round(saving*100/regular) : 0,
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
  await retireLiteEditions2026(db);
  await ensureWholeDollarAccessoryPrices(db);
  const applied = await db.prepare('SELECT version FROM pr_store_migrations WHERE version=?').bind(retailVersion).first();
  if (applied) return;
  const statements = Object.entries(legacyConsoleEdition).filter(([, edition]) => edition === "dual").map(([id]) =>
    db.prepare('UPDATE products SET price_cents=? WHERE id=?').bind(retailCents, id)
  );
  statements.push(db.prepare('INSERT OR IGNORE INTO pr_store_migrations(version,applied_at) VALUES(?,?)')
    .bind(retailVersion, Math.floor(Date.now() / 1000)));
  await db.batch(statements);
}
