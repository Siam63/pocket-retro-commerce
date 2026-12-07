import { hasRestockShopifyCredentials, restockAdminQuery, restockShop } from "./_restock-shopify.js";
import { shopifyConfig, storefront } from "./_shopify.js";
import { consoleImage, imageURL, isIllustrativeConsoleImage } from "../public/catalogue.js";
import { emailUnsubscribeToken, hmacKey, restockProducts, unsubscribePage } from "./_restock.js";

const host = "https://shoppocketretro.com";
const time = () => Math.floor(Date.now() / 1000);
const batchSize = 10;
const retryWindow = 20 * 3600;
const secondsPerDay = 86400;
const shopPattern = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/;
const variantPattern = /^gid:\/\/shopify\/ProductVariant\/\d+$/;
const locationPattern = /^gid:\/\/shopify\/Location\/\d+$/;
const money = cents => "$" + (cents / 100).toFixed(2) + " CAD";

const MARKET = `query RestockMarket($id: ID!, $country: CountryCode!) @inContext(country: $country) {
  node(id: $id) { ... on ProductVariant { id sku availableForSale quantityAvailable
    price { amount currencyCode } image { url altText } } }
}`;
const PHYSICAL = `query RestockPhysical($id: ID!, $location: ID!) {
  shop { myshopifyDomain plan { partnerDevelopment } }
  currentAppInstallation { accessScopes { handle } }
  productVariant(id: $id) { id sku product { status } inventoryItem { tracked inventoryLevel(locationId: $location) {
    quantities(names: ["available"]) { name quantity } location { id isActive fulfillsOnlineOrders }
  } } }
}`;

export function dispatchMode(env) {
  const config = shopifyConfig(env);
  return Boolean(env.RESTOCK_DISPATCH_ENABLED === "true" && env.CF_PAGES_BRANCH === "main" &&
    env.SHOPIFY_STOREFRONT_ENABLED === "true" && config?.cartEnabled && config.purchasingEnabled &&
    restockShop(env) && hasRestockShopifyCredentials(env) && env.RESTOCK_EMAIL_SEND_KEY && env.RESTOCK_EMAIL_FROM &&
    env.RESTOCK_SENDER_MAILING_ADDRESS && env.RESTOCK_UNSUBSCRIBE_SECRET?.length >= 32);
}

function approvalFor(env, sku, market, now) {
  try {
    const approval = JSON.parse(env.RESTOCK_VERIFIED_RELEASES || "{}")[sku];
    if (!approval || !variantPattern.test(approval.variantId) || !locationPattern.test(approval.locationId) ||
        !Array.isArray(approval.markets) || !approval.markets.includes(market) ||
        !/^[a-z0-9_-]{1,80}$/i.test(approval.releaseKey || "") || !Number.isSafeInteger(approval.verifiedAt) ||
        approval.verifiedAt > now || now - approval.verifiedAt > secondsPerDay ||
        !Number.isSafeInteger(approval.maxUnits) || approval.maxUnits < 1 ||
        !imageURL(approval.verifiedImage)) return null;
    return approval;
  } catch { return null; }
}

