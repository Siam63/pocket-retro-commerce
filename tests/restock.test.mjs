import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { subscribe, unsubscribe, restockProducts, emailUnsubscribeToken, restockHash } from "../functions/_restock.js";
import { aggregateResponse, restockAggregate } from "../functions/_restock-report.js";
import { reconcileRestock } from "../functions/_restock-engine.js";
import { onRequestPost as inventoryEvent } from "../functions/api/restock/shopify-inventory.js";
import { onRequestGet as admin } from "../functions/api/admin/restock/index.js";
import { onRequestGet as reconcilePlan } from "../functions/api/restock/reconcile.js";
import { onRequestPost as dispatch } from "../functions/api/admin/restock/dispatch.js";

const migration = readFileSync(new URL("../migrations/0001_restock_subscriptions.sql", import.meta.url), "utf8");
const signalsMigration = readFileSync(new URL("../migrations/0002_restock_inventory_signal.sql", import.meta.url), "utf8");
const source = "https://fixture.example";
const secret = "fixture-secret-never-used-outside-local-tests";
const first = restockProducts[0];
const fixture = { edition:first.edition, colour:first.colour, email:"fixture@example.test", market:"CA",
  quantity:2, source:"catalogue", consent:true };

function db() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys=ON; CREATE TABLE contact_messages(id TEXT); INSERT INTO contact_messages VALUES ('legacy');");
  sqlite.exec(migration);
  sqlite.exec(migration);
  sqlite.exec(signalsMigration);
  const DB = {
    prepare(sql) {
      const statement=sqlite.prepare(sql);
      const bind=(...params)=>({
        bind,run:()=>({meta:{changes:statement.run(...params).changes}}),
        all:()=>({results:statement.all(...params)}),first:()=>statement.get(...params),
      });
      return bind();
    },
    batch(rows) {
      sqlite.exec("BEGIN");
      try {
        const results=rows.map(row=>row.all());
        sqlite.exec("COMMIT");
        return results;
      } catch(error) { sqlite.exec("ROLLBACK"); throw error; }
    },
  };
  return {DB,sqlite};
}
function post(body, path="/api/restock/subscribe") {
  return new Request(source+path,{method:"POST",headers:{Origin:source,"Content-Type":"application/json"},body:JSON.stringify(body)});
}

test("the additive migration preserves existing contacts, and all 12 SKUs can collect explicit consent", async () => {
  const env=db();
  for(const product of restockProducts) {
    const response=await subscribe(post({...fixture,edition:product.edition,colour:product.colour}),env);
    assert.equal(response.status,200,product.sku);
  }
  const catalogue=readFileSync(new URL("../MONDAY-LAUNCH-CHECKLIST.md",import.meta.url),"utf8");
  assert.equal(restockProducts.length,12);
  assert.equal(new Set(restockProducts.map(product=>product.sku)).size,12);
  for(const product of restockProducts) assert(catalogue.includes(product.sku));
  assert.equal(env.sqlite.prepare("SELECT count(*) n FROM contact_messages").get().n,1);
  const totals=await restockAggregate(env.DB);
  assert.equal(totals.customers,1);
  assert.equal(totals.subscriptions,12);
  assert.equal(totals.units,24);
  assert.equal(totals.potentialCents,restockProducts.reduce((sum,item)=>sum+item.price*2,0));
  assert(!JSON.stringify(totals).includes(fixture.email));
});

test("syntax, consent, variant, anti-abuse, same-origin and normalized duplicate protection", async () => {
  const env=db();
  for(const data of [{email:"..@example.test"},{consent:false},{edition:"standard"},{edition:"lite"},{quantity:"2"},{quantity:21},
    {website:"bot"},{market:"ZZ"}]) assert.equal((await subscribe(post({...fixture,...data}),env)).status,400);
  assert.equal((await subscribe(new Request(source,{method:"POST",body:"{}"}),env)).status,403);
  const [a,b]=await Promise.all([
    subscribe(post(fixture),env),
    subscribe(post({...fixture,email:" Fixture@Example.Test "}),env),
  ]);
  assert.equal(a.status,200);
  assert.equal(b.status,200);
  assert.deepEqual(await a.json(), { ok:true });
  assert.deepEqual(await b.json(), { ok:true });
  assert.equal((await restockAggregate(env.DB)).subscriptions,1);
  for(let i=0;i<46;i++)assert.equal((await subscribe(post(fixture),env)).status,200);
  assert.equal((await subscribe(post(fixture),env)).status,429);
  assert.equal((await subscribe(post(fixture),{...env,RESTOCK_COLLECTION_DISABLED:"true"})).status,503);
});

