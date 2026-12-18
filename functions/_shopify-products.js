import { json } from "./_lib.js";
import { catalogue, logShopify, probeShop, shopifyConfig } from "./_shopify.js";

export async function onRequestGet({ env, request, waitUntil }) {
  const config = shopifyConfig(env, request);
  if (!config) {
    logShopify("catalogue", "configuration", { setting: "store_domain_or_private_token" });
    return json({ products: [], status: "unconfigured", cartEnabled: false });
  }
  try {
    const products = await catalogue(config, env, request);
    return json({ products, status: "ready", cartEnabled: config.cartEnabled, purchasingEnabled: config.purchasingEnabled });
  } catch (error) {
    if (!error.diagnostic) logShopify("catalogue", "unexpected");
    // Run an independent read-only check in branch previews. It never writes to Shopify or D1.
    if (error.status === 502 && waitUntil && env.CF_PAGES_BRANCH && env.CF_PAGES_BRANCH !== "main" &&
        new URL(request.url).hostname.endsWith(".pages.dev") && !config.cartEnabled && !config.purchasingEnabled)
      waitUntil(probeShop(config, request));
    return json({ products: [], status: "offline", cartEnabled: false }, 503);
  }
}