export async function restockEligibility(env, request, product, market, now = time(), { admin = restockAdminQuery, marketQuery = storefront } = {}) {
  if (!dispatchMode(env)) return null;
  const approval = approvalFor(env, product.sku, market, now);
  if (!approval) return null;
  const config = shopifyConfig(env);
  const data = await admin(env, PHYSICAL, { id: approval.variantId, location: approval.locationId });
  const physical = data?.productVariant;
  const level = physical?.inventoryItem?.inventoryLevel;
  const physicalQuantity = level?.quantities?.find(item => item.name === "available")?.quantity;
  if (physical?.id !== approval.variantId || physical.sku !== product.sku || physical.product?.status !== "ACTIVE" ||
      !physical.inventoryItem?.tracked || level?.location?.id !== approval.locationId || !level.location.isActive || !level.location.fulfillsOnlineOrders ||
      (!Number.isSafeInteger(physicalQuantity) || physicalQuantity <= 0)) return null;
  const { node } = await marketQuery(config, request, MARKET, { id: approval.variantId, country: market });
  if (node?.id !== approval.variantId || node?.sku !== product.sku || !node.availableForSale ||
      (!Number.isSafeInteger(node.quantityAvailable) || node.quantityAvailable <= 0) || node.price?.currencyCode !== "CAD" ||
      !/^\d+(?:\.\d{1,2})?$/.test(node.price.amount)) return null;
  const [dollars, digits = ""] = node.price.amount.split(".");
  const price = Number(dollars) * 100 + Number(digits.padEnd(2, "0"));
  if (!Number.isSafeInteger(price) || price <= 0) return null;
  const photo = consoleImage(product.edition, product.colour, node.image);
  if (!photo || photo !== imageURL(approval.verifiedImage) || isIllustrativeConsoleImage(product.edition, product.colour, photo)) return null;
  return { variantId: approval.variantId, release: approval.releaseKey, price, photo,
    units: Math.min(approval.maxUnits, physicalQuantity, node.quantityAvailable) };
}

export async function enqueueRestock(db, product, market, approved, now) {
  // SQLite serializes writes. The window includes previously allocated units for this release.
  const result = await db.prepare(`
    INSERT INTO restock_outbox(subscription_id,sku,release_key,units,status,queued_at,next_attempt_at,updated_at)
    SELECT id,sku,?,quantity,'queued',?,?,? FROM (
      SELECT s.id,s.sku,s.quantity,
        sum(s.quantity) OVER (ORDER BY s.created_at,s.id) AS running_units
      FROM restock_subscriptions s
      WHERE s.sku=? AND s.market=? AND s.status='active'
        AND NOT EXISTS (
          SELECT 1 FROM restock_outbox o WHERE o.subscription_id=s.id
            AND NOT (o.status='queued' AND o.attempts=0 AND o.release_key<>?)
        )
    )
    WHERE running_units <= ? - (
      SELECT coalesce(sum(units),0) FROM restock_outbox
      WHERE sku=? AND release_key=? AND status!='cancelled'
    ) LIMIT ?
    ON CONFLICT(subscription_id) DO UPDATE SET release_key=excluded.release_key,
      queued_at=excluded.queued_at,next_attempt_at=excluded.next_attempt_at,updated_at=excluded.updated_at
    WHERE restock_outbox.status='queued' AND restock_outbox.attempts=0 AND restock_outbox.release_key<>excluded.release_key
  `).bind(approved.release,now,now,now,product.sku,market,approved.release,approved.units,product.sku,approved.release,batchSize).run();
  await db.prepare(`
    UPDATE restock_subscriptions SET shopify_variant_id=?
    WHERE sku=? AND id IN (SELECT subscription_id FROM restock_outbox WHERE sku=? AND release_key=?)
  `).bind(approved.variantId,product.sku,product.sku,approved.release).run();
  return result.meta?.changes || 0;
}

const escape = value => String(value).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");

