import { matchingSecret, restockError, restockJSON, restockProducts } from "../../_restock.js";
import { dispatchMode, reconcileRestock } from "../../_restock-engine.js";

export async function onRequestPost({ request, env }) {
  const auth = request.headers.get("Authorization");
  if (!auth?.startsWith("Bearer ") || !await matchingSecret(auth.slice(7), env.RESTOCK_RECONCILE_KEY)) return restockError("Unauthorized", 401);
  if (env.RESTOCK_AUTO_ENABLED !== "true" || !dispatchMode(env)) return restockError("Automatic dispatch is disabled.", 409);
  const sku = new URL(request.url).searchParams.get("sku");
  if (!restockProducts.some(product => product.sku === sku)) return restockError("Unknown SKU.");
  try { return restockJSON(await reconcileRestock(env, request, sku)); }
  catch { return restockError("Reconciliation unavailable.", 503); }
}
