import { json, now } from "./_lib.js";

export const metaAttribute = "pocket_retro_attribution";
export const metaRoutes = new Set(["/", "/consoles", "/accessories", "/compare-editions",
  "/gallery", "/faq", "/reviews", "/shipping-returns", "/contact", "/about", "/checkout"]);
const maxSessionAge = 30 * 86400;
const cookie = "__Host-pr-meta";
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const productionOrigin = "https://shoppocketretro.com";
const campaignPattern = /^[a-z0-9][a-z0-9_-]{0,79}$/i;
const clickPattern = /^[a-z0-9_-]{1,256}$/i;
const browserId = /^fb\.1\.\d{13}\.[a-z0-9_-]{1,256}$/i;
const encoder = new TextEncoder();

export function metaConfig(env) {
  if (env.META_TRACKING_ENABLED !== "true" || !/^\d{10,25}$/.test(env.META_PIXEL_ID || "") ||
      !/^v\d{2}\.0$/.test(env.META_GRAPH_API_VERSION || "") || !env.META_CAPI_ACCESS_TOKEN?.trim() || !env.DB ||
      (env.META_TEST_EVENT_CODE && !/^[a-z0-9_-]{1,64}$/i.test(env.META_TEST_EVENT_CODE))) return null;
  return { pixel: env.META_PIXEL_ID, graph: env.META_GRAPH_API_VERSION, token: env.META_CAPI_ACCESS_TOKEN,
    test: /^[a-z0-9_-]{1,64}$/i.test(env.META_TEST_EVENT_CODE || "") ? env.META_TEST_EVENT_CODE : undefined };
}

export function metaRequestConfig(env, request) {
  const config = metaConfig(env);
  return config && (new URL(request.url).origin === productionOrigin || config.test) ? config : null;
}

export const hex = bytes => Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
export const sha256 = async value => hex(await crypto.subtle.digest("SHA-256", encoder.encode(value)));

export async function readBody(request, limit) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks = [];
  let size = 0;
  for (;;) {
    const {done, value} = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return bytes;
}

export const safeAction = request => request.headers.get("origin") === new URL(request.url).origin &&
  /^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") || "");

export async function smallJSON(request) {
  if (!safeAction(request)) return null;
  try {
    const bytes = await readBody(request, 8192);
    return bytes && JSON.parse(new TextDecoder().decode(bytes));
  } catch { return null; }
}

function cookieId(request) {
  return request.headers.get("cookie")?.match(/(?:^|;\s*)__Host-pr-meta=([0-9a-f-]{36})(?:;|$)/)?.[1];
}

export async function consentSession(request, env) {
  const id = cookieId(request);
  return id && await env.DB.prepare("SELECT * FROM meta_sessions WHERE id=? AND expires>?").bind(id, now()).first();
}

export function sanitizeAttribution(input = {}) {
  const output = {};
  if (!input || typeof input !== "object") return output;
  for (const key of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"]) {
    if (typeof input[key] === "string" && campaignPattern.test(input[key])) output[key] = input[key];
  }
  for (const key of ["fbp", "fbc"]) {
    if (typeof input[key] === "string" && browserId.test(input[key])) output[key] = input[key];
  }
  if (!output.fbc && typeof input.fbclid === "string" && clickPattern.test(input.fbclid)) {
    output.fbc = "fb.1." + Date.now() + "." + input.fbclid;
  }
  if (["facebook", "instagram"].includes(input.referral)) output.referral = input.referral;
  return output;
}

export function metaResponse(data, status = 200, value, lifetime = 0) {
  const response = json(data, status);
  if (value !== undefined) response.headers.set("Set-Cookie", cookie + "=" + value +
    "; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=" + lifetime);
  return response;
}

export async function changeConsent(request, env, input) {
  const id = cookieId(request);
  if (input.accept === false) {
    if (id && env.DB) await env.DB.batch([
      env.DB.prepare("UPDATE meta_events SET payload=NULL,session_id=NULL,visit_id=NULL,state=CASE WHEN state IN ('pending','sending') THEN 'withdrawn' ELSE state END WHERE session_id=?").bind(id),
      env.DB.prepare("DELETE FROM meta_checkouts WHERE session_id=?").bind(id),
      env.DB.prepare("DELETE FROM meta_sessions WHERE id=?").bind(id),
    ]);
    return metaResponse({ active: false }, 200, "", 0);
  }
  const config = metaRequestConfig(env,request);
  if (!config || input.accept !== true) return metaResponse({ active: false });
  const old = await consentSession(request, env);
  const session = old?.id || crypto.randomUUID();
  const attribution = {...JSON.parse(old?.attribution || "{}"), ...sanitizeAttribution(input.attribution)};
  await env.DB.prepare("INSERT INTO meta_sessions (id,expires,attribution) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET attribution=excluded.attribution")
    .bind(session, old?.expires || now() + maxSessionAge, JSON.stringify(attribution)).run();
  return metaResponse({ active: true, pixel: config.pixel, test: Boolean(config.test) }, 200, session,
    (old?.expires || now() + maxSessionAge) - now());
}