export function renderRestockEmail(product, approved, cancellation, senderAddress, test = false) {
  const productUrl = host + "/consoles?" + new URLSearchParams({ edition: product.edition, colour: product.colour });
  const heading = test ? "TEST · Restock email preview" : "Back in stock";
  const description = test ? "Provider test only. This message does not announce real availability." : "Availability can change. Your request did not reserve stock.";
  const text = `Pocket Retro\n${heading} · ${product.label} · ${money(approved.price)}.\n${productUrl}\n${description}${cancellation ? "\nCancel future notices for this variant: " + cancellation : ""}\nPocket Retro · ${senderAddress}\n${host}/contact`;
  const photo = approved.photo ? new URL(approved.photo, host).href : "";
  return { subject: `${heading} · Pocket Retro · ${product.label}`, text,
    html: `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;background:#0a192c;color:#eff6ff;font:16px/1.55 Arial,sans-serif"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:18px"><div style="max-width:560px;background:#132a46;border-radius:16px;padding:24px;text-align:left"><img width="120" src="${host}/images/responsive/pocket-retro-logo-160.webp" alt="Pocket Retro"><h1 style="font-size:26px">${heading}</h1><p><strong>${escape(product.label)}</strong> · ${money(approved.price)}</p>${photo ? `<img width="400" style="display:block;max-width:100%;height:auto" src="${escape(photo)}" alt="${escape(product.label)}">` : ""}<p><a style="display:inline-block;padding:12px 18px;border-radius:8px;background:#2563eb;color:#fff" href="${escape(productUrl)}">View this configuration</a></p><p>${description}</p><p style="font-size:13px;color:#b8d2ee">Pocket Retro · ${escape(senderAddress)}<br><a style="color:#a8d2ff" href="${host}/contact">Contact Pocket Retro</a>${cancellation ? ` · <a style="color:#a8d2ff" href="${escape(cancellation)}">Unsubscribe from this variant</a>` : ""}</p></div></td></tr></table></body></html>` };
}

async function deliver(env, row, product, approved) {
  const token = await emailUnsubscribeToken(env, row.id);
  const cancellation = host + unsubscribePage + "#" + row.id + "." + token;
  const message = renderRestockEmail(product, approved, cancellation, env.RESTOCK_SENDER_MAILING_ADDRESS);
  return submitRestockEmail(env, row.email, message, "pocket-retro-restock/" + row.id);
}

