import assert from "node:assert/strict";
import test from "node:test";
import { restockAdminQuery } from "../functions/_restock-shopify.js";
import { dispatchMode, restockEligibility } from "../functions/_restock-engine.js";
import { restockProduct } from "../functions/_restock.js";
import { testEmail } from "../functions/api/admin/restock/test-email.js";
import { runReconciliation } from "../workers/restock-reconciler/worker.js";

const shop = "fixture.myshopify.com";
const scopeText = "read_products,read_inventory,read_locations";
const scoped = scopeText.split(",").map(handle => ({handle}));
const request = new Request("https://fixture.example");
const secret = "fixture-not-a-live-secret-long-enough";
const installation = (domain = shop, partnerDevelopment = false) => ({
  shop: { myshopifyDomain: domain, plan: {partnerDevelopment} }, currentAppInstallation: { accessScopes: scoped },
});
const clientConfig = id => ({ SHOPIFY_STORE_DOMAIN:shop, RESTOCK_PRODUCTION_SHOP:shop,
  RESTOCK_SHOPIFY_CLIENT_ID:id, RESTOCK_SHOPIFY_CLIENT_SECRET:secret });

test("Shopify caches one concurrent exchange and refreshes safely before expiry", async () => {
  const env = clientConfig("fixture-expiry");
  let now = 10_000, exchanges = 0;
  const used = [];
  const fetcher = async (url, options) => {
    if (url.endsWith("/oauth/access_token")) {
      assert.equal(url,`https://${shop}/admin/oauth/access_token`);
      assert.deepEqual(Object.fromEntries(options.body), {grant_type:"client_credentials",client_id:env.RESTOCK_SHOPIFY_CLIENT_ID,client_secret:secret});
      assert.equal(options.redirect,"error");
      return Response.json({access_token:"fixture-token-"+ ++exchanges,scope:scopeText,expires_in:100});
    }
    used.push(options.headers["X-Shopify-Access-Token"]);
    return Response.json({data:installation()});
  };
  const call = () => restockAdminQuery(env,"fixture",{}, {fetcher,clock:()=>now});
  await Promise.all([call(),call(),call()]);
  assert.equal(exchanges,1);
  now += 89_000;
  assert(await call());
  assert.equal(exchanges,1);
  now += 1001;
  assert(await call());
  assert.equal(exchanges,2);
  assert.deepEqual(used,["fixture-token-1","fixture-token-1","fixture-token-1","fixture-token-1","fixture-token-2"]);
});

test("Shopify retries an authentication failure once and rejects wrong shop, dev store and excessive scopes", async () => {
  const env = clientConfig("fixture-retry");
  let issued = 0, admin = 0;
  const make = outcome => async url => {
    if (url.endsWith("/oauth/access_token")) return Response.json({access_token:"fixture-"+ ++issued,scope:scopeText,expires_in:100});
    admin++;
    return outcome(admin);
  };
  const result = await restockAdminQuery(env,"fixture",{}, {fetcher:make(i=>i===1?new Response(null,{status:401}):Response.json({data:installation()}))});
  assert(result);
  assert.equal(issued,2);
  assert.equal(admin,2);
  admin = 0;
  assert.equal(await restockAdminQuery(env,"fixture",{}, {fetcher:make(()=>new Response(null,{status:401}))}),null);
  assert.equal(admin,2);
  for (const data of [installation("another.myshopify.com"), installation(shop,true),
    {...installation(), currentAppInstallation:{accessScopes:[...scoped,{handle:"write_products"}]}}]) {
    assert.equal(await restockAdminQuery({...env,RESTOCK_SHOPIFY_CLIENT_ID:"",RESTOCK_SHOPIFY_CLIENT_SECRET:"",RESTOCK_ADMIN_READ_TOKEN:"fixture-legacy"},"fixture",{}, {fetcher:()=>Response.json({data})}),null);
  }
  assert(await restockAdminQuery({...env,RESTOCK_SHOPIFY_CLIENT_ID:"",RESTOCK_SHOPIFY_CLIENT_SECRET:"",RESTOCK_ADMIN_READ_TOKEN:"fixture-legacy"},
    "fixture",{}, {fetcher:()=>Response.json({data:installation()})}));
  assert.equal(await restockAdminQuery({...env,SHOPIFY_STORE_DOMAIN:"wrong.myshopify.com"},"fixture",{}, {fetcher:()=>assert.fail()}),null);
  assert.equal(await restockAdminQuery({...env,RESTOCK_SHOPIFY_CLIENT_SECRET:"",RESTOCK_ADMIN_READ_TOKEN:"fixture-legacy"},"fixture",{}, {fetcher:()=>assert.fail()}),null);
  assert.equal(await restockAdminQuery(clientConfig("wrong-scope"),"fixture",{}, {fetcher:()=>Response.json({
    access_token:"fixture",scope:scopeText+",write_products",expires_in:100,
  })}),null);
});

