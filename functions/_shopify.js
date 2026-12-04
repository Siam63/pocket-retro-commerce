import { accessories, colours, editions, imageURL } from "../public/catalogue.js";

export const variantIdPattern = /^gid:\/\/shopify\/ProductVariant\/\d+$/;
const productIdPattern = /^gid:\/\/shopify\/Product\/\d+$/;

export class CommerceError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export function shopifyConfig(env) {
  const domain = env.SHOPIFY_STORE_DOMAIN?.trim().toLowerCase();
  if (!domain || !/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(domain) || !env.SHOPIFY_STOREFRONT_PRIVATE_TOKEN?.trim())
    return null;
  return {
    domain,
    token: env.SHOPIFY_STOREFRONT_PRIVATE_TOKEN.trim(),
    cartEnabled: env.SHOPIFY_CART_ENABLED === "true",
    purchasingEnabled: env.SHOPIFY_PURCHASING_ENABLED === "true",
  };
}

export async function storefront(config, request, query, variables) {
  try {
    const headers = {
      "content-type": "application/json",
      "Shopify-Storefront-Private-Token": config.token,
    };
    const ip = request.headers.get("CF-Connecting-IP");
    if (ip) headers["Shopify-Storefront-Buyer-IP"] = ip;
    const response = await fetch(`https://${config.domain}/api/2026-04/graphql.json`, {
      method: "POST",
      headers,
      body: JSON.stringify({ query, variables }),
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw Error();
    const result = await response.json();
    if (!result.data || result.errors?.length) throw Error();
    return result.data;
  } catch {
    throw new CommerceError("Shopify is temporarily unavailable. Please try again.", 502);
  }
}

export const catalogueQuery = `
  query PocketRetroCatalogue($ids: [ID!]!) @inContext(country: CA) {
    nodes(ids: $ids) {
      ... on ProductVariant { id availableForSale price { amount currencyCode } image { url } }
      ... on Product {
        id
        variants(first: 50) {
          nodes {
            id
            availableForSale
            selectedOptions { name value }
            price { amount currencyCode }
            image { url }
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

export async function catalogue(config, env, request) {
  let mappings;
  try {
    mappings = JSON.parse(env.SHOPIFY_PRODUCT_IDS || "{}");
    if (!mappings || typeof mappings !== "object" || Array.isArray(mappings)) throw Error();
    for (const [key, id] of Object.entries(mappings)) {
      const valid = Object.hasOwn(editions, key) ? productIdPattern.test(id)
        : Object.hasOwn(accessories, key) && variantIdPattern.test(id);
      if (!valid) throw Error();
    }
    if (new Set(Object.values(mappings)).size !== Object.keys(mappings).length) throw Error();
  } catch {
    throw new CommerceError("Shopify catalogue configuration is unavailable.", 503);
  }
  const ids = Object.values(mappings);
  if (!ids.length) return [];
  const { nodes } = await storefront(config, request, catalogueQuery, { ids });
  const products = [];
  for (const [key, id] of Object.entries(mappings)) {
    const node = nodes.find(item => item?.id === id);
    if (!node) continue;
    const edition = editions[key];
    if (edition) {
      for (const colour of edition.colours) {
        const [label, , image] = colours[colour];
        const matches = node.variants.nodes.filter(variant => variant.selectedOptions.some(option =>
          /^(color|colour)$/i.test(option.name.trim()) && option.value.trim().toLowerCase() === label.toLowerCase()));
        // Ambiguous colour mappings require a catalogue correction before sale.
        if (matches.length !== 1) continue;
        const variant = matches[0];
        const price = cadCents(variant.price);
        if (price == null || !variantIdPattern.test(variant.id)) continue;
        products.push({
          id: variant.id, edition: key, colour, name: `R36S ${edition.name} · ${label}`,
          description: edition.features.join(" · "), price_cents: price,
          available: variant.availableForSale === true,
          image: imageURL(variant.image?.url) || (image ? "/images/" + image : ""),
        });
      }
    } else {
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
  return products;
}