export async function allowMetaRequest(env, request, kind, limit) {
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const bucket = Math.floor(now() / 60);
  const key = await sha256(kind + ":" + bucket + ":" + ip + ":" + env.META_CAPI_ACCESS_TOKEN);
  const row = await env.DB.prepare(`INSERT INTO meta_rate(key,bucket,count) VALUES (?,?,1)
    ON CONFLICT(key) DO UPDATE SET count=count+1 WHERE count<? RETURNING count`).bind(key,bucket,limit).first();
  return Boolean(row);
}

export function clientIP(request) {
  const ip=request.headers.get("cf-connecting-ip");
  return ip && /^[a-f0-9:.]{3,45}$/i.test(ip) ? ip : null;
}

export function sourceURL(request, path) {
  return metaRoutes.has(path) ? new URL(path, request.url).href : null;
}

export async function checkoutAttribution(request, env, path = "/checkout") {
  if (!metaRequestConfig(env,request)) return null;
  try {
    const session = await consentSession(request, env);
    const agent = request.headers.get("user-agent")?.slice(0, 512);
    if (!session || !agent) return null;
    const reference = crypto.randomUUID();
    const url = sourceURL(request, path);
    await env.DB.prepare("INSERT INTO meta_checkouts VALUES (?,?,?,?,?,?)")
      .bind(reference, session.id, agent, clientIP(request), url, session.expires).run();
    return {key: metaAttribute, value: reference};
  } catch { console.warn("meta tracking: attribution unavailable"); return null; }
}

export function metaData(input) {
  const contents = Array.isArray(input?.contents) ? input.contents.slice(0, 50).flatMap(item =>
    item && typeof item.id === "string" && /^[\w:/.-]{1,100}$/.test(item.id) &&
    Number.isInteger(item.quantity) && item.quantity > 0 && item.quantity <= 9999 ?
      [{id: item.id, quantity: item.quantity}] : []) : [];
  const currency = typeof input?.currency === "string" && /^(CAD|USD)$/.test(input.currency) ? input.currency : undefined;
  const value = currency && Number.isFinite(input.value) && input.value >= 0 && input.value <= 1e7 ? input.value : undefined;
  return {...(contents.length ? {contents, content_ids: contents.map(item => item.id), content_type: "product"} : {}),
    ...(value !== undefined ? {currency,value} : {})};
}

export function eventPayload({name,id,time,url,agent,ip,session,data,emailHash}) {
  const {fbp,fbc} = JSON.parse(session.attribution);
  return {event_name:name,event_id:id,event_time:time,action_source:"website",event_source_url:url,
    user_data:{client_user_agent:agent, ...(ip ? {client_ip_address:ip} : {}), ...(fbp ? {fbp} : {}), ...(fbc ? {fbc} : {}), ...(emailHash ? {em:[emailHash]} : {})},
    custom_data:data};
}

export async function saveMetaEvent(env, session, payload, visit = null) {
  const attribution = JSON.parse(session.attribution);
  const data = payload.custom_data;
  return env.DB.prepare(`INSERT OR IGNORE INTO meta_events
    (id,name,occurred,session_id,visit_id,source,campaign,cents,currency,payload,state,test)
    SELECT ?,?,?,?,?,?,?,?,?,?,'pending',? WHERE EXISTS (SELECT 1 FROM meta_sessions WHERE id=? AND expires>?)`)
    .bind(payload.event_id,payload.event_name,payload.event_time,session.id,visit,attribution.utm_source || attribution.referral || null,
      attribution.utm_campaign || null,data.value == null ? null : Math.round(data.value * 100),data.currency || null,
      JSON.stringify(payload),Number(Boolean(metaConfig(env)?.test)),session.id,now()).run();
}

