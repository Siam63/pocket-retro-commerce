import { json } from "../_lib.js";
import { catalogue, shopifyConfig } from "../_shopify.js";

export async function onRequestGet({ env, request }) {
  const config = shopifyConfig(env);
  if (!config) return json({ products: [], status: "unconfigured", cartEnabled: false });
  try {
    const products = await catalogue(config, env, request);
    return json({ products, status: "ready", cartEnabled: config.cartEnabled });
  } catch {
    return json({ products: [], status: "offline", cartEnabled: false }, 503);
  }
}
