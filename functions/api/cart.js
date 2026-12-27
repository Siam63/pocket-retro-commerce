import { gamingBundles, isComingSoonAccessory } from "../../public/bundle-collection.js";
import { checkoutAttribution, metaAttribute, metaRequestConfig } from "../_meta.js";
import { shopifyStorefrontEnabled } from "../_commerce-mode.js";
import { fail, json } from "../_lib.js";
import { colours, editions, consoleImage, imageURL, localConsoleImage } from "../../public/catalogue.js";
import { offer, offerActive } from "../../public/shopify-stage/offer.js";
import { cadCents, catalogue, CommerceError, parseProductMappings, shopifyConfig, storefront, variantIdPattern } from "../_shopify.js";

const cookieName = "pr_shopify_cart";
const limit = 50;
// Online orders ship within Canada only. Pricing a cart for the visitor's location
// makes Shopify hold consoles at zero quantity for anyone browsing from elsewhere.
const shipsTo = "CA";
const fields = `
  fragment PocketRetroCartFields on Cart {
    id
    attributes { key value }
    totalQuantity
    buyerIdentity { countryCode }
    discountCodes { code applicable }
    cost { subtotalAmount { amount currencyCode } totalAmount { amount currencyCode } }
    lines(first: ${limit}) {
      pageInfo { hasNextPage }
      nodes {
        id
        quantity
        cost { totalAmount { amount currencyCode } }
        discountAllocations {
          discountedAmount { amount currencyCode }
          ... on CartAutomaticDiscountAllocation { title }
        }
        merchandise {
          ... on ProductVariant {
            id title availableForSale image { url altText }
            product { id title }
          }
        }
      }
    }
  }
`;

export const cartQuery = `
  query PocketRetroCart($id: ID!) { cart(id: $id) { ...PocketRetroCartFields } }
  ${fields}
`;
export const checkoutQuery = `
  query PocketRetroCheckout($id: ID!) { cart(id: $id) { checkoutUrl ...PocketRetroCartFields } }
  ${fields}
`;
export const mutations = {
  cartBuyerIdentityUpdate: ["$cartId: ID!, $buyerIdentity: CartBuyerIdentityInput!", "cartId: $cartId, buyerIdentity: $buyerIdentity"],
  cartCreate: ["$input: CartInput!", "input: $input"],
  cartLinesAdd: ["$cartId: ID!, $lines: [CartLineInput!]!", "cartId: $cartId, lines: $lines"],
  cartLinesUpdate: ["$cartId: ID!, $lines: [CartLineUpdateInput!]!", "cartId: $cartId, lines: $lines"],
  cartLinesRemove: ["$cartId: ID!, $lineIds: [ID!]!", "cartId: $cartId, lineIds: $lineIds"],
  cartDiscountCodesUpdate: ["$cartId: ID!, $discountCodes: [String!]!", "cartId: $cartId, discountCodes: $discountCodes"],
};
export function mutationQuery(operation) {
  const [types, args] = mutations[operation];
  return `mutation PocketRetroCartMutation(${types}) {
    ${operation}(${args}) {
      cart { ...PocketRetroCartFields }
      userErrors { code }
      warnings { code }
    }
  } ${fields}`;
}

function cartId(request) {
  const value = request.headers.get("cookie")?.match(/(?:^|;\s*)pr_shopify_cart=([^;]+)/)?.[1];
  if (!value) return null;
  try {
    const id = decodeURIComponent(value);
    return id.startsWith("gid://shopify/Cart/") && id.length < 1500 ? id : null;
  } catch {
    return null;
  }
}

function cartLinePhoto(variant) {
  if (variant.product.id === gamingBundles.kit.productId) {
    const colour = editions.dual.colours.find(key => colours[key][0] === variant.title);
    return { kit: true, image: localConsoleImage('dual', colour) };
  }
  const edition = ['R36S Dual RAM Edition', 'R36S Original'].includes(variant.product.title) ? 'dual' : null;
  if (!edition) return { image: imageURL(variant.image?.url) };
  const colour = editions[edition].colours.find(key => colours[key][0] === variant.title);
  return { edition, colour, image: consoleImage(edition, colour, variant.image) };
}

// Shopify keeps an item it cannot supply as a line with zero quantity. That line
// cannot be bought, changed or removed, so leave it out of the cart.
function withoutEmptyLines(cart) {
  return cart && { ...cart, lines: { ...cart.lines, nodes: cart.lines.nodes.filter(line => line.quantity > 0) } };
}

