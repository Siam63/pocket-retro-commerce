import { isComingSoonAccessory } from "../../public/bundle-collection.js";
import { colours, editions, isRetiredLiteProduct, legacyConsoleVariant, supportsConsoleColour } from "../../public/catalogue.js";
import { json, cleanExpired } from "../_lib.js";
import { ensureHoliday2026, holidayMeta, holidayIsActive } from "../_holiday2026.js";
import { shopifyStorefrontEnabled } from "../_commerce-mode.js";
import { onRequestGet as getShopifyProducts } from "../_shopify-products.js";

export async function onRequestGet(context) {
  const { env } = context;
  // Shopify supplies price and availability. Nothing on the live storefront reads D1 stock,
  // so this path stays off D1, whose setup steps added 21 sequential queries to every load.
  if (shopifyStorefrontEnabled(env)) return getShopifyProducts(context);
  await ensureHoliday2026(env.DB);
  await cleanExpired(env.DB);
  const p = await env.DB.prepare(
    "SELECT id,name,description,price_cents,stock,image,no_box,(SELECT list_cents FROM pr_manual_prices WHERE id=products.id) AS list_cents,(SELECT sale_cents FROM pr_manual_prices WHERE id=products.id) AS sale_cents FROM products WHERE active=1 ORDER BY sort_order",
  ).all();
  return json({ products: p.results.filter(row => {
    if (isRetiredLiteProduct(row.id) || isComingSoonAccessory(row.id)) return false;
    const variant = legacyConsoleVariant(row.id);
    return !variant || supportsConsoleColour(variant.edition, variant.colour);
  }).map(row => {
    const console = legacyConsoleVariant(row.id);
    const name = console ? editions.dual.name + " · " + colours[console.colour][0] : row.name;
    return {...row,name,...holidayMeta(row)};
  }), holiday_sale_active: holidayIsActive() });
}