test("opaque cancellation is idempotent and permits renewed consent", async () => {
  const env={...db(),RESTOCK_UNSUBSCRIBE_SECRET:secret};
  assert.deepEqual(await (await subscribe(post(fixture),env)).json(),{ok:true});
  const id=env.sqlite.prepare("SELECT id FROM restock_subscriptions").get().id;
  const key=id + "." + await emailUnsubscribeToken(env,id);
  const legacyToken=crypto.randomUUID()+crypto.randomUUID();
  env.sqlite.prepare("UPDATE restock_subscriptions SET unsubscribe_hash=? WHERE id=?")
    .run(await restockHash(legacyToken),id);
  await unsubscribe(post({ key:id+"."+"0".repeat(64) }),env);
  assert.equal((await restockAggregate(env.DB)).subscriptions,1);
  for(let i=0;i<2;i++)assert.equal((await unsubscribe(post({key}),env)).status,200);
  assert.equal((await restockAggregate(env.DB)).subscriptions,0);
  assert.equal((await subscribe(post(fixture),env)).status,200);
  assert.equal((await restockAggregate(env.DB)).subscriptions,1);
  const current=env.sqlite.prepare("SELECT id FROM restock_subscriptions WHERE status='active'").get().id;
  env.sqlite.prepare("UPDATE restock_subscriptions SET unsubscribe_hash=? WHERE id=?").run(await restockHash(legacyToken),current);
  assert.equal((await unsubscribe(post({key:current+"."+legacyToken}),env)).status,200);
  assert.equal((await restockAggregate(env.DB)).subscriptions,0);
});

test("aggregate, admin, manual dispatch and signed Shopify event endpoints reject unauthorized requests", async () => {
  const env={...db(),RESTOCK_AGGREGATE_KEY:secret,RESTOCK_WEBHOOK_SECRET:secret,RESTOCK_WEBHOOK_SHOP:"fixture.myshopify.com"};
  assert.equal((await admin({request:new Request(source),env})).status,401);
  assert.equal((await dispatch({request:post({sku:first.sku,confirm:"SEND RESTOCK "+first.sku}),env})).status,401);
  assert.equal((await aggregateResponse(new Request(source),env)).status,401);
  const ok=await aggregateResponse(new Request(source,{headers:{Authorization:"Bearer "+secret}}),env);
  assert.equal(ok.status,200);
  assert.equal((await ok.json()).conversions,null);
  const payload = '{"inventory_item_id":12345,"location_id":67890}';
  const make=signature=>new Request(source,{method:"POST",body:payload,headers:{
    "X-Shopify-Hmac-Sha256":signature,"X-Shopify-Shop-Domain":"fixture.myshopify.com",
    "X-Shopify-Topic":"inventory_levels/update","X-Shopify-Event-Id":"event-fixture-1234"}});
  assert.equal((await inventoryEvent({request:make("bad"),env})).status,401);
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const sign=btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(payload)))));
  for(let i=0;i<2;i++)assert.equal((await inventoryEvent({request:make(sign),env})).status,202);
  assert.equal(env.sqlite.prepare("SELECT count(*) n FROM restock_inventory_events").get().n,1);
  assert.equal(env.sqlite.prepare("SELECT inventory_item_id FROM restock_inventory_events").get().inventory_item_id,"12345");
  assert.equal(env.sqlite.prepare("SELECT location_id FROM restock_inventory_events").get().location_id,"67890");
});

