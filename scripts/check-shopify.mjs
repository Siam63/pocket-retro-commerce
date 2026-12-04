import { logShopify, probeShop, shopifyConfig } from "../functions/_shopify.js";

const config = shopifyConfig(process.env);
if (!config) {
  logShopify("shop", "configuration", { setting: "store_domain_or_private_token" });
  process.exitCode = 1;
} else {
  const ok = await probeShop(config, new Request("https://localhost"));
  process.exitCode = ok ? 0 : 1;
}