async function loadCart(config, request, query, id) {
  let { cart } = await storefront(config, request, query, { id });
  const country = cart?.buyerIdentity?.countryCode;
  if (country && country !== shipsTo) {
    const moved = (await storefront(config, request, mutationQuery("cartBuyerIdentityUpdate"),
      { cartId: id, buyerIdentity: { countryCode: shipsTo } })).cartBuyerIdentityUpdate;
    if (moved.userErrors.length || !moved.cart) throw new CommerceError("Unable to update your cart. Please try again.", 502);
    cart = { ...cart, ...moved.cart };
  }
  return withoutEmptyLines(cart);
}

// Name automatic savings, such as the 2-Player Bundle, on the lines they reduce.
function automaticSavings(line) {
  return (line.discountAllocations || []).flatMap(({ title, discountedAmount }) => {
    const amount = cadCents(discountedAmount);
    return title && amount ? [{ title, amount }] : [];
  });
}

function snapshot(cart, config) {
  if (!cart) return null;
  if (cart.lines.pageInfo.hasNextPage)
    throw new CommerceError("This cart exceeds the storefront line limit. Contact Pocket Retro for help.", 409);
  return {
    quantity: cart.totalQuantity,
    country: cart.buyerIdentity?.countryCode || shipsTo,
    codes: cart.discountCodes,
    subtotal: cadCents(cart.cost.subtotalAmount),
    total: cadCents(cart.cost.totalAmount),
    currency: cart.cost.totalAmount.currencyCode,
    lines: cart.lines.nodes.map(line => {
      const variant = line.merchandise;
      const retired = /^(?:R36S )?(?:Standard|Lite) Edition(?:\s|$)/i.test(variant.product.title) ||
        ["gid://shopify/Product/16001732542709", "gid://shopify/Product/16008281358581", "gid://shopify/Product/15609985859804"].includes(variant.product.id);
      const photo = cartLinePhoto(variant);
      return {
        id: line.id,
        variantId: variant.id,
        quantity: line.quantity,
        available: !config.heldVariants.has(variant.id) && !retired && (!photo.edition || Boolean(photo.colour)) && variant.availableForSale === true,
        ...(retired ? { retired: true } : {}),
        name: [retired ? 'Discontinued console' : photo.edition ? editions.dual.name : variant.product.title, variant.title === "Default Title" ? "" : variant.title].filter(Boolean).join(" · "),
        ...photo,
        total: cadCents(line.cost.totalAmount),
        savings: automaticSavings(line),
      };
    }),
  };
}

function reply(config, cart, { checkoutUrl, notice, error, status = 200, setCookie = false } = {}) {
  const response = json({
    cart: snapshot(cart, config),
    cartEnabled: Boolean(config?.cartEnabled),
    purchasingEnabled: Boolean(config?.cartEnabled && config.purchasingEnabled),
    checkoutUrl,
    notice,
    error,
  }, status);
  if (setCookie) {
    const age = cart ? 14 * 24 * 60 * 60 : 0;
    response.headers.append("set-cookie", `${cookieName}=${cart ? encodeURIComponent(cart.id) : ""}; Path=/api/cart; Max-Age=${age}; Secure; HttpOnly; SameSite=Lax`);
  }
  return response;
}

function cartConfig(env, request) {
  const config = shopifyConfig(env, request);
  if (!config) return null;
  try {
    const mappings = parseProductMappings(env.SHOPIFY_PRODUCT_IDS);
    const heldVariants = new Set(Object.entries(mappings)
      .filter(([key]) => isComingSoonAccessory(key)).map(([, id]) => id));
    return { ...config, heldVariants };
  } catch {
    throw new CommerceError("Shopify catalogue configuration is unavailable.", 503);
  }
}

function failure(error) {
  return error instanceof CommerceError ? fail(error.message, error.status)
    : fail("Unable to access your Shopify cart. Please try again.", 502);
}

export function checkedURL(url, config, env) {
  try {
    const target = new URL(url);
    const allowed = [config.domain];
    if (!config.deployment) allowed.push(env.SHOPIFY_CHECKOUT_HOST?.trim().toLowerCase());
    if (target.protocol === "https:" && allowed.includes(target.host) && !target.username && !target.password)
      return target.href;
  } catch {}
  throw new CommerceError("Checkout is currently unavailable. Contact Pocket Retro for help.", 503);
}

