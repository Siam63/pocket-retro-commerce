import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {test} from "node:test";
import {changeConsent,checkoutAttribution,deliverMeta,drainMeta,metaDeliveryStatus,metaConfig,metaTransportFailure,probeMetaConnection,sha256} from "../functions/_meta.js";
import {onRequestGet as status,onRequestPost as track} from "../functions/api/meta/track.js";
import {onRequestPost as paid,verifyShopify} from "../functions/api/meta/shopify-paid.js";

const origin="https://fixture.example";
const token="not-a-real-token";
function fixture(t) {
  const sqlite=new DatabaseSync(":memory:");
  t.after(()=>sqlite.close());
  sqlite.exec(readFileSync(new URL("../migrations/0004_meta_tracking.sql",import.meta.url),"utf8"));
  sqlite.exec(readFileSync(new URL("../migrations/0005_meta_delivery_diagnostics.sql",import.meta.url),"utf8"));
  sqlite.exec(readFileSync(new URL("../migrations/0006_meta_dataset_isolation.sql",import.meta.url),"utf8"));
  const DB={
    prepare(sql) {
      const statement=sqlite.prepare(sql);
      const bind=(...args)=>({
        first:async()=>statement.get(...args),
        run:async()=>/^\s*SELECT/i.test(sql) ? {results:statement.all(...args)} : statement.run(...args),
        all:async()=>({results:statement.all(...args)}),
      });
      return {...bind(),bind};
    },
    async batch(statements) {
      sqlite.exec("BEGIN");
      try { const result=await Promise.all(statements.map(item=>item.run()));sqlite.exec("COMMIT");return result; }
      catch (error) {sqlite.exec("ROLLBACK");throw error;}
    },
  };
  const env={DB,META_TRACKING_ENABLED:"true",META_PIXEL_ID:"123456789012345",META_PREVIEW_PIXEL_ID:"123456789012345",META_GRAPH_API_VERSION:"v25.0",
    META_CAPI_ACCESS_TOKEN:token,META_TEST_EVENT_CODE:"TEST_FIXTURE",META_SHOPIFY_WEBHOOK_SECRET:"fixture-webhook-key",
    SHOPIFY_STORE_DOMAIN:"fixture.myshopify.com"};
  return {env,sqlite};
}
function request(body,cookie="",path="/api/meta/track") {
  return new Request(origin+path,{method:"POST",headers:{origin,cookie,"content-type":"application/json","user-agent":"Browser Fixture"},
    body:JSON.stringify(body)});
}

test("disabled by default, reject and withdraw, sanitize attribution, never disclose the CAPI token",async t=>{
  const {env,sqlite}=fixture(t);
  for(const absent of ["META_TRACKING_ENABLED","META_CAPI_ACCESS_TOKEN","META_GRAPH_API_VERSION","META_PIXEL_ID","DB"]){
    assert.equal(metaConfig({...env,[absent]:undefined}),null);
    assert.deepEqual(await status({env:{...env,[absent]:undefined},request:request({})}).json(),{enabled:false});
  }
  const accepted=await changeConsent(request({}),env,{accept:true,attribution:{utm_campaign:"fall_26",utm_term:"name@example.test",fbclid:"AA_BB",referral:"facebook"}});
  const body=await accepted.text();
  assert.doesNotMatch(body,new RegExp(token));
  assert.match(accepted.headers.get("set-cookie"),/Secure; HttpOnly; SameSite=Lax/);
  const cookie=accepted.headers.get("set-cookie").split(";")[0];
  const existing=JSON.parse(sqlite.prepare("SELECT attribution FROM meta_sessions").get().attribution);
  assert.equal(existing.utm_campaign,"fall_26");
  assert.equal(existing.utm_term,undefined);
  assert.match(existing.fbc,/^fb\.1\.\d+\.AA_BB$/);
  assert(await checkoutAttribution(request({},cookie),env));
  const rejected=await track({request:request({action:"consent",accept:false},cookie),env});
  assert.equal(rejected.status,200);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM meta_sessions").get().n,0);
  assert.equal(await checkoutAttribution(request({},cookie),env),null);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM meta_checkouts").get().n,0);
  assert.equal((await track({request:request({name:"Purchase",path:"/",id:crypto.randomUUID()},cookie),env})).status,400);
});

