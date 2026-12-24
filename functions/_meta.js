import { json, now } from "./_lib.js";

export const metaAttribute = "pocket_retro_attribution";
export const metaRoutes = new Set(["/", "/consoles", "/accessories", "/gaming-bundles", "/compare-editions",
  "/gallery", "/faq", "/reviews", "/shipping-returns", "/contact", "/about", "/checkout"]);
const maxSessionAge = 30 * 86400;
const cookie = "__Host-pr-meta";
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const productionOrigin = "https://shoppocketretro.com";
const productionPixel = "29998880216394782";
const campaignPattern = /^[a-z0-9][a-z0-9_-]{0,79}$/i;
const clickPattern = /^[a-z0-9_-]{1,256}$/i;
const browserId = /^fb\.1\.\d{13}\.[a-z0-9_-]{1,256}$/i;
const encoder = new TextEncoder();

export function metaConfig(env) {
  if (env.META_TRACKING_ENABLED !== "true" || !/^\d{10,25}$/.test(env.META_PIXEL_ID || "") ||
      !/^v\d{2}\.0$/.test(env.META_GRAPH_API_VERSION || "") || !env.META_CAPI_ACCESS_TOKEN?.trim() || !env.DB ||
      (env.META_TEST_EVENT_CODE && !/^[a-z0-9_-]{1,64}$/i.test(env.META_TEST_EVENT_CODE))) return null;
  const pixel=env.META_PIXEL_ID;
  const test=env.META_TEST_EVENT_CODE || undefined;
  if (test ? pixel===productionPixel || pixel!==env.META_PREVIEW_PIXEL_ID : pixel!==productionPixel) return null;
  return {pixel,graph:env.META_GRAPH_API_VERSION,token:env.META_CAPI_ACCESS_TOKEN.trim(),test};
}

export function metaRequestConfig(env, request) {
  const config = metaConfig(env);
  return config && (new URL(request.url).origin===productionOrigin ? !config.test : Boolean(config.test)) ? config : null;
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
  const config=metaConfig(env);
  if (!config) return;
  const attribution = JSON.parse(session.attribution);
  const data = payload.custom_data;
  return env.DB.prepare(`INSERT OR IGNORE INTO meta_events
    (id,name,occurred,session_id,visit_id,source,campaign,cents,currency,payload,state,test,destination_pixel)
    SELECT ?,?,?,?,?,?,?,?,?,?,'pending',?,? WHERE EXISTS (SELECT 1 FROM meta_sessions WHERE id=? AND expires>?)`)
    .bind(payload.event_id,payload.event_name,payload.event_time,session.id,visit,attribution.utm_source || attribution.referral || null,
      attribution.utm_campaign || null,data.value == null ? null : Math.round(data.value * 100),data.currency || null,
      JSON.stringify(payload),Number(Boolean(config.test)),config.pixel,session.id,now()).run();
}

const maxAttempts = 4;
const deliveryLifetime = 6 * 86400;
const activeDelivery = `state IN ('pending','sending') AND attempts<${maxAttempts}
  AND test=? AND destination_pixel=? AND payload IS NOT NULL AND occurred>=?
  AND EXISTS (SELECT 1 FROM meta_sessions s WHERE s.id=meta_events.session_id AND s.expires>?)`;

