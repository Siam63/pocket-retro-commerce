import { legacyConsoleVariant, supportsConsoleColour } from "../../public/catalogue.js";
import { json, cleanExpired } from "../_lib.js";
import { ensureHoliday2026, holidayMeta, holidayIsActive } from "../_holiday2026.js";
import { shopifyStorefrontEnabled } from "../_commerce-mode.js";
import { onRequestGet as getShopifyProducts } from "../_shopify-products.js";

export async function onRequestGet(context) {
  const { env } = context;
  if (shopifyStorefrontEnabled(env)) return getShopifyProducts(context);
  await ensureHoliday2026(env.DB);
  await cleanExpired(env.DB);
  const p = await env.DB.prepare(
    "SELECT id,name,description,price_cents,CASE WHEN EXISTS (SELECT 1 FROM pr_store_settings WHERE key='store_paused' AND value='1') THEN 0 ELSE stock END AS stock,image,no_box,(SELECT list_cents FROM pr_manual_prices WHERE id=products.id) AS list_cents,(SELECT sale_cents FROM pr_manual_prices WHERE id=products.id) AS sale_cents FROM products WHERE active=1 ORDER BY sort_order",
  ).all();
  return json({ products: p.results.filter(row => {
    const variant = legacyConsoleVariant(row.id);
    return !variant || supportsConsoleColour(variant.edition, variant.colour);
  }).map(row=>({...row,...holidayMeta(row),stock:0})), holiday_sale_active: holidayIsActive() });
}