test("browser event IDs match CAPI and sensitive URLs and arbitrary Purchase events are rejected",async t=>{
  const {env,sqlite}=fixture(t);
  const response=await changeConsent(request({}),env,{accept:true});
  const cookie=response.headers.get("set-cookie").split(";")[0];
  const captured=[];
  t.mock.method(globalThis,"fetch",async (url,options)=>{
    assert.equal(url,"https://graph.facebook.com/v25.0/123456789012345/events");
    assert.equal(options.headers.authorization,"Bearer "+token);
    captured.push(JSON.parse(options.body));
    return Response.json({events_received:1});
  });
  const tasks=[];
  for(const name of ["PageView","ViewContent","AddToCart","RemoveFromCart","InitiateCheckout","Search"]){
    const id=crypto.randomUUID();
    const input={name,id,path:"/consoles",data:{value:55,currency:"CAD",contents:[{id:"standard:black",quantity:1}],search_string:"private@example.test"}};
    const result=await track({request:request(input,cookie),env,waitUntil:task=>tasks.push(task)});
    assert.equal(result.status,202);
    await Promise.all(tasks.splice(0));
    assert.equal(captured.at(-1).data[0].event_id,id);
    assert.equal(captured.at(-1).data[0].event_name,name);
    assert.equal(captured.at(-1).test_event_code,"TEST_FIXTURE");
    assert.doesNotMatch(JSON.stringify(captured.at(-1)),/private@example/);
  }
  const unsafe={name:"PageView",id:crypto.randomUUID(),path:"/consoles?email=private"};
  assert.equal((await track({request:request(unsafe,cookie),env})).status,400);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM meta_events WHERE state='delivered'").get().n,6);
});

async function signature(body,secret) {
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  return Buffer.from(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(body))).toString("base64");
}

test("Shopify validates raw signatures and reports a consented paid order once with real value",async t=>{
  const {env,sqlite}=fixture(t);
  const response=await changeConsent(request({}),env,{accept:true});
  const cookie=response.headers.get("set-cookie").split(";")[0];
  const link=await checkoutAttribution(request({},cookie),env);
  const order={admin_graphql_api_id:"gid://shopify/Order/99",financial_status:"paid",updated_at:new Date().toISOString(),
    email:" BUYER@EXAMPLE.TEST ",test:true,note_attributes:[{name:link.key,value:link.value}],
    current_total_price_set:{presentment_money:{amount:"73.31",currency_code:"CAD"}},
    line_items:[{variant_id:123,quantity:1}]};
  const raw=JSON.stringify(order);
  assert.equal(await verifyShopify(new TextEncoder().encode(raw),await signature(raw+" ",env.META_SHOPIFY_WEBHOOK_SECRET),env.META_SHOPIFY_WEBHOOK_SECRET),false);
  const send=async (body,secret=env.META_SHOPIFY_WEBHOOK_SECRET)=>{
    const payload=JSON.stringify(body);
    return paid({request:new Request(origin+"/api/meta/shopify-paid",{method:"POST",body:payload,headers:{
      "x-shopify-shop-domain":env.SHOPIFY_STORE_DOMAIN,"x-shopify-topic":"orders/paid",
      "x-shopify-hmac-sha256":await signature(payload,secret),
    }}),env,waitUntil:task=>tasks.push(task)});
  };
  const tasks=[],captured=[];
  t.mock.method(globalThis,"fetch",async (_url,options)=>{captured.push(JSON.parse(options.body));return Response.json({events_received:1});});
  assert.equal((await send(order,"invalid")).status,401);
  assert.equal((await send({...order,financial_status:"pending"})).status,200);
  assert.equal((await send({...order,note_attributes:[]})).status,200);
  assert.equal(tasks.length,0);
  assert.deepEqual((await Promise.all([send(order),send(order)])).map(value=>value.status),[200,200]);
  await Promise.all(tasks);
  assert.equal(captured.length,1);
  const event=captured[0].data[0];
  assert.equal(event.event_id,await sha256("shopify:fixture.myshopify.com:gid://shopify/Order/99"));
  assert.deepEqual(event.user_data.em,[await sha256("buyer@example.test")]);
  assert.equal(event.custom_data.value,73.31);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM meta_events").get().n,1);
});