test("authenticated reconcile plan prioritizes matching signed event receipts and includes the periodic fallback", async () => {
  const secondary = restockProducts[1];
  const env={...db(),RESTOCK_RECONCILE_KEY:secret,RESTOCK_DISPATCH_ENABLED:"true",RESTOCK_AUTO_ENABLED:"true",
    CF_PAGES_BRANCH:"main",SHOPIFY_STOREFRONT_ENABLED:"true",SHOPIFY_CART_ENABLED:"true",SHOPIFY_PURCHASING_ENABLED:"true",
    SHOPIFY_STORE_DOMAIN:"fixture.myshopify.com",SHOPIFY_STOREFRONT_PRIVATE_TOKEN:secret,
    RESTOCK_PRODUCTION_SHOP:"fixture.myshopify.com",RESTOCK_ADMIN_READ_TOKEN:secret,RESTOCK_EMAIL_SEND_KEY:secret,
    RESTOCK_EMAIL_FROM:"fixture@example.test",RESTOCK_SENDER_MAILING_ADDRESS:"Fixture",RESTOCK_UNSUBSCRIBE_SECRET:secret,
    RESTOCK_VERIFIED_RELEASES:JSON.stringify({
      [first.sku]:{inventoryItemId:"1",locationId:"gid://shopify/Location/3"},
      [secondary.sku]:{inventoryItemId:"2",locationId:"gid://shopify/Location/3"},
    })};
  for(const product of [first,secondary]) await subscribe(post({...fixture,edition:product.edition,colour:product.colour}),env);
  env.sqlite.prepare("INSERT INTO restock_inventory_events(id,received_at,inventory_item_id,location_id) VALUES (?,?,?,?)")
    .run("fixture",Math.floor(Date.now()/1000),"2","3");
  const request = new Request(source,{ headers:{Authorization:"Bearer "+secret} });
  assert.equal((await reconcilePlan({request:new Request(source),env})).status,401);
  assert.equal((await reconcilePlan({request,env:{...env,RESTOCK_AUTO_ENABLED:"false"}})).status,409);
  const result = await reconcilePlan({request,env});
  assert.deepEqual(await result.json(),{skus:[secondary.sku,first.sku]});
  assert.equal(env.sqlite.prepare("SELECT count(*) n FROM restock_outbox").get().n,0);
});

test("verified stock queues a bounded batch, rechecks before sending, and retries with stable subscription ID", async () => {
  const env={...db(),RESTOCK_DISPATCH_ENABLED:"true",CF_PAGES_BRANCH:"main",SHOPIFY_STOREFRONT_ENABLED:"true",
    SHOPIFY_CART_ENABLED:"true",SHOPIFY_PURCHASING_ENABLED:"true",SHOPIFY_STORE_DOMAIN:"fixture.myshopify.com",
    SHOPIFY_STOREFRONT_PRIVATE_TOKEN:secret,RESTOCK_PRODUCTION_SHOP:"fixture.myshopify.com",RESTOCK_ADMIN_READ_TOKEN:secret,
    RESTOCK_EMAIL_SEND_KEY:secret,RESTOCK_EMAIL_FROM:"fixture@example.test",RESTOCK_SENDER_MAILING_ADDRESS:"Test address",
    RESTOCK_UNSUBSCRIBE_SECRET:secret};
  for(const email of ["one@example.test","two@example.test"])assert.equal((await subscribe(post({...fixture,email}),env)).status,200);
  const req=new Request(source);
  const availability={variantId:"gid://shopify/ProductVariant/1",release:"test-verified",units:2,price:5000,photo:"/images/test.webp"};
  let probes=0;
  const ids=[];
  const send=async(_env,row)=>{ids.push(row.id);return ids.length===1?{code:"provider_503",retry:true}:{id:"fixture-accepted"};};
  const eligibility=async(_env,_req,_product,market)=>market==="CA"?availability:null;
  const now=2000000000;
  assert.deepEqual(await reconcileRestock({...env,SHOPIFY_PURCHASING_ENABLED:"false"},req,first.sku,{eligibility,send,now}),
    {enabled:false,queued:0,sent:0});
  const initial=await reconcileRestock(env,req,first.sku,{eligibility:async(...args)=>{
    if(args[3]==="CA"&&++probes===1)return availability;
    return null;
  },send,now});
  assert.equal(initial.queued,1);
  assert.equal(initial.sent,0);
  assert.equal((await restockAggregate(env.DB)).queued,1);
  const renewed=async(...args)=>{
    const status=await eligibility(...args);
    return status && { ...status, release:"replacement-release" };
  };
  const failed=await reconcileRestock(env,req,first.sku,{eligibility:renewed,send,now:now+5});
  assert.equal(failed.sent,0);
  assert.equal((await restockAggregate(env.DB)).failed,1);
  const premature=await reconcileRestock(env,req,first.sku,{eligibility:renewed,send,now:now+20});
  assert.equal(premature.sent,0);
  const retried=await reconcileRestock(env,req,first.sku,{eligibility:renewed,send,now:now+200});
  assert.equal(retried.sent,1);
  assert.equal(ids.length,2);
  assert.equal(ids[0],ids[1]);
  assert.equal((await restockAggregate(env.DB)).sent,1);
  assert.equal((await reconcileRestock(env,req,first.sku,{eligibility:renewed,send,now:now+300})).sent,0);
});