export async function submitRestockEmail(env, recipient, message, idempotencyKey, fetcher = fetch) {
  let response;
  try {
    response = await fetcher("https://api.resend.com/emails", {
      // Older Workers compatibility dates reject "error" before making a request.
      // Never follow redirects carrying the provider key or recipient information.
      method: "POST", signal: AbortSignal.timeout(10000), redirect: "manual",
      headers: { Authorization: "Bearer " + env.RESTOCK_EMAIL_SEND_KEY, "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey },
      body: JSON.stringify({ from: env.RESTOCK_EMAIL_FROM, to: [recipient], ...message }),
    });
  } catch {
    return { code: "provider_connection", retry: true };
  }
  if (!response.ok) return { code: "provider_" + response.status, retry: response.status === 429 || response.status >= 500 };
  try {
    const data = await response.json();
    if (typeof data?.id === "string" && data.id.trim()) return { id: data.id };
  } catch {
    // A successful status without a readable receipt is uncertain. Retry with the same key.
  }
  return { code: "provider_response", retry: true };
}

export async function reconcileRestock(env, request, sku, { eligibility = restockEligibility, send = deliver, now = time() } = {}) {
  const product = restockProducts.find(item => item.sku === sku);
  if (!product || !dispatchMode(env)) return { enabled: false, queued: 0, sent: 0 };
  let queued = 0, sent = 0;
  const approved = new Map();
  for (const market of ["CA","US"]) {
    const status = await eligibility(env, request, product, market, now);
    if (!status) continue;
    approved.set(market,status);
    queued += await enqueueRestock(env.DB, product, market, status, now);
  }
  await env.DB.prepare(`
    UPDATE restock_outbox SET status='uncertain', error_code='retry_window_expired', updated_at=?
    WHERE sku=? AND status IN ('sending','failed') AND first_attempt_at <= ? AND coalesce(lease_until,0) <= ?
  `).bind(now,sku,now-retryWindow,now).run();
  const { results } = await env.DB.prepare(`
    SELECT s.id,s.market,s.quantity,o.release_key,o.queued_at
    FROM restock_outbox o JOIN restock_subscriptions s ON s.id=o.subscription_id
    WHERE o.sku=? AND s.status='active' AND o.next_attempt_at<=?
      AND (o.status='queued' OR (o.status='failed' AND o.attempts<3 AND o.next_attempt_at>0)
        OR (o.status='sending' AND o.lease_until<=?)) ORDER BY o.queued_at,s.id LIMIT ?
  `).bind(sku,now,now,batchSize).all();
  for (const row of results) {
    const previous = approved.get(row.market);
    if (!previous || previous.release !== row.release_key) continue;
    const fresh = await eligibility(env, request, product, row.market, now);
    if (!fresh || fresh.release !== row.release_key || fresh.units < row.quantity) continue;
    const claim = await env.DB.prepare(`
      UPDATE restock_outbox SET status='sending', attempts=attempts+1,
        first_attempt_at=coalesce(first_attempt_at,?), lease_until=?, updated_at=?
      WHERE subscription_id=? AND ((status IN ('queued','failed') AND next_attempt_at BETWEEN 1 AND ?)
        OR (status='sending' AND lease_until<=?)) AND attempts<3
        AND (first_attempt_at IS NULL OR first_attempt_at>?)
        AND units + (SELECT coalesce(sum(units),0) FROM restock_outbox
          WHERE sku=? AND release_key=? AND status IN ('sending','sent','uncertain') AND subscription_id!=?) <= ?
        AND EXISTS (SELECT 1 FROM restock_subscriptions WHERE id=? AND status='active')
      RETURNING attempts
    `).bind(now,now+60,now,row.id,now,now,now-retryWindow,sku,row.release_key,row.id,fresh.units,row.id).first();
    if (!claim) continue;
    const justBeforeSend = await env.DB.prepare("SELECT email FROM restock_subscriptions WHERE id=? AND status='active'").bind(row.id).first();
    if (!justBeforeSend) {
      await env.DB.prepare("UPDATE restock_outbox SET status='cancelled',updated_at=? WHERE subscription_id=? AND status='sending'").bind(now,row.id).run();
      continue;
    }
    let result;
    try { result = await send(env, { ...row, email: justBeforeSend.email }, product, fresh); }
    catch { result = { code: "provider_connection", retry: true }; }
    if (result.id) {
      await env.DB.batch([
        env.DB.prepare(`UPDATE restock_outbox SET status='sent',provider_id=?,updated_at=?,lease_until=NULL,error_code=NULL WHERE subscription_id=?`).bind(result.id,now,row.id),
        env.DB.prepare(`UPDATE restock_subscriptions SET status=CASE WHEN status='active' THEN 'notified' ELSE status END,
          last_notification_at=? WHERE id=?`).bind(now,row.id),
      ]);
      sent++;
    } else {
      const retry = result.retry && claim.attempts < 3;
      await env.DB.prepare(`UPDATE restock_outbox SET status=?,error_code=?,next_attempt_at=?,lease_until=NULL,updated_at=?
        WHERE subscription_id=? AND status='sending'`).bind(
        result.retry && !retry ? "uncertain" : "failed", result.code,
        retry ? now + 60 * 2 ** claim.attempts : 0, now, row.id).run();
    }
  }
  return { enabled: true, queued, sent };
}

export async function verifyInventoryEvent(request, env, body) {
  const signature = request.headers.get("X-Shopify-Hmac-Sha256");
  const shop = request.headers.get("X-Shopify-Shop-Domain");
  const event = request.headers.get("X-Shopify-Event-Id") || request.headers.get("X-Shopify-Webhook-Id");
  if (!env.RESTOCK_WEBHOOK_SECRET || !shopPattern.test(shop || "") || shop !== env.RESTOCK_WEBHOOK_SHOP ||
      request.headers.get("X-Shopify-Topic") !== "inventory_levels/update" || !signature ||
      !/^[a-z0-9-]{10,100}$/i.test(event || "") || body == null) return null;
  try {
    const key = await hmacKey(env.RESTOCK_WEBHOOK_SECRET, ["verify"]);
    const valid = await crypto.subtle.verify("HMAC",key,Uint8Array.from(atob(signature),s=>s.charCodeAt(0)), new TextEncoder().encode(body));
    return valid ? shop + ":" + event : null;
  } catch { return null; }
}