test("rate limits, bounded retries and withdrawal prevent queued data from being sent",async t=>{
  const {env,sqlite}=fixture(t);
  const response=await changeConsent(request({}),env,{accept:true});
  const cookie=response.headers.get("set-cookie").split(";")[0];
  const id=crypto.randomUUID();
  const tasks=[];
  let calls=0;
  t.mock.method(globalThis,"fetch",async()=>{calls++;return new Response(null,{status:429});});
  await track({request:request({name:"PageView",id,path:"/"},cookie),env,waitUntil:task=>tasks.push(task)});
  await Promise.all(tasks);
  assert.equal(calls,1);
  await deliverMeta(env,id);
  assert.equal(calls,1);
  for(let i=0;i<3;i++){
    sqlite.exec("UPDATE meta_events SET next_attempt=0");
    await deliverMeta(env,id);
  }
  assert.equal(calls,4);
  assert.equal(sqlite.prepare("SELECT state FROM meta_events").get().state,"failed");
  sqlite.exec("UPDATE meta_rate SET count=120");
  assert.equal((await track({request:request({name:"PageView",id,path:"/"},cookie),env})).status,429);
  await changeConsent(request({},cookie),env,{accept:false});
  assert.equal(sqlite.prepare("SELECT payload FROM meta_events").get().payload,null);
});

test("consented Shopify checkout preserves unrelated cart attributes and writes only an opaque reference",async t=>{
  const {env}=fixture(t);
  Object.assign(env,{SHOPIFY_STOREFRONT_ENABLED:"true",SHOPIFY_STOREFRONT_PRIVATE_TOKEN:"fixture",
    SHOPIFY_CART_ENABLED:"true",SHOPIFY_PURCHASING_ENABLED:"true"});
  const consent=await changeConsent(request({}),env,{accept:true,attribution:{utm_campaign:"winter"}});
  const trackingCookie=consent.headers.get("set-cookie").split(";")[0];
  const cartId="gid://shopify/Cart/example";
  const checkoutUrl="https://fixture.myshopify.com/checkouts/example";
  const amount={amount:"55.00",currencyCode:"CAD"};
  let attributes;
  t.mock.method(globalThis,"fetch",async(_url,options)=>{
    const {query,variables}=JSON.parse(options.body);
    if(query.includes("cartAttributesUpdate")){
      attributes=variables.attributes;
      return Response.json({data:{cartAttributesUpdate:{userErrors:[]}}});
    }
    return Response.json({data:{cart:{id:cartId,checkoutUrl,attributes:[{key:"gift",value:"yes"}],totalQuantity:1,
      cost:{subtotalAmount:amount,totalAmount:amount},discountCodes:[],lines:{pageInfo:{hasNextPage:false},nodes:[{
        id:"fixture-line",quantity:1,cost:{totalAmount:amount},merchandise:{id:"gid://shopify/ProductVariant/123",
          title:"Vanta Black",availableForSale:true,product:{title:"R36S Dual RAM Edition"}},
      }]}}}});
  });
  const {onRequestPost}=await import("../functions/api/cart.js");
  const response=await onRequestPost({request:request({action:"checkout"},
    "pr_shopify_cart="+encodeURIComponent(cartId)+"; "+trackingCookie,"/api/cart"),env});
  assert.equal(response.status,200);
  assert.equal((await response.json()).checkoutUrl,checkoutUrl);
  assert.deepEqual(attributes[0],{key:"gift",value:"yes"});
  assert.match(attributes[1].value,/^[0-9a-f-]{36}$/);
  assert.equal(attributes[1].key,"pocket_retro_attribution");
  assert.ok(!trackingCookie.includes(attributes[1].value));
  assert.doesNotMatch(JSON.stringify(attributes),/winter|fixture/);

  const webhookBody=JSON.stringify({admin_graphql_api_id:"gid://shopify/Order/987",financial_status:"paid",
    updated_at:new Date().toISOString(),test:true,
    note_attributes:attributes.map(({key,value})=>({name:key,value})),
    total_price_set:{presentment_money:{amount:"55.00",currency_code:"CAD"}}});
  const tasks=[];
  const sent=[];
  globalThis.fetch.mock.mockImplementation(async(_url,options)=>{
    sent.push(JSON.parse(options.body));
    return Response.json({events_received:1});
  });
  const webhook=await paid({request:new Request(origin+"/api/meta/shopify-paid",{method:"POST",body:webhookBody,headers:{
    "x-shopify-shop-domain":env.SHOPIFY_STORE_DOMAIN,"x-shopify-topic":"orders/paid",
    "x-shopify-hmac-sha256":await signature(webhookBody,env.META_SHOPIFY_WEBHOOK_SECRET),
  }}),env,waitUntil:task=>tasks.push(task)});
  assert.equal(webhook.status,200);
  await Promise.all(tasks);
  assert.equal(sent.length,1);
  assert.equal(sent[0].data[0].event_name,"Purchase");
  assert.equal(sent[0].data[0].custom_data.value,55);

});