function numericCode(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function retryAfter(response, time) {
  const raw=response.headers.get("retry-after");
  if (!raw) return 0;
  const seconds=/^\d+$/.test(raw) ? Number(raw) : Math.ceil(Date.parse(raw)/1000-time);
  return Number.isFinite(seconds) ? Math.max(0,Math.min(seconds,3600)) : 0;
}

export function metaTransportFailure(error, signal) {
  const name=error?.name;
  const code=error?.cause?.code ?? error?.code;
  // Inspect only known signatures and return fixed labels. Messages, causes,
  // stacks, hostnames and request data must never enter telemetry.
  const message=typeof error?.message==="string" ? error.message : "";
  if (signal?.aborted || ["TimeoutError","AbortError"].includes(name) || code==="ETIMEDOUT")
    return {reason:"network_timeout",retryable:true};
  if (/illegal invocation/i.test(message)) return {reason:"transport_invocation",retryable:false};
  if (/redirect/i.test(message) && /unsupported|not supported|invalid|only|not implemented/i.test(message))
    return {reason:"runtime_redirect_mode",retryable:false};
  if (/redirect/i.test(message)) return {reason:"upstream_redirect",retryable:false};
  if (["ENOTFOUND","EAI_AGAIN"].includes(code) || /dns|resolve host|name resolution/i.test(message))
    return {reason:"dns_failure",retryable:true};
  if (["ERR_TLS_CERT_ALTNAME_INVALID","CERT_HAS_EXPIRED","UNABLE_TO_VERIFY_LEAF_SIGNATURE","EPROTO"].includes(code) ||
      /tls|ssl|certificate|handshake/i.test(message))
    return {reason:"tls_failure",retryable:true};
  if (["ECONNRESET","ECONNREFUSED","ENETUNREACH","EHOSTUNREACH"].includes(code) ||
      /connection (?:refused|reset|closed|failed)|network unreachable|failed to connect/i.test(message))
    return {reason:"connection_failure",retryable:true};
  if (["RangeError","ReferenceError","SyntaxError"].includes(name) || /invalid header|invalid url|outside a request/i.test(message))
    return {reason:"runtime_request_failure",retryable:false};
  return {reason:"network_failure",retryable:true};
}

const graphEventsURL = config => "https://graph.facebook.com/"+config.graph+"/"+config.pixel+"/events";
const graphFetch = (url,options,fetcher) => fetcher ? fetcher(url,options) : globalThis.fetch(url,options);
const isRedirect = status => status>=300 && status<400;

export async function probeMetaConnection(config, fetcher) {
  const signal=AbortSignal.timeout(8000);
  const url=graphEventsURL(config);
  let errorRedirectMode=true;
  try { new Request(url,{redirect:"error"}); }
  catch { errorRedirectMode=false; }
  let response;
  try {
    // GET, no headers or event body. Any HTTP response confirms that DNS,
    // connection and HTTPS negotiation succeeded from this runtime.
    response=await graphFetch(url,{method:"GET",redirect:"manual",signal},fetcher);
  } catch (error) {
    return {reachable:false,errorRedirectMode,...metaTransportFailure(error,signal)};
  }
  if (response.body) await response.body.cancel().catch(()=>{});
  return {reachable:true,http:response.status,errorRedirectMode,
    reason:isRedirect(response.status) ? "upstream_redirect" : "https_response"};
}

async function sendMeta(config, payload, fetcher, time) {
  if (!/^[!-~]+$/.test(config.token)) return {reason:"token_format",retryable:false};
  const signal=AbortSignal.timeout(8000);
  const url=graphEventsURL(config);
  // The configured Workers compatibility date predates redirect:error.
  // Manual mode leaves the origin response visible without following it.
  const options={method:"POST",redirect:"manual",signal,
    headers:{"content-type":"application/json",authorization:"Bearer "+config.token},
    body:JSON.stringify({data:[payload],...(config.test ? {test_event_code:config.test} : {})})};
  let response;
  try {
    response=await graphFetch(url,options,fetcher);
  } catch (error) {
    return metaTransportFailure(error,signal);
  }
  if (isRedirect(response.status)) {
    if (response.body) await response.body.cancel().catch(()=>{});
    return {http:response.status,reason:"upstream_redirect",retryable:false};
  }

  let result;
  try { result=await response.json(); }
  catch {
    if (signal.aborted) return {http:response.status,reason:"network_timeout",retryable:true};
  }
  const http=response.status;
  if (response.ok && result?.events_received === 1) return {http,reason:"accepted",retryable:false};
  const code=numericCode(result?.error?.code);
  const subcode=numericCode(result?.error?.error_subcode);
  const throttled=http===429 || [4,17,32,613].includes(code);
  const auth=http===401 || http===403 || code===190 || code===102 || code===10 || code===200;
  const retryable=!auth && (throttled || http>=500 || result?.error?.is_transient===true || (response.ok && !result));
  const reason=auth ? "meta_authentication" : throttled ? "meta_rate_limit" : http>=500 ? "meta_unavailable" :
    response.ok ? (result ? "meta_unacknowledged" : "invalid_response") : "meta_rejected";
  return {http,code,subcode,reason,retryable,delay:retryAfter(response,time)};
}

export async function deliverMeta(env, id, fetcher) {
  const config=metaConfig(env);
  if (!config) return "disabled";
  const time=now();
  const row=await env.DB.prepare(`UPDATE meta_events SET state='sending',attempts=attempts+1,next_attempt=?
    WHERE id=? AND next_attempt<=? AND ${activeDelivery} RETURNING payload,attempts`)
    .bind(time+60,id,time,Number(Boolean(config.test)),config.pixel,time-deliveryLifetime,time).first();
  if (!row) return "skipped";
  let payload;
  try { payload=JSON.parse(row.payload); } catch { /* Log a fixed reason below. */ }
  const result=payload ? await sendMeta(config,payload,fetcher,time) : {reason:"invalid_event",retryable:false};
  const retry=result.retryable && row.attempts<maxAttempts;
  const state=result.reason==="accepted" ? "delivered" : retry ? "pending" : "failed";
  const observed=now();
  const next=retry ? observed+Math.max(60*2**row.attempts,result.delay || 0) : 0;
  await env.DB.batch([
    env.DB.prepare(`INSERT OR IGNORE INTO meta_delivery_attempts
      (event_id,attempt,observed,reason,http_status,meta_code,meta_subcode,retryable)
      SELECT id,attempts,?,?,?,?,?,? FROM meta_events WHERE id=? AND state='sending' AND attempts=?`)
      .bind(observed,result.reason,result.http??null,result.code??null,result.subcode??null,Number(retry),id,row.attempts),
    env.DB.prepare(`UPDATE meta_events SET state=?,next_attempt=?,payload=CASE WHEN ?='pending' THEN payload ELSE NULL END
      WHERE id=? AND state='sending' AND attempts=?`).bind(state,next,state,id,row.attempts),
  ]);
  console.info("meta tracking: delivery",{state,reason:result.reason,http:result.http,code:result.code,subcode:result.subcode,retry});
  return state;
}

export async function metaDeliveryStatus(env, config, since) {
  const time=now();
  const mode=Number(Boolean(config?.test));
  const [eligibility,counts,reasons]=await env.DB.batch([
    env.DB.prepare(`SELECT COALESCE(SUM(CASE WHEN next_attempt<=? THEN 1 ELSE 0 END),0) AS eligible,
      MIN(CASE WHEN next_attempt>? THEN next_attempt END) AS next_retry
      FROM meta_events WHERE ${activeDelivery}`).bind(time,time,mode,config?.pixel ?? "",time-deliveryLifetime,time),
    env.DB.prepare(`SELECT state,test,COUNT(*) AS events,COALESCE(SUM(attempts),0) AS attempts
      FROM meta_events WHERE occurred>=? GROUP BY state,test`).bind(since),
    env.DB.prepare(`SELECT a.reason,a.http_status,a.meta_code,a.meta_subcode,a.retryable,
      e.test,COUNT(*) AS attempts,MAX(a.observed) AS latest
      FROM meta_delivery_attempts a JOIN meta_events e ON e.id=a.event_id
      WHERE a.observed>=? GROUP BY a.reason,a.http_status,a.meta_code,a.meta_subcode,a.retryable,e.test
      ORDER BY latest DESC LIMIT 40`).bind(since),
  ]);
  return {queue:eligibility.results[0],delivery:counts.results,diagnostics:reasons.results};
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

export async function drainMeta(env, {limit=8,maintenance=false}={}) {
  const config=metaConfig(env);
  const summary={processed:0,delivered:0,pending:0,failed:0,skipped:0};
  if (!env.DB) return summary;
  const time=now();
  if (maintenance) await env.DB.batch([
    env.DB.prepare("DELETE FROM meta_rate WHERE bucket<?").bind(Math.floor(time/60)-120),
    env.DB.prepare("DELETE FROM meta_checkouts WHERE expires<=?").bind(time),
    env.DB.prepare("DELETE FROM meta_legacy_orders WHERE NOT EXISTS (SELECT 1 FROM meta_checkouts WHERE reference=meta_legacy_orders.reference)"),
    env.DB.prepare("DELETE FROM meta_sessions WHERE expires<=?").bind(time),
    env.DB.prepare(`UPDATE meta_events SET payload=NULL,state='expired' WHERE payload IS NOT NULL AND
      (occurred<? OR (state='sending' AND next_attempt<=? AND attempts>=${maxAttempts}) OR NOT EXISTS (SELECT 1 FROM meta_sessions s WHERE s.id=meta_events.session_id))`)
      .bind(time-deliveryLifetime,time),
    env.DB.prepare("DELETE FROM meta_events WHERE occurred<?").bind(time-366*86400),
  ]);
  if (!config) return summary;
  const rows=await env.DB.prepare(`SELECT id FROM meta_events WHERE next_attempt<=? AND ${activeDelivery}
    ORDER BY occurred LIMIT ?`).bind(time,Number(Boolean(config.test)),config.pixel,time-deliveryLifetime,time,limit).all();
  const results=await Promise.all(rows.results.map(({id})=>deliverMeta(env,id)));
  for (const state of results) {
    if (["delivered","pending","failed"].includes(state)) {
      summary[state]++;
      summary.processed++;
    } else summary.skipped++;
  }
  return summary;
}
