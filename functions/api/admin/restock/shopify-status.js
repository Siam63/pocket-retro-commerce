import { requireAdmin } from "../../../_lib.js";
import { restockError, restockJSON } from "../../../_restock.js";
import { restockShopifyStatus } from "../../../_restock-shopify.js";

export async function shopifyStatus(request, env, { authorize = requireAdmin, check = restockShopifyStatus } = {}) {
  try { await authorize(request, env); } catch { return restockError("Unauthorized", 401); }
  const result = await check(request, env);
  return restockJSON(result, result.status ? 200 : 503);
}

export const onRequestGet = ({ request, env }) => shopifyStatus(request, env);
