import { gamingBundles, isComingSoonAccessory } from "../public/bundle-collection.js";
import { directAccessories } from "../public/direct-accessories.js";
import { accessories, colours, editions, imageURL, consoleImage, localConsoleImage } from "../public/catalogue.js";

export const variantIdPattern = /^gid:\/\/shopify\/ProductVariant\/\d+$/;
const productIdPattern = /^gid:\/\/shopify\/Product\/\d+$/;

export const storefrontVersion = "2026-04";
export const shopQuery = `query PocketRetroShop { shop { name } }`;

export class CommerceError extends Error {
  constructor(message, status, diagnostic) {
    super(message);
    this.status = status;
    this.diagnostic = diagnostic;
  }
}

export function logShopify(operation, category, details = {}) {
  // Callers supply fixed labels, numeric statuses/counts, or a validated API version.
  // Never log request objects, upstream bodies, GraphQL messages or variables.
  console[category === "ok" ? "info" : "warn"](JSON.stringify({
    service: "shopify-storefront", apiVersion: storefrontVersion, operation, category, ...details,
  }));
}

const productionShop = {
  domain: "3hny9f-0h.myshopify.com",
  products: { dual: "gid://shopify/Product/16001732673781" },
  sellsDirectAccessories: true,
};
const previewShop = {
  domain: "pocket-retro-preview.myshopify.com",
  products: { dual: "gid://shopify/Product/15609985794268" },
};

function deployedShop(request, env) {
  if (!request) return null;
  const { hostname } = new URL(request.url);
  if (["shoppocketretro.com", "www.shoppocketretro.com", "pocket-retro-commerce.pages.dev"].includes(hostname))
    return productionShop;
  if (!hostname.endsWith(".pocket-retro-commerce.pages.dev")) return null;
  // Pages supplies branch metadata for immutable deployment URLs.
  return env.CF_PAGES_BRANCH === "main" ? productionShop : previewShop;
}

export function shopifyConfig(env, request) {
  const domain = typeof env.SHOPIFY_STORE_DOMAIN === "string" ? env.SHOPIFY_STORE_DOMAIN.trim().toLowerCase() : "";
  const token = typeof env.SHOPIFY_STOREFRONT_PRIVATE_TOKEN === "string" ? env.SHOPIFY_STOREFRONT_PRIVATE_TOKEN.trim() : "";
  const deployment = deployedShop(request, env);
  if (deployment && domain !== deployment.domain) return null;
  if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(domain) || !token) return null;
  return {
    domain,
    token,
    deployment,
    cartEnabled: env.SHOPIFY_CART_ENABLED === "true",
    purchasingEnabled: env.SHOPIFY_PURCHASING_ENABLED === "true",
  };
}

function upstreamFailure(operation, category, details) {
  logShopify(operation, category, details);
  return new CommerceError("Shopify is temporarily unavailable. Please try again.", 502, category);
}

function onlyMissingCatalogueNodes(result) {
  return Array.isArray(result.data?.nodes) && result.errors.every(error => {
    const [field, index] = Array.isArray(error?.path) ? error.path : [];
    return field === "nodes" && Number.isInteger(index) && index >= 0 &&
      result.data.nodes[index] === null &&
      ["NOT_FOUND", "RESOURCE_NOT_FOUND"].includes(error.extensions?.code);
  });
}

export async function storefront(config, request, query, variables) {
  const operation = query === catalogueQuery ? "catalogue" : query === shopQuery ? "shop" : "cart";
  const headers = {
    "content-type": "application/json",
    "Shopify-Storefront-Private-Token": config.token,
  };
  const ip = request.headers.get("CF-Connecting-IP");
  if (ip) headers["Shopify-Storefront-Buyer-IP"] = ip;
  const signal = AbortSignal.timeout(8000);
  let response;
  try {
    response = await fetch(`https://${config.domain}/api/${storefrontVersion}/graphql.json`, {
      method: "POST", headers, body: JSON.stringify({ query, variables }), redirect: "manual", signal,
    });
  } catch {
    throw upstreamFailure(operation, signal.aborted ? "timeout" : "network");
  }
  if (!response.ok) {
    const category = [401, 403].includes(response.status) ? "http_auth"
      : response.status >= 300 && response.status < 400 ? "http_redirect" : "http";
    throw upstreamFailure(operation, category, { status: response.status });
  }
  const servedVersion = response.headers.get("x-shopify-api-version");
  if (servedVersion && /^\d{4}-(01|04|07|10)$/.test(servedVersion) && servedVersion !== storefrontVersion)
    logShopify(operation, "version_mismatch", { servedVersion });
  let result;
  try {
    result = await response.json();
  } catch {
    throw upstreamFailure(operation, signal.aborted ? "timeout" : "invalid_response");
  }
  if (result?.errors?.length) {
    if (operation !== "catalogue" || !onlyMissingCatalogueNodes(result)) {
      const denied = result.errors.some(error => ["ACCESS_DENIED", "FORBIDDEN", "UNAUTHORIZED"].includes(error?.extensions?.code));
      throw upstreamFailure(operation, denied ? "graphql_auth" : "graphql", { errorCount: result.errors.length });
    }
    logShopify(operation, "unavailable_nodes", { errorCount: result.errors.length });
  }
  if (!result?.data || (operation === "catalogue" && !Array.isArray(result.data.nodes)) ||
      (operation === "shop" && typeof result.data.shop?.name !== "string"))
    throw upstreamFailure(operation, "invalid_response");
  return result.data;
}