test("legacy payment reporting requires a linked consented order in paid state",async t=>{
  const {env,sqlite}=fixture(t);
  sqlite.exec("CREATE TABLE orders (id TEXT, paid_at INTEGER, total_cents INTEGER, email TEXT, status TEXT); CREATE TABLE order_items (order_id TEXT, product_id TEXT, qty INTEGER);");
  const response=await changeConsent(request({}),env,{accept:true});
  const cookie=response.headers.get("set-cookie").split(";")[0];
  const {linkLegacyOrder,trackLegacyPayment}=await import("../functions/_meta.js");
  await linkLegacyOrder(request({},cookie),env,"PR-TEST");
  sqlite.prepare("INSERT INTO orders VALUES (?,?,?,?,?)").run("PR-TEST",Math.floor(Date.now()/1000),7200,"test@example.test","pending");
  sqlite.exec("INSERT INTO order_items VALUES ('PR-TEST','purple',1)");
  const tasks=[],events=[];
  t.mock.method(globalThis,"fetch",async(_url,options)=>{events.push(JSON.parse(options.body).data[0]);return Response.json({events_received:1});});
  const background=task=>tasks.push(task);
  trackLegacyPayment(env,"PR-TEST",background);
  await Promise.all(tasks.splice(0));
  assert.equal(events.length,0);
  sqlite.exec("UPDATE orders SET status='paid'");
  trackLegacyPayment(env,"PR-TEST",background);
  trackLegacyPayment(env,"PR-TEST",background);
  await Promise.all(tasks.splice(0));
  assert.equal(events.length,1,JSON.stringify({links:sqlite.prepare("SELECT * FROM meta_legacy_orders").all(),orders:sqlite.prepare("SELECT id,paid_at,status FROM orders").all(),events:sqlite.prepare("SELECT name,state FROM meta_events").all()}));
  assert.equal(events[0].event_id,await sha256("legacy:PR-TEST"));
  assert.equal(events[0].custom_data.value,72);
});


test("preview fails closed without a valid test code and skips live paid orders",async t=>{
  const {env,sqlite}=fixture(t);
  const live={...env,META_TEST_EVENT_CODE:undefined};
  assert.deepEqual(await status({env:live,request:request({})}).json(),{enabled:false});
  assert.deepEqual(await status({env,request:request({})}).json(),{enabled:true});
  const cookie=(await changeConsent(request({}),env,{accept:true})).headers.get("set-cookie").split(";")[0];
  const reference=await checkoutAttribution(request({},cookie),env);
  const body=JSON.stringify({financial_status:"paid",test:false,admin_graphql_api_id:"gid://shopify/Order/999",
    note_attributes:[{name:reference.key,value:reference.value}],updated_at:new Date().toISOString(),
    total_price_set:{presentment_money:{currency_code:"CAD",amount:"65.00"}}});
  const webhook=()=>new Request(origin+"/api/meta/shopify-paid",{method:"POST",body,headers:{
    "x-shopify-topic":"orders/paid","x-shopify-shop-domain":env.SHOPIFY_STORE_DOMAIN,
    "x-shopify-hmac-sha256":signed,
  }});
  const signed=await signature(body,env.META_SHOPIFY_WEBHOOK_SECRET);
  assert.equal((await paid({request:webhook(),env:live,waitUntil:()=>assert.fail()})).status,404);
  assert.equal((await paid({request:webhook(),env,waitUntil:()=>assert.fail()})).status,200);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM meta_events").get().n,0);
});


