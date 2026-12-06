import { requireAdmin } from "../../../_lib.js";
import { isSameOriginJSON, readRestockJSON, restockError, restockJSON, restockProducts, unsubscribePage } from "../../../_restock.js";
import { renderRestockEmail, reconcileRestock, dispatchMode } from "../../../_restock-engine.js";
import { consoleImage } from "../../../../public/catalogue.js";

const products = new Map(restockProducts.map(product => [product.sku, product]));

export async function onRequestGet({ request, env }) {
  try { await requireAdmin(request, env); } catch { return restockError("Unauthorized", 401); }
  const product = products.get(new URL(request.url).searchParams.get("sku"));
  if (!product) return restockError("Unknown SKU.");
  const photo = consoleImage(product.edition, product.colour);
  const preview = renderRestockEmail(product, { photo, price: product.price },
    "https://shoppocketretro.com" + unsubscribePage, env.RESTOCK_SENDER_MAILING_ADDRESS || "[Approved sender address required]");
  return new Response(preview.html.replace("<h1 style=", '<p style="font-weight:bold">PREVIEW · listed price and reference image</p><h1 style='), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store",
      "Content-Security-Policy": "default-src 'none'; img-src https://shoppocketretro.com; style-src 'unsafe-inline'; sandbox" },
  });
}

export async function onRequestPost({ request, env }) {
  try { await requireAdmin(request, env); } catch { return restockError("Unauthorized", 401); }
  if (!isSameOriginJSON(request)) return restockError("Use the Pocket Retro admin page.", 403);
  const data = await readRestockJSON(request);
  if (!products.has(data?.sku) || data.confirm !== "SEND RESTOCK " + data.sku) return restockError("Explicit SKU confirmation is required.");
  if (!dispatchMode(env)) return restockError("Dispatch is disabled until production acceptance.", 409);
  try { return restockJSON(await reconcileRestock(env, request, data.sku)); }
  catch { return restockError("Dispatch unavailable.", 503); }
}