export async function probeShop(config, request) {
  try {
    await storefront(config, request, shopQuery);
    logShopify("shop", "ok");
    return true;
  } catch {
    return false;
  }
}

export const catalogueQuery = `
  query PocketRetroCatalogue($ids: [ID!]!) @inContext(country: CA) {
    nodes(ids: $ids) {
      ... on ProductVariant { id availableForSale price { amount currencyCode } image { url altText } }
      ... on Product {
        id
        variants(first: 50) {
          nodes {
            id
            availableForSale
            selectedOptions { name value }
            price { amount currencyCode }
            image { url altText }
          }
        }
      }
    }
  }
`;

export function cadCents(price) {
  if (price?.currencyCode !== "CAD" || !/^\d+(\.\d{1,2}0*)?$/.test(price.amount)) return null;
  const cents = Math.round(Number(price.amount) * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

export function parseProductMappings(value) {
  const mappings = typeof value === "string" ? JSON.parse(value || "{}") : value ?? {};
  if (!mappings || typeof mappings !== "object" || Array.isArray(mappings)) throw Error("Expected a mapping object");
  const current = Object.fromEntries(Object.entries(mappings).filter(([key]) => !["lite", "standard"].includes(key)));
  for (const [key, id] of Object.entries(current)) {
    const valid = typeof id === "string" && (Object.hasOwn(editions, key) ? productIdPattern.test(id)
      : Object.hasOwn(accessories, key) && variantIdPattern.test(id));
    if (!valid) throw Error("Invalid mapping entry");
  }
  if (new Set(Object.values(current)).size !== Object.keys(current).length) throw Error("Duplicate mapping ID");
  return current;
}

export async function catalogue(config, env, request) {
  let mappings;
  try {
    mappings = parseProductMappings(env.SHOPIFY_PRODUCT_IDS);
    if (config.deployment && Object.entries(config.deployment.products).some(([edition, id]) => mappings[edition] !== id))
      throw Error("Console mapping does not match the deployed store");
  } catch {
    logShopify("catalogue", "configuration", { setting: "SHOPIFY_PRODUCT_IDS" });
    throw new CommerceError("Shopify catalogue configuration is unavailable.", 503, "configuration");
  }
  // These product IDs only exist in the live store.
  const direct = config.deployment?.sellsDirectAccessories ? Object.entries(directAccessories) : [];
  const kit = config.deployment?.sellsDirectAccessories ? gamingBundles.kit : null;
  const ids = [...Object.values(mappings), ...direct.map(([, item]) => item.productId), ...(kit ? [kit.productId] : [])];
  if (!ids.length) return [];
  const { nodes } = await storefront(config, request, catalogueQuery, { ids });
  const products = [];
  for (const [key, id] of Object.entries(mappings)) {
    const node = nodes.find(item => item?.id === id);
    if (!node || (Object.hasOwn(editions, key) && !Array.isArray(node.variants?.nodes))) continue;
    const edition = editions[key];
    if (edition) {
      for (const colour of edition.colours) {
        const [label] = colours[colour];
        const matches = node.variants.nodes.filter(variant => variant?.selectedOptions?.some(option =>
          /^(color|colour)$/i.test(option.name.trim()) && option.value.trim().toLowerCase() === label.toLowerCase()));
        // Ambiguous colour mappings require a catalogue correction before sale.
        if (matches.length !== 1) continue;
        const variant = matches[0];
        const price = cadCents(variant.price);
        if (price == null || !variantIdPattern.test(variant.id)) continue;
        products.push({
          id: variant.id, edition: key, colour, name: `${edition.name} · ${label}`,
          description: edition.features.join(" · "), price_cents: price,
          available: variant.availableForSale === true,
          image: consoleImage(key, colour, variant.image),
        });
      }
    } else {
      if (isComingSoonAccessory(key)) continue;
      const [name, description, image] = accessories[key];
      const price = cadCents(node.price);
      if (price == null) continue;
      products.push({
        id, accessory: key, name, description, price_cents: price,
        available: node.availableForSale === true,
        image: imageURL(node.image?.url) || "/images/" + image,
      });
    }
  }
  for (const [key, item] of direct) {
    const node = nodes.find(entry => entry?.id === item.productId);
    for (const variant of node?.variants?.nodes || []) {
      const price = cadCents(variant?.price);
      if (price == null || !variantIdPattern.test(variant.id)) continue;
      const choice = (variant.selectedOptions || []).map(option => option.value).join(" / ");
      products.push({
        id: variant.id, direct: key, choice, name: `${item.name} · ${choice}`, description: item.description,
        price_cents: price, available: variant.availableForSale === true, image: imageURL(variant.image?.url),
      });
    }
  }
  for (const variant of nodes.find(entry => kit && entry?.id === kit.productId)?.variants?.nodes || []) {
    const choice = (variant.selectedOptions || [])[0]?.value || "";
    const colour = editions.dual.colours.find(key => colours[key][0] === choice);
    const price = cadCents(variant.price);
    if (!colour || price == null || !variantIdPattern.test(variant.id)) continue;
    products.push({
      id: variant.id, kit: "protected", colour, name: `${kit.name} · ${choice}`, description: kit.blurb,
      price_cents: price, available: variant.availableForSale === true, image: localConsoleImage("dual", colour),
    });
  }
  return products;
}