test("delivery diagnostics distinguish errors and report actual eligible processing without leaking upstream text",async t=>{
  const {env,sqlite}=fixture(t);
  const response=await changeConsent(request({}),env,{accept:true});
  const cookie=response.headers.get("set-cookie").split(";")[0];
  const tasks=[];
  let upstream=Response.json({error:{code:190,error_subcode:463,message:"private payload and "+token}},{status:401});
  const calls=[];
  const invocations=t.mock.method(globalThis,"fetch",async function(_url,options){
    assert.equal(this,globalThis);
    if(options.redirect==="error") throw new TypeError('Invalid redirect value. Use "follow" or "manual".');
    assert.equal(options.redirect,"manual");
    calls.push(JSON.parse(options.body));
    if(upstream instanceof Error) throw upstream;
    return upstream.clone();
  });
  const queue=async()=> {
    const id=crypto.randomUUID();
    await track({request:request({name:"PageView",id,path:"/"},cookie),env,waitUntil:task=>tasks.push(task)});
    return id;
  };
  const rejected=await queue();
  await Promise.all(tasks.splice(0));
  assert.equal(invocations.mock.callCount(),1);
  assert.equal(calls[0].test_event_code,"TEST_FIXTURE");
  assert.deepEqual({...sqlite.prepare("SELECT reason,http_status,meta_code,meta_subcode,retryable FROM meta_delivery_attempts WHERE event_id=?").get(rejected)},
    {reason:"meta_authentication",http_status:401,meta_code:190,meta_subcode:463,retryable:0});
  upstream=new DOMException("private exception", "TimeoutError");
  const retried=await queue();
  await Promise.all(tasks.splice(0));
  let status=await metaDeliveryStatus(env,metaConfig(env),0);
  assert.equal(status.queue.eligible,0);
  assert.ok(status.queue.next_retry>0);
  assert.doesNotMatch(JSON.stringify(status),/private|fixture-only|not-a-real-token/);
  sqlite.prepare("UPDATE meta_events SET next_attempt=0 WHERE id=?").run(retried);
  assert.equal((await metaDeliveryStatus(env,metaConfig(env),0)).queue.eligible,1);
  upstream=Response.json({events_received:1});
  assert.deepEqual(await drainMeta(env,{limit:1}),{processed:1,delivered:1,pending:0,failed:0,skipped:0});
  assert.equal(calls.at(-1).data[0].event_id,retried);
  status=await metaDeliveryStatus(env,metaConfig(env),0);
  assert.equal(status.queue.eligible,0);
  assert.ok(status.diagnostics.some(row=>row.reason==="network_timeout"&&row.retryable===1));
  assert.ok(status.diagnostics.some(row=>row.reason==="accepted"&&row.http_status===200));
});