// The item is already in the cart, so a discount problem must not lose it.
async function applyOffer(config, request, id) {
  try {
    const { cart } = (await storefront(config, request, mutationQuery("cartDiscountCodesUpdate"),
      { cartId: id, discountCodes: [offer.code] })).cartDiscountCodesUpdate;
    return cart?.discountCodes.some(item => item.applicable) ? cart : null;
  } catch {
    return null;
  }
}

export async function onRequestGet({ request, env }) {
  if (!shopifyStorefrontEnabled(env)) return fail("Shopify cart is unavailable.", 404);
  try {
    const config = cartConfig(env, request);
    if (!config) return fail("The shopping cart is currently unavailable.", 503);
    const id = cartId(request);
    if (!config.cartEnabled || !id) return reply(config, null);
    const cart = await loadCart(config, request, cartQuery, id);
    return reply(config, cart, { setCookie: !cart });
  } catch (error) {
    return failure(error);
  }
}

export async function onRequestPost({ request, env }) {
  if (!shopifyStorefrontEnabled(env)) return fail("Shopify cart is unavailable.", 404);
  try {
    if (request.headers.get("origin") !== new URL(request.url).origin ||
        !/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") || ""))
      return fail("Invalid cart request.", 403);

    const config = cartConfig(env, request);
    if (!config?.cartEnabled) return fail("The shopping cart is currently unavailable.", 503);

    const body = await request.json().catch(() => null);
    const { action, variantId, bundleId, pairId, lineId, quantity, expectedQuantity, code } = body || {};
    if (!["add", "update", "remove", "discount", "checkout"].includes(action) ||
        (action === "add" && (typeof variantId !== "string" || !variantIdPattern.test(variantId))) ||
        (bundleId !== undefined && (action !== "add" || typeof bundleId !== "string" || !variantIdPattern.test(bundleId))) ||
        (pairId !== undefined && (action !== "add" || bundleId !== undefined || typeof pairId !== "string" || !variantIdPattern.test(pairId))) ||
        (["update", "remove"].includes(action) && (typeof lineId !== "string" || lineId.length > 500 || !Number.isInteger(expectedQuantity) || expectedQuantity < 1)) ||
        (action === "update" && (!Number.isInteger(quantity) || quantity < 1 || quantity > 99)) ||
        (action === "discount" && (typeof code !== "string" || code.trim().length > 64)))
      return fail("Invalid cart request.");
    if (action === "checkout" && !config.purchasingEnabled)
      return fail("Checkout is paused while Pocket Retro verifies fulfillment and shipping.", 503);

    const id = cartId(request);
    // Adding needs both the cart and the catalogue. Fetch them together.
    const [cart, products] = await Promise.all([
      id ? loadCart(config, request, action === "checkout" ? checkoutQuery : cartQuery, id) : null,
      action === "add" ? catalogue(config, env, request) : null,
    ]);
    if (action !== "add" && !cart) return reply(config, null, {
      error: "Your cart has expired. Please add your items again.",
      status: 409,
      setCookie: Boolean(id),
    });
    const current = snapshot(cart, config);
    if (action === "checkout") {
      if (!current.lines.length || current.lines.some(line => !line.available || line.total == null) || current.total == null)
        return reply(config, cart, { error: "Review unavailable items before continuing to checkout.", status: 409 });
      if (config.deployment) {
        const available = new Set((await catalogue(config, env, request))
          .filter(product => product.available).map(product => product.id));
        if (current.lines.some(line => !available.has(line.variantId)))
          return reply(config, cart, { error: "Review unavailable items before continuing to checkout.", status: 409 });
      }
      const checkoutUrl = checkedURL(cart.checkoutUrl, config, env);
      if (metaRequestConfig(env,request)) {
        try {
          const attribute = await checkoutAttribution(request,env);
          const existing = cart.attributes || [];
          if (attribute || existing.some(item => item.key === metaAttribute)) {
            const result = await storefront(config, request, `mutation PocketRetroAttribution($id: ID!, $attributes: [AttributeInput!]!) {
              cartAttributesUpdate(cartId: $id, attributes: $attributes) { userErrors { code } }
            }`, {id:cart.id,attributes:[...existing.filter(item=>item.key!==metaAttribute), ...(attribute ? [attribute] : [])]});
            if (result.cartAttributesUpdate?.userErrors?.length) console.warn("meta tracking: Shopify attribution was not attached");
          }
        } catch { console.warn("meta tracking: checkout attribution unavailable"); }
      }
      return reply(config, cart, { checkoutUrl });
    }

    let operation;
    let variables = { cartId: cart?.id };
    if (action === "add") {
      const product = products.find(item => item.id === variantId && item.available);
      if (!product)
        return reply(config, cart, { error: "This selection is currently unavailable.", status: 409 });
      const lines = [{ merchandiseId: variantId, quantity: 1 }];
      if (bundleId) {
        const bundle = products.find(item => item.id === bundleId && item.accessory === "bundle" && item.available);
        if (!product.edition || !bundle)
          return reply(config, cart, { error: "The case and screen protector set is currently unavailable.", status: 409 });
        lines.push({ merchandiseId: bundleId, quantity: 1 });
      }
      if (pairId) {
        const second = products.find(item => item.id === pairId && item.available);
        if (!product.edition || !second?.edition)
          return reply(config, cart, { error: "One of these colours is currently unavailable. Choose another.", status: 409 });
        if (pairId === variantId) lines[0].quantity = 2;
        else lines.push({ merchandiseId: pairId, quantity: 1 });
      }
      const existing = cart?.lines.nodes || [];
      const quantityFor = item => existing.filter(line => line.merchandise.id === item.merchandiseId)
        .reduce((total, line) => total + line.quantity, 0);
      if (lines.some(item => quantityFor(item) + item.quantity > 99) ||
          existing.length + lines.filter(item => quantityFor(item) === 0).length > limit)
        return reply(config, cart, { error: "This selection would exceed the cart limit.", status: 409 });
      operation = cart ? "cartLinesAdd" : "cartCreate";
      variables = cart ? { ...variables, lines } : { input: { buyerIdentity: { countryCode: shipsTo }, lines } };
    } else if (action === "discount") {
      operation = "cartDiscountCodesUpdate";
      variables.discountCodes = code.trim() ? [code.trim()] : [];
    } else {
      const line = current.lines.find(item => item.id === lineId && item.quantity === expectedQuantity);
      if (!line)
        return reply(config, cart, { error: "This item has changed. Review your cart and try again.", status: 409 });
      if (action === "update" && quantity > line.quantity && !line.available) {
        const error = line.edition && !line.colour
          ? "This edition does not support the selected colour."
          : "This selection is currently unavailable.";
        return reply(config, cart, { error, status: 409 });
      }
      operation = action === "remove" ? "cartLinesRemove" : "cartLinesUpdate";
      if (action === "remove") variables.lineIds = [lineId];
      else variables.lines = [{ id: lineId, quantity }];
    }
    let result = (await storefront(config, request, mutationQuery(operation), variables))[operation];
    if (result.userErrors.length || !result.cart)
      return reply(config, result.cart || cart, {
        error: "Shopify could not complete that change. Review your cart or try a different quantity.",
        status: 409,
        setCookie: Boolean(result.cart && (!cart || result.cart.id !== cart.id)),
      });
    result = { ...result, cart: withoutEmptyLines(result.cart) };
    const pairBroken = pairId && [variantId, pairId].some(id => !result.cart.lines.nodes.some(line => line.merchandise.id === id));
    const soldOut = action === "add" && !result.cart.lines.nodes.some(line => line.merchandise.id === variantId);
    // The cart already says when a code does not apply, and an empty cart has nothing to review.
    const warnings = (result.warnings || []).filter(({ code }) =>
      action === "add" || (result.cart.lines.nodes.length && !code.startsWith("DISCOUNT_")));
    const notice = pairBroken ? "One of these colours just sold out, so your bundle is incomplete. Review your cart."
      : !warnings.length ? undefined
      : soldOut ? "This item just sold out, so it was not added to your cart."
      : "Shopify adjusted your cart. Review your items and quantities.";
    const setCookie = !cart || result.cart.id !== cart.id;
    if (action === "add" && body.offer === true && offerActive() && result.cart.lines.nodes.length &&
        !result.cart.discountCodes.some(item => item.applicable)) {
      const discounted = await applyOffer(config, request, result.cart.id);
      if (!discounted) return reply(config, result.cart, { setCookie,
        notice: notice || `Your item was added, but the ${offer.percent}% offer did not apply. Try code ${offer.code} in your cart.` });
      result = { ...result, cart: discounted };
    }
    return reply(config, result.cart, { notice, setCookie });
  } catch (error) {
    return failure(error);
  }
}
