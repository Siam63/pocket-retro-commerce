import { matchingSecret, restockError, restockJSON, restockProducts } from "../../_restock.js";
import { dispatchMode, reconcileRestock } from "../../_restock-engine.js";

async function permitted(request, env) {
  const auth = request.headers.get("Authorization");
  return auth?.startsWith("Bearer ") && await matchingSecret(auth.slice(7), env.RESTOCK_RECONCILE_KEY);
}

export async function onRequestGet({ request, env }) {
  if (!await permitted(request, env)) return restockError("Unauthorized", 401);
  if (env.RESTOCK_AUTO_ENABLED !== "true" || !dispatchMode(env)) return restockError("Automatic dispatch is disabled.", 409);
  try {
    const releases = JSON.parse(env.RESTOCK_VERIFIED_RELEASES || "{}");
    const [active, signal] = await env.DB.batch([
      env.DB.prepare("SELECT DISTINCT sku FROM restock_subscriptions WHERE status='active'"),
      env.DB.prepare("SELECT DISTINCT inventory_item_id,location_id FROM restock_inventory_events WHERE received_at >= ? AND inventory_item_id IS NOT NULL").bind(Math.floor(Date.now()/1000)-3600),
    ]);
    const pending = new Set(active.results.map(row => row.sku));
    const eventKeys = new Set(signal.results.map(event => event.inventory_item_id + ":" + event.location_id));
    const skus = restockProducts.map(product => product.sku).filter(sku => pending.has(sku) && releases[sku]);
    const priority = sku => Number(eventKeys.has(String(releases[sku].inventoryItemId) + ":" + releases[sku].locationId?.split("/").at(-1)));
    return restockJSON({ skus: skus.sort((a,b) => priority(b)-priority(a)) });
  } catch { return restockError("Reconciliation plan unavailable.", 503); }
}

export async function onRequestPost({ request, env }) {
  if (!await permitted(request, env)) return restockError("Unauthorized", 401);
  if (env.RESTOCK_AUTO_ENABLED !== "true" || !dispatchMode(env)) return restockError("Automatic dispatch is disabled.", 409);
  const sku = new URL(request.url).searchParams.get("sku");
  if (!restockProducts.some(product => product.sku === sku)) return restockError("Unknown SKU.");
  try { return restockJSON(await reconcileRestock(env, request, sku)); }
  catch { return restockError("Reconciliation unavailable.", 503); }
}
