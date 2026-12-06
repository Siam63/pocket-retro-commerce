import { colours, editions } from "../public/catalogue.js";

export const consentVersion = "variant-restock-v1";
export const unsubscribePage = "/restock-unsubscribe.html";

export function restockProduct(edition, colour) {
  if (!Object.hasOwn(editions, edition) || !editions[edition].colours.includes(colour)) return null;
  const skuEdition = edition === "standard" ? "STD" : edition.toUpperCase();
  const skuColour = colour === "transparent-red" ? "TRANSRED" : colour.replaceAll("-", "").toUpperCase();
  return { edition, colour, sku: `PR-R36S-${skuEdition}-${skuColour}`, price: editions[edition].price,
    label: `${editions[edition].name} · ${colours[colour][0]}` };
}

export const restockProducts = Object.entries(editions).flatMap(([edition, info]) =>
  info.colours.map(colour => restockProduct(edition, colour)));

const encoder = new TextEncoder();

export async function restockHash(value) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function hmacKey(secret, usages) {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, usages);
}

export async function matchingSecret(supplied, expected) {
  if (typeof expected !== "string" || expected.length < 32 || !supplied || supplied.length > 256) return false;
  const key = await hmacKey(expected, ["sign", "verify"]);
  const proof = await crypto.subtle.sign("HMAC", key, encoder.encode(expected));
  return crypto.subtle.verify("HMAC", key, proof, encoder.encode(supplied));
}

export function restockJSON(data, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}

export function restockError(error, status = 400) {
  return restockJSON({ error }, status);
}

export function isSameOriginJSON(request) {
  return request.headers.get("Origin") === new URL(request.url).origin &&
    /^application\/json(?:\s*;|$)/i.test(request.headers.get("Content-Type") || "");
}

export async function readRestockBody(request, limit = 4096) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
  } catch {
    return null;
  }
}

export async function readRestockJSON(request) {
  try {
    const data = JSON.parse(await readRestockBody(request));
    return data && typeof data === "object" && !Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

function cleanEmail(value) {
  if (typeof value !== "string") return "";
  const email = value.trim().toLowerCase();
  if (email.length > 180 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(email)) return "";
  const local = email.split("@")[0];
  return local.startsWith(".") || local.endsWith(".") || local.includes("..") ? "" : email;
}

const epoch = () => Math.floor(Date.now() / 1000);
const changeCount = result => Number(result.meta?.changes || 0);

async function consumeRate(db, key, minute, cap) {
  const fingerprint = await restockHash(key + ":" + Math.floor(minute / 60));
  const result = await db.prepare(`
    INSERT INTO restock_rate_limits(fingerprint,bucket,hits) VALUES (?, ?, 1)
    ON CONFLICT(fingerprint,bucket) DO UPDATE SET hits = hits + 1 WHERE hits < ?
  `).bind(fingerprint, minute, cap).run();
  return changeCount(result) === 1;
}

export async function subscribe(request, env) {
  if (env.RESTOCK_COLLECTION_DISABLED === "true") return restockError("Restock alerts are temporarily unavailable.", 503);
  if (!isSameOriginJSON(request)) return restockError("Submit this form from the Pocket Retro site.", 403);
  const data = await readRestockJSON(request);
  const product = data && restockProduct(data.edition, data.colour);
  const email = cleanEmail(data?.email);
  if (!product || !email || data.consent !== true || data.website ||
      !Number.isSafeInteger(data.quantity) || data.quantity < 1 || data.quantity > 20 ||
      !["catalogue", "shopify"].includes(data.source) || !["CA","US"].includes(data.market)) {
    return restockError("Enter a valid email, select a quantity from 1 to 20, and confirm your consent.");
  }
  try {
    const now = epoch();
    const ip = request.headers.get("CF-Connecting-IP") || "local";
    if (!await consumeRate(env.DB, "signup:" + ip, Math.floor(now / 3600) * 60, 48)) {
      return restockError("Too many requests. Please try again later.", 429);
    }
    await env.DB.prepare("DELETE FROM restock_rate_limits WHERE bucket < ?").bind(Math.floor(now / 60) - 1440).run();
    const id = crypto.randomUUID();
    const token = crypto.randomUUID() + crypto.randomUUID();
    const digest = await restockHash(token);
    // A duplicate gets the same response shape and leaves the original consent and quantity intact.
    await env.DB.prepare(`
      INSERT INTO restock_subscriptions(id,email,edition,colour,sku,market,quantity,consent_at,consent_version,source,created_at,unsubscribe_hash)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING
    `).bind(id, email, product.edition, product.colour, product.sku, data.market, data.quantity, now, consentVersion, data.source, now, digest).run();
    return restockJSON({ ok: true, cancellationPath: unsubscribePage + "#" + id + "." + token });
  } catch {
    return restockError("Restock alerts are temporarily unavailable.", 503);
  }
}

export async function emailUnsubscribeToken(env, id) {
  const key = await hmacKey(env.RESTOCK_UNSUBSCRIBE_SECRET, ["sign"]);
  const digest = await crypto.subtle.sign("HMAC", key, encoder.encode(id));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function unsubscribe(request, env) {
  if (!isSameOriginJSON(request)) return restockError("Submit this form from the Pocket Retro site.", 403);
  const data = await readRestockJSON(request);
  const candidate = typeof data?.key === "string" ? data.key : "";
  const match = /^([a-f0-9-]{36})\.([a-f0-9-]{64,72})$/.exec(candidate);
  if (!match) return restockError("This cancellation link is invalid.");
  const [, id, token] = match;
  try {
    const now = epoch();
    const digest = await restockHash(token);
    const signed = typeof env.RESTOCK_UNSUBSCRIBE_SECRET === "string" && env.RESTOCK_UNSUBSCRIBE_SECRET.length >= 32 &&
      await matchingSecret(token, await emailUnsubscribeToken(env, id));
    const result = await env.DB.prepare(`
      UPDATE restock_subscriptions SET status = 'unsubscribed', unsubscribed_at = ?
      WHERE id = ? AND status != 'unsubscribed' AND (unsubscribe_hash = ? OR ? = 1)
    `).bind(now, id, digest, Number(signed)).run();
    if (changeCount(result)) await env.DB.prepare(`
      UPDATE restock_outbox SET status = 'cancelled', updated_at = ?
      WHERE subscription_id = ? AND status IN ('queued','failed')
    `).bind(now, id).run();
    return restockJSON({ ok: true });
  } catch {
    return restockError("Unable to cancel right now. Please retry.", 503);
  }
}
