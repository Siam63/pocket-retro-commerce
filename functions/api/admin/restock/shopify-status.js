import { requireAdmin } from "../../../_lib.js";
import { restockError, restockJSON } from "../../../_restock.js";
import { restockAdminQuery } from "../../../_restock-shopify.js";

const identity = `query RestockInstallationStatus {
  shop { myshopifyDomain plan { partnerDevelopment } }
  currentAppInstallation { accessScopes { handle } }
}`;

export async function onRequestGet({ request, env }) {
  try { await requireAdmin(request, env); } catch { return restockError("Unauthorized", 401); }
  const result = await restockAdminQuery(env, identity, {});
  return result ? restockJSON({ status: "production_installation_verified" })
    : restockError("Shopify installation, store identity or read scopes could not be verified.", 503);
}
