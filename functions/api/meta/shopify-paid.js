import {capiPreviewOrigin,capiPreviewShop} from "../../_meta-shopify-preview.js";
import {now} from "../../_lib.js";
import {allowMetaRequest, deliverMeta, eventPayload, metaAttribute, metaConfig, metaRequestConfig, metaData,
  metaResponse, readBody, saveMetaEvent, sha256, validReference} from "../../_meta.js";

export async function verifyShopify(bytes, signature, secret) {
  if (!bytes || !signature || !/^[a-z0-9+/]{43}=$/i.test(signature) || !secret) return false;
  const key = await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["verify"]);
  return crypto.subtle.verify("HMAC",key,Uint8Array.from(atob(signature),char=>char.charCodeAt(0)),bytes);
}

export async function shopifyPurchase(env, order, shop) {
  const config = metaConfig(env);
  if (order?.financial_status !== "paid" || (order.test && !config.test) || order.cancelled_at ||
      !/^gid:\/\/shopify\/Order\/\d+$/.test(order.admin_graphql_api_id || "")) return null;
  const reference = Array.isArray(order.note_attributes) &&
    order.note_attributes.find(attribute=>attribute?.name===metaAttribute)?.value;
  if (!validReference(reference)) return null;
  const session = await env.DB.prepare(`SELECT s.*,c.user_agent,c.client_ip,c.source_url FROM meta_checkouts c
    JOIN meta_sessions s ON s.id=c.session_id WHERE c.reference=? AND c.expires>? AND s.expires>?`)
    .bind(reference,now(),now()).first();
  if (!session) return null;
  const money = order.current_total_price_set?.presentment_money || order.total_price_set?.presentment_money;
  if (!money || typeof money.amount !== "string" || !/^\d{1,8}(?:\.\d{1,2})?$/.test(money.amount)) return null;
  const data = metaData({value:Number(money.amount),currency:money.currency_code,
    contents:Array.isArray(order.line_items) ? order.line_items.slice(0,50).map(item=>({
      id: /^\d+$/.test(String(item.variant_id)) ? "gid://shopify/ProductVariant/"+item.variant_id : "",
      quantity:item.quantity,
    })) : []});
  if (data.value == null) return null;
  const time = Math.floor(Date.parse(order.updated_at) / 1000);
  if (!Number.isSafeInteger(time) || time < now()-6*86400 || time > now()+60) return null;
  const id = await sha256("shopify:"+shop+":"+order.admin_graphql_api_id);
  const email = typeof order.email === "string" ? order.email.trim().toLowerCase() : "";
  const emailHash = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254 ? await sha256(email) : undefined;
  await saveMetaEvent(env,session,eventPayload({name:"Purchase",id,time,url:session.source_url,
    agent:session.user_agent,ip:session.client_ip,session,data,emailHash}));
  return id;
}

export async function onRequestPost({request,env,waitUntil}) {
  const shop = env.SHOPIFY_STORE_DOMAIN?.trim().toLowerCase();
  const url = new URL(request.url);
  if (!metaRequestConfig(env,request) || !env.META_SHOPIFY_WEBHOOK_SECRET || !shop ||
      (url.origin===capiPreviewOrigin && (shop!==capiPreviewShop || url.pathname!=="/api/meta/shopify-paid"))) return metaResponse({},404);
  if (request.headers.get("x-shopify-shop-domain") !== shop ||
      request.headers.get("x-shopify-topic") !== "orders/paid") return metaResponse({},401);
  try {
    const bytes = await readBody(request,512*1024);
    if (!await verifyShopify(bytes,request.headers.get("x-shopify-hmac-sha256"),env.META_SHOPIFY_WEBHOOK_SECRET))
      return metaResponse({},401);
    if (!await allowMetaRequest(env,request,"paid-webhook",120)) return metaResponse({},429);
    let order;
    try { order=JSON.parse(new TextDecoder().decode(bytes)); } catch { return metaResponse({},400); }
    if (new URL(request.url).origin !== "https://shoppocketretro.com" && order?.test !== true) return metaResponse({});
    const id = await shopifyPurchase(env,order,shop);
    if (id) waitUntil(deliverMeta(env,id).catch(()=>console.warn("meta tracking: purchase delivery unavailable")));
    return metaResponse({});
  } catch { return metaResponse({},503); }
}
