import { isComingSoonAccessory } from "../../public/bundle-collection.js";
import { colours, editions, isRetiredLiteProduct, legacyConsoleVariant, supportsConsoleColour } from "../../public/catalogue.js";
import { json, cleanExpired } from "../_lib.js";
import { ensureHoliday2026, holidayMeta, holidayIsActive } from "../_holiday2026.js";
import { shopifyStorefrontEnabled } from "../_commerce-mode.js";
import { onRequestGet as getShopifyProducts } from "../_shopify-products.js";

export async function onRequestGet(context) {
  const { env } = context;
  // Shopify may supply product data, but the owner edits stock in Cloudflare D1.
  // Overlay quantities by edition/colour or accessory SKU without altering Shopify pricing.
  if (shopifyStorefrontEnabled(env)) {
    const shopify = await getShopifyProducts(context);
    if (!shopify.ok || !env.DB) return shopify;
    const catalogue = await shopify.json();
    if (!Array.isArray(catalogue.products)) return json(catalogue);
    await ensureHoliday2026(env.DB);
    const saved = (await env.DB.prepare('SELECT id,stock,active FROM products').all()).results || [];
    const stockById = new Map(saved.map(item => [item.id,item]));
    const products = catalogue.products.map(item => {
      // Shopify holds the stock for these products, so D1 holds no count for them.
      if (item.direct || item.kit) return item;
      const id = item.accessory || (item.edition && item.colour
        ? item.edition === 'dual' ? item.colour + '-dual' : item.colour
        : item.id);
      const local = stockById.get(id) || (id === 'black' ? stockById.get('tblack') : null);
      return {...item,stock:local?.active ? Math.max(0,Number(local.stock)||0) : 0};
    });
    return json({...catalogue,products,stock_source:'cloudflare-d1'});
  }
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
