import { checkoutAttribution } from "../_meta.js";
import { checkedURL } from "./cart.js";
import { cadCents, shopifyConfig, storefront } from "../_shopify.js";
import { editions } from "../../public/catalogue.js";
import { restockHash } from "../_restock.js";

const host = "shoppocketretro.com";
const shop = "3hny9f-0h.myshopify.com";
const variantId = "gid://shopify/ProductVariant/68687044051189";
const sku = "PR-R36S-STD-BLACK";
const price = editions.standard.price;
const maxInviteLifetime = 24 * 60 * 60;
const cookie = "__Host-pr-private-checkout";
const tokenPattern = /^[0-9a-f]{64}$/;
const candidateQuery = `query PrivateCheckoutCandidate($id: ID!) @inContext(country: CA) {
  node(id: $id) { ... on ProductVariant { id sku availableForSale price { amount currencyCode } } }
}`;
const createCart = `mutation PrivateCheckoutCart($input: CartInput!) @inContext(country: CA) {
  cartCreate(input: $input) {
    userErrors { code }
    warnings { code }
    cart {
      checkoutUrl totalQuantity buyerIdentity { countryCode }
      cost { subtotalAmount { amount currencyCode } }
      lines(first: 2) {
        pageInfo { hasNextPage }
        nodes { quantity merchandise { ... on ProductVariant { id sku availableForSale } } }
      }
    }
  }
}`;

function reply(data, status = 200, session) {
  const headers = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };
  if (session) headers["Set-Cookie"] = `${cookie}=${session.token}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${session.maxAge}`;
  return Response.json(data, { status, headers });
}

function settings(request, env, now) {
  const expires = Number(env.PRIVATE_CHECKOUT_EXPIRES_AT);
  if (new URL(request.url).origin !== "https://" + host || env.CF_PAGES_BRANCH !== "main" ||
      env.PRIVATE_CHECKOUT_ENABLED !== "true" || env.SHOPIFY_PURCHASING_ENABLED !== "false" ||
      !tokenPattern.test(env.PRIVATE_CHECKOUT_INVITE_HASH || "") ||
      !Number.isSafeInteger(expires) || expires <= now || expires > now + maxInviteLifetime) return null;
  const config = shopifyConfig(env);
  return config?.domain === shop ? { config, hash: env.PRIVATE_CHECKOUT_INVITE_HASH, expires } : null;
}

async function authorizeSession(request, env, settings, now) {
  const token = request.headers.get("Cookie")?.match(/(?:^|;\s*)__Host-pr-private-checkout=([0-9a-f]{64})(?:;|$)/)?.[1];
  if (!token) return null;
  const hash = await restockHash(token);
  const row = await env.DB.prepare(`SELECT session_hash FROM private_checkout_sessions
    WHERE invitation_hash=? AND session_hash=? AND expires_at>? AND handed_off=0`).bind(settings.hash, hash, now).first();
  return row ? hash : null;
}

async function availability(request, config, query) {
  const { node } = await query(config, request, candidateQuery, { id: variantId });
  return node?.id === variantId && node.sku === sku && node.availableForSale === true && cadCents(node.price) === price
    ? reply({ status: "available", priceCents: price })
    : reply({ error: "This console is currently unavailable." }, 409);
}

function usableCart(result) {
  const cart = result?.cart;
  const lines = cart?.lines?.nodes;
  return result?.userErrors?.length === 0 && result?.warnings?.length === 0 &&
    cart?.totalQuantity === 1 && cart.buyerIdentity?.countryCode === "CA" &&
    cadCents(cart.cost?.subtotalAmount) === price && cart.lines?.pageInfo?.hasNextPage === false &&
    lines?.length === 1 && lines[0].quantity === 1 && lines[0].merchandise?.id === variantId &&
    lines[0].merchandise.sku === sku && lines[0].merchandise.availableForSale === true;
}

export async function privateCheckout(request, env, { now = Math.floor(Date.now() / 1000), query = storefront } = {}) {
  const access = settings(request, env, now);
  if (!access) return reply({ error: "Private checkout is unavailable." }, 404);
  const denied = () => reply({ error: "Invitation or session unavailable." }, 403);
  try {
    if (request.method === "GET") {
      if (!await authorizeSession(request, env, access, now)) return denied();
      return await availability(request, access.config, query);
    }
    if (request.method !== "POST" || request.headers.get("Origin") !== "https://" + host ||
        !/^application\/json(?:\s*;|$)/i.test(request.headers.get("Content-Type") || "")) return denied();
    const reader = request.body?.getReader();
    if (!reader) return denied();
    let input = "";
    const decoder = new TextDecoder();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value.byteLength > 512) { await reader.cancel(); return denied(); }
      input += decoder.decode(value, { stream: true });
      if (input.length > 256) { await reader.cancel(); return denied(); }
    }
    const data = JSON.parse(input + decoder.decode());
    if (data?.action === "redeem" || data?.action === "verify") {
      if (Object.keys(data).length !== 2 || typeof data.invite !== "string" || !tokenPattern.test(data.invite) ||
          await restockHash(data.invite) !== access.hash) return denied();
      if (data.action === "verify") return await availability(request, access.config, query);
      const session = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, "0")).join("");
      const expires = Math.min(access.expires, now + 900);
      const row = await env.DB.prepare(`INSERT INTO private_checkout_sessions (invitation_hash,session_hash,expires_at)
        VALUES (?,?,?) ON CONFLICT(invitation_hash) DO NOTHING RETURNING invitation_hash`)
        .bind(access.hash, await restockHash(session), expires).first();
      return row ? reply({ status: "authorized" }, 200, { token: session, maxAge: expires - now }) : denied();
    }
    if (data?.action !== "checkout" || Object.keys(data).length !== 1) return denied();
    const session = await authorizeSession(request, env, access, now);
    if (!session) return denied();
    const claim = await env.DB.prepare(`UPDATE private_checkout_sessions SET handed_off=1
      WHERE invitation_hash=? AND session_hash=? AND expires_at>? AND handed_off=0 RETURNING session_hash`)
      .bind(access.hash, session, now).first();
    if (!claim) return denied();
    const attribution = await checkoutAttribution(request,env);
    const { cartCreate } = await query(access.config, request, createCart, {
      input: { ...(attribution ? {attributes:[attribution]} : {}), buyerIdentity: { countryCode: "CA" }, lines: [{ merchandiseId: variantId, quantity: 1 }] },
    });
    if (!usableCart(cartCreate)) return reply({ error: "Shopify could not prepare the approved cart. Contact Pocket Retro." }, 409);
    return reply({ checkoutUrl: checkedURL(cartCreate.cart.checkoutUrl, access.config, env) });
  } catch {
    return reply({ error: "Unable to prepare private checkout. Contact Pocket Retro." }, 503);
  }
}

export const onRequest = ({ request, env }) => privateCheckout(request, env);