export async function deliverMeta(env, id, fetcher = fetch) {
  const config = metaConfig(env);
  if (!config) return;
  const time = now();
  const row = await env.DB.prepare(`UPDATE meta_events SET state='sending',attempts=attempts+1,next_attempt=?
    WHERE id=? AND state IN ('pending','sending') AND next_attempt<=? AND attempts<4 AND test=?
    AND payload IS NOT NULL AND occurred>=? AND EXISTS (SELECT 1 FROM meta_sessions s WHERE s.id=meta_events.session_id AND s.expires>?)
    RETURNING payload,attempts`)
    .bind(time+60,id,time,Number(Boolean(config.test)),time-6*86400,time).first();
  if (!row) return;
  let ok=false, retry=true;
  try {
    const response = await fetcher("https://graph.facebook.com/"+config.graph+"/"+config.pixel+"/events", {
      method:"POST", redirect:"error", signal:AbortSignal.timeout(3500),
      headers:{"content-type":"application/json","authorization":"Bearer "+config.token},
      body:JSON.stringify({data:[JSON.parse(row.payload)], ...(config.test ? {test_event_code:config.test} : {})}),
    });
    const result = response.ok ? await response.json() : null;
    ok = result?.events_received === 1;
    retry = response.status === 429 || response.status >= 500;
  } catch { /* Retry the same event ID after an ambiguous response. */ }
  const state = ok ? "delivered" : retry && row.attempts < 4 ? "pending" : "failed";
  await env.DB.prepare(`UPDATE meta_events SET state=?,next_attempt=?,payload=CASE WHEN ?='pending' THEN payload ELSE NULL END
    WHERE id=? AND state='sending' AND attempts=?`).bind(state,time+60*2**row.attempts,state,id,row.attempts).run();
  if (!ok) console.warn("meta tracking: delivery", state);
}

export const validReference = id => typeof id === "string" && idPattern.test(id);

export async function linkLegacyOrder(request, env, id) {
  const reference = await checkoutAttribution(request,env);
  if (!reference) return;
  await env.DB.prepare("INSERT OR IGNORE INTO meta_legacy_orders VALUES (?,?)").bind(id,reference.value).run();
}

export function trackLegacyPayment(env, id, waitUntil) {
  if (!metaConfig(env) || !waitUntil) return;
  waitUntil((async()=>{
    const session = await env.DB.prepare(`SELECT s.*,c.user_agent,c.client_ip,c.source_url,o.paid_at,o.total_cents,o.email
      FROM meta_legacy_orders a JOIN meta_checkouts c ON c.reference=a.reference
      JOIN meta_sessions s ON s.id=c.session_id JOIN orders o ON o.id=a.order_id
      WHERE a.order_id=? AND o.paid_at>=? AND s.expires>? AND c.expires>?
      AND o.status IN ('paid','shipped','completed')`).bind(id,now()-6*86400,now(),now()).first();
    if (!session) return;
    const {results} = await env.DB.prepare("SELECT product_id,qty FROM order_items WHERE order_id=? AND product_id NOT LIKE 'promo:%' LIMIT 50").bind(id).all();
    const data=metaData({currency:"CAD",value:session.total_cents/100,contents:results.map(item=>({id:item.product_id,quantity:item.qty}))});
    if (data.value == null) return;
    const eventId=await sha256("legacy:"+id);
    const email=typeof session.email==="string" ? session.email.trim().toLowerCase() : "";
    const emailHash=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length<=254 ? await sha256(email) : undefined;
    await saveMetaEvent(env,session,eventPayload({name:"Purchase",id:eventId,time:session.paid_at,
      url:session.source_url,agent:session.user_agent,ip:session.client_ip,session,data,emailHash}));
    await deliverMeta(env,eventId);
  })().catch(()=>console.warn("meta tracking: legacy payment attribution unavailable")));
}

export async function drainMeta(env) {
  const config = metaConfig(env);
  if (!env.DB) return 0;
  const time=now();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM meta_rate WHERE bucket<?").bind(Math.floor(time/60)-120),
    env.DB.prepare("DELETE FROM meta_checkouts WHERE expires<=?").bind(time),
    env.DB.prepare("DELETE FROM meta_legacy_orders WHERE NOT EXISTS (SELECT 1 FROM meta_checkouts WHERE reference=meta_legacy_orders.reference)"),
    env.DB.prepare("DELETE FROM meta_sessions WHERE expires<=?").bind(time),
    env.DB.prepare(`UPDATE meta_events SET payload=NULL,state='expired' WHERE payload IS NOT NULL AND
      (occurred<? OR (state='sending' AND next_attempt<=? AND attempts>=4) OR NOT EXISTS (SELECT 1 FROM meta_sessions s WHERE s.id=meta_events.session_id))`).bind(time-6*86400,time),
    env.DB.prepare("DELETE FROM meta_events WHERE occurred<?").bind(time-366*86400),
  ]);
  if (!config) return 0;
  const rows=await env.DB.prepare(`SELECT id FROM meta_events WHERE state IN ('pending','sending') AND next_attempt<=?
    AND payload IS NOT NULL AND attempts<4 AND test=? ORDER BY occurred LIMIT 8`).bind(time,Number(Boolean(config.test))).all();
  await Promise.all(rows.results.map(({id})=>deliverMeta(env,id)));
  return rows.results.length;
}