test("dispatch rechecks exact variant, SKU, Shopify location, stock and market against an approved release", async () => {
  const now = 1_750_000_000;
  const item = restockProduct("lite","purple"), id="gid://shopify/ProductVariant/12", location="gid://shopify/Location/30";
  const photo = "/images/r36s-transparent-purple.png";
  const env = {...clientConfig("inventory"), CF_PAGES_BRANCH:"main", RESTOCK_DISPATCH_ENABLED:"true",
    SHOPIFY_STOREFRONT_ENABLED:"true", SHOPIFY_CART_ENABLED:"true", SHOPIFY_PURCHASING_ENABLED:"true",
    SHOPIFY_STOREFRONT_PRIVATE_TOKEN:secret, RESTOCK_EMAIL_SEND_KEY:secret, RESTOCK_EMAIL_FROM:"fixture@example.test",
    RESTOCK_SENDER_MAILING_ADDRESS:"Fixture address", RESTOCK_UNSUBSCRIBE_SECRET:secret,
    RESTOCK_VERIFIED_RELEASES:JSON.stringify({[item.sku]:{variantId:id,locationId:location,markets:["CA"],
      releaseKey:"fixture",verifiedAt:now,maxUnits:5,verifiedImage:photo}})};
  const physical = { id, sku:item.sku,product:{status:"ACTIVE"},inventoryItem:{tracked:true,inventoryLevel:{
    location:{id:location,isActive:true,fulfillsOnlineOrders:true},quantities:[{name:"available",quantity:4}],
  }}};
  const variant = {id,sku:item.sku,availableForSale:true,quantityAvailable:3,price:{amount:"44.99",currencyCode:"CAD"}};
  const check = (product = physical, node = variant, market = "CA", stamp = now) =>
    restockEligibility(env,request,item,market,stamp,{
      admin:async(_env,_query,variables)=>{assert.deepEqual(variables,{id,location});return {productVariant:product};},
      marketQuery:async(_config,_request,_query,variables)=>{assert.deepEqual(variables,{id,country:market});return {node};},
    });
  assert.deepEqual(await check(), {variantId:id,release:"fixture",price:4499,photo,units:3});
  for (const edit of [
    record=>{record.id="gid://shopify/ProductVariant/99";},
    record=>{record.sku="WRONG";},
    record=>{record.product.status="DRAFT";},
    record=>{record.inventoryItem.inventoryLevel.location.id="gid://shopify/Location/999";},
    record=>{record.inventoryItem.inventoryLevel.location.fulfillsOnlineOrders=false;},
    record=>{record.inventoryItem.inventoryLevel.quantities[0].quantity=0;},
  ]) {
    const changed=structuredClone(physical);
    edit(changed);
    assert.equal(await check(changed),null);
  }
  assert.equal(await check(physical,{...variant,availableForSale:false}),null);
  assert.equal(await check(physical,{...variant,quantityAvailable:0}),null);
  assert.equal(await check(physical,variant,"US"),null);
  assert.equal(await check(physical,variant,"CA",now+86401),null);
  assert.equal(dispatchMode({...env,RESTOCK_DISPATCH_ENABLED:"false"}),false);
  assert.equal(dispatchMode({...env,SHOPIFY_PURCHASING_ENABLED:"false"}),false);
  assert.equal(dispatchMode({...env,CF_PAGES_BRANCH:"preview"}),false);
});