test("Workers-compatible Meta requests refuse redirect hops and probes never include credentials",async t=>{
  const {env,sqlite}=fixture(t);
  const config=metaConfig(env);
  let probed=0;
  const probe=await probeMetaConnection(config,async(url,options)=>{
    probed++;
    assert.equal(url,"https://graph.facebook.com/v25.0/123456789012345/events");
    assert.equal(options.method,"GET");
    assert.equal(options.redirect,"manual");
    assert.equal(options.headers,undefined);
    assert.equal(options.body,undefined);
    return new Response(null,{status:400});
  });
  assert.equal(probed,1);
  assert.equal(probe.http,400);
  assert.equal(probe.reachable,true);
  const cookie=(await changeConsent(request({}),env,{accept:true})).headers.get("set-cookie").split(";")[0];
  let calls=0;
  t.mock.method(globalThis,"fetch",async(url,options)=>{
    calls++;
    assert.match(url,/^https:\/\/graph\.facebook\.com\//);
    assert.equal(options.redirect,"manual");
    return new Response(null,{status:302,headers:{location:"https://untrusted.example/path"}});
  });
  const tasks=[];
  await track({request:request({name:"PageView",id:crypto.randomUUID(),path:"/"},cookie),env,waitUntil:task=>tasks.push(task)});
  await Promise.all(tasks);
  assert.equal(calls,1);
  const state=sqlite.prepare("SELECT reason,http_status,retryable FROM meta_delivery_attempts").get();
  assert.deepEqual({...state},{reason:"upstream_redirect",http_status:302,retryable:0});
});

test("transport exceptions are allowlisted to fixed labels without message or cause data",()=>{
  const cases=[
    [new TypeError('Invalid redirect value. Use "follow" or "manual".'),"runtime_redirect_mode",false],
    [new TypeError("network fetch failed",{cause:{code:"ENOTFOUND"}}),"dns_failure",true],
    [new TypeError("certificate failure"),"tls_failure",true],
    [new TypeError("connection reset"),"connection_failure",true],
    [new ReferenceError("private-data"),"runtime_request_failure",false],
    [new DOMException("private-data","TimeoutError"),"network_timeout",true],
  ];
  for(const [error,reason,retryable] of cases) assert.deepEqual(metaTransportFailure(error),{reason,retryable});
});


test("Preview test events cannot target the production dataset or a substitute Preview dataset",async t=>{
  const {env,sqlite}=fixture(t);
  const productionPixel="29998880216394782";
  assert.equal(metaConfig({...env,META_PIXEL_ID:productionPixel,META_PREVIEW_PIXEL_ID:productionPixel}),null);
  assert.equal(metaConfig({...env,META_PREVIEW_PIXEL_ID:undefined}),null);
  assert.equal(metaConfig({...env,META_PREVIEW_PIXEL_ID:"123456789999999"}),null);
  const consent=await changeConsent(request({}),env,{accept:true});
  const cookie=consent.headers.get("set-cookie").split(";")[0];
  const id=crypto.randomUUID();
  const tasks=[];
  t.mock.method(globalThis,"fetch",async()=>new Response(null,{status:503}));
  await track({request:request({name:"PageView",id,path:"/"},cookie),env,waitUntil:task=>tasks.push(task)});
  await Promise.all(tasks);
  sqlite.exec("UPDATE meta_events SET next_attempt=0");
  assert.equal(sqlite.prepare("SELECT destination_pixel FROM meta_events").get().destination_pixel,env.META_PIXEL_ID);
  const different={...env,META_PIXEL_ID:"123456789999999",META_PREVIEW_PIXEL_ID:"123456789999999"};
  assert.equal(await deliverMeta(different,id,()=>assert.fail("Changed dataset cannot claim queued events")),"skipped");
  sqlite.exec("UPDATE meta_events SET destination_pixel=NULL");
  assert.equal(await deliverMeta(env,id,()=>assert.fail("Unknown original dataset cannot claim queued events")),"skipped");
});

test("every storefront page that can be visited is accepted by both tracking allowlists", async () => {
  const {metaRoutes} = await import("../functions/_meta.js");
  const {readFileSync} = await import("node:fs");
  const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const list = (source, pattern) => [...source.match(pattern)[1].matchAll(/"([^"]+)"/g)].map(match => match[1]);
  const pages = list(read("functions/_middleware.js"), /storefrontPages = new Set\(\[([\s\S]*?)\]\)/)
    .filter(path => path !== "/index.html");
  const browser = new Set(list(read("public/meta-tracking.js"), /const paths = new Set\(\[([\s\S]*?)\]\)/));
  for (const path of pages) {
    assert.ok(metaRoutes.has(path), "server allowlist is missing " + path);
    assert.ok(browser.has(path), "browser allowlist is missing " + path);
  }
});

test("both storefronts load one shared copy of the tracking module and make no game-count claim", async () => {
  const {readFileSync} = await import("node:fs");
  const read = path => readFileSync(new URL("../public/" + path, import.meta.url), "utf8");
  const version = source => source.match(/meta-tracking\.js\?v=([\w-]+)/)[1];
  assert.equal(version(read("shopify-stage/index.html")), version(read("shopify-stage/store.js")));
  assert.doesNotMatch(read("index.html").match(/<div class="pr-hero-trust">([\s\S]*?)<\/div>/)[1], /games/i);
  assert.doesNotMatch(read("shopify-stage/index.html").match(/<ul class="nx-facts">([\s\S]*?)<\/ul>/)[1], /games/i);
});