test("admin test sends only to the configured inbox, requires Access and is idempotency-keyed and capped", async () => {
  const from = "https://fixture.example";
  const sku = "PR-R36S-LITE-PURPLE", requestId=crypto.randomUUID();
  const post = (data, origin=from) => new Request(from+"/api/admin/restock/test-email",{method:"POST",
    headers:{Origin:origin,"Content-Type":"application/json"},body:JSON.stringify(data)});
  let attempts=0;
  const DB={prepare(sql){
    assert.match(sql,/^\s*INSERT INTO restock_rate_limits/);
    return{bind(){return{run(){return{meta:{changes:++attempts<=3?1:0}};}};}};
  }};
  const env={DB,RESTOCK_TEST_EMAIL_ENABLED:"true",RESTOCK_TEST_EMAIL_RECIPIENT:"inbox@example.test",
    RESTOCK_EMAIL_FROM:"sender@example.test",RESTOCK_EMAIL_SEND_KEY:secret,RESTOCK_SENDER_MAILING_ADDRESS:"Fixture",
    RESTOCK_DISPATCH_ENABLED:"false",RESTOCK_AUTO_ENABLED:"false"};
  const input={sku,requestId}, keys=[];
  const authorize = async()=>{};
  const send = async(_env,to,message,key)=>{
    assert.equal(to,"inbox@example.test");
    assert.match(message.subject,/^TEST/);
    assert.match(message.text,/does not announce real availability/);
    assert.doesNotMatch(message.html,/Unsubscribe from this variant/);
    keys.push(key);
    return {id:"accepted"};
  };
  assert.equal((await testEmail(post(input),env,{send})).status,401);
  assert.equal((await testEmail(post(input,"https://other.example"),env,{authorize,send})).status,403);
  assert.equal((await testEmail(post({...input,to:"other@example.test"}),env,{authorize,send})).status,400);
  assert.equal((await testEmail(post(input),{...env,RESTOCK_TEST_EMAIL_ENABLED:"false"},{authorize,send})).status,409);
  for(let i=0;i<2;i++)assert.deepEqual(await (await testEmail(post(input),env,{authorize,send})).json(),{status:"provider_accepted"});
  assert.equal(keys[0],keys[1]);
  const failed=await testEmail(post(input),env,{authorize,send:async()=>({code:"provider_429"})});
  assert.equal(failed.status,502);
  assert.equal((await failed.json()).status,"provider_429");
  assert.equal((await testEmail(post(input),env,{authorize,send})).status,429);
});

test("scheduled reconciliation is inert by default and only calls the fixed authenticated endpoint", async () => {
  const enabled={RESTOCK_SCHEDULER_ENABLED:"true",RESTOCK_RECONCILE_KEY:secret};
  assert.deepEqual(await runReconciliation({},()=>assert.fail()),{state:"inactive"});
  const calls=[];
  const fetcher=async (url,options)=>{
    assert.match(url,/^https:\/\/shoppocketretro\.com\/api\/restock\/reconcile(?:\?|$)/);
    assert.equal(options.headers.Authorization,"Bearer "+secret);
    assert.equal(options.redirect,"error");
    calls.push([options.method,url]);
    return options.method==="GET"?Response.json({skus:["PR-R36S-LITE-PURPLE","PR-R36S-LITE-PURPLE","PR-R36S-DUAL-BLUE"]}):Response.json({});
  };
  assert.deepEqual(await runReconciliation(enabled,fetcher),{state:"completed",reconciled:2});
  assert.equal(calls.length,3);
  assert.deepEqual(await runReconciliation(enabled,()=>new Response(null,{status:409})),{state:"dispatch_disabled"});
});
