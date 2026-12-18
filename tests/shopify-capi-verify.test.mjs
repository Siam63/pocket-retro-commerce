import assert from "node:assert/strict";
import {test} from "node:test";
import {verifyShopifyInstallation} from "../scripts/verify-shopify-capi.mjs";
import {inspectCapiPreviewShop} from "../functions/_meta-shopify-preview.js";

const shop="pocket-retro-preview.myshopify.com";
const client={clientId:"sample-client",clientSecret:"example-private-fixture"};
const token="temporary-fixture-token";
const target="https://feature-meta-pixel-capi.pocket-retro-commerce.pages.dev/api/meta/shopify-paid";
const installation={app:{title:"Pocket Retro CAPI"},accessScopes:[{handle:"read_orders"}]};

test("temporary Shopify verification pins the test shop, lists only app-owned paid webhooks, and never returns credentials",async()=>{
  const calls=[];
  const result=await verifyShopifyInstallation(client,async(url,options)=>{
    calls.push({url,options});
    assert.equal(new URL(url).hostname,shop);
    assert.equal(options.redirect,"manual");
    if(url.endsWith("/oauth/access_token")){
      assert.equal(options.body.get("grant_type"),"client_credentials");
      assert.equal(options.body.get("client_secret"),client.clientSecret);
      return Response.json({access_token:token,scope:"read_orders",expires_in:86399});
    }
    assert.match(url,/\/2026-10\/graphql\.json$/);
    assert.equal(options.headers["x-shopify-access-token"],token);
    const {query,variables}=JSON.parse(options.body);
    assert.match(query,/^query /);
    if(query.includes("currentAppInstallation")) return Response.json({data:{shop:{myshopifyDomain:shop},currentAppInstallation:installation}});
    assert.match(query,/topics: \[ORDERS_PAID\]/);
    return Response.json({data:{webhookSubscriptions:!variables.after ?
      {nodes:[{uri:target}],pageInfo:{hasNextPage:true,endCursor:"next"}} :
      {nodes:[{uri:"https://different.example/order-paid"}],pageInfo:{hasNextPage:false}}}});
  });
  assert.equal(calls.length,4);
  assert.deepEqual(result.subscriptions,{exact:1,elsewhere:1});
  assert.deepEqual(result.scopes,["read_orders"]);
  assert.doesNotMatch(JSON.stringify(result),/fixture|different\.example/);
});

test("wrong installations, missing scope and redirects fail without leaking upstream content",async()=>{
  for(const details of [
    {shop:{myshopifyDomain:"wrong.myshopify.com"},currentAppInstallation:installation},
    {shop:{myshopifyDomain:shop},currentAppInstallation:{...installation,app:{title:"Other app"}}},
    {shop:{myshopifyDomain:shop},currentAppInstallation:{...installation,accessScopes:[]}},
  ]) {
    let calls=0;
    await assert.rejects(verifyShopifyInstallation(client,async()=>{
      calls++;
      return calls===1?Response.json({access_token:token,scope:"read_orders",expires_in:86399}):Response.json({data:details});
    }),/different store|not Pocket Retro CAPI|missing read_orders/);
    assert.equal(calls,2);
  }
  await assert.rejects(verifyShopifyInstallation(client,async()=>new Response(client.clientSecret,{
    status:302,headers:{location:"https://different.example"},
  })),error=>error.message.endsWith("HTTP 302.")&&!error.message.includes(client.clientSecret));
});

test("protected storefront preflight refuses mismatched store domains before fetching Shopify",async t=>{
  const fetch=t.mock.method(globalThis,"fetch");
  const request=new Request(target);
  const check=await inspectCapiPreviewShop(request,{SHOPIFY_STORE_DOMAIN:"wrong.myshopify.com",
    SHOPIFY_STOREFRONT_PRIVATE_TOKEN:token});
  assert.equal(check.status,"check_preview_store_and_token");
  assert.equal(fetch.mock.callCount(),0);
  assert.doesNotMatch(JSON.stringify(check),/temporary-fixture|wrong\.myshopify/);
});

test("protected storefront preflight verifies authentication and reports only mapped visible counts",async t=>{
  const productId="gid://shopify/Product/15609985859804";
  const dualId="gid://shopify/Product/15609985794268";
  const empty=()=>({status:"draft",id:productId,variants:{nodes:[]}});
  const fetch=t.mock.method(globalThis,"fetch",async(url,options)=>{
    assert.equal(new URL(url).hostname,shop);
    assert.equal(options.headers["Shopify-Storefront-Private-Token"],token);
    const body=JSON.parse(options.body);
    if(body.query.includes("PocketRetroShop")) return Response.json({data:{shop:{name:"Preview"}}});
    assert.deepEqual(body.variables.ids,[productId,dualId]);
    return Response.json({data:{nodes:[empty()]}});
  });
  const result=await inspectCapiPreviewShop(new Request(target),{SHOPIFY_STORE_DOMAIN:shop,
    SHOPIFY_STOREFRONT_PRIVATE_TOKEN:token,SHOPIFY_PRODUCT_IDS:JSON.stringify({standard:productId,dual:dualId})});
  assert.equal(fetch.mock.callCount(),2);
  assert.equal(result.status,"no_published_mapped_products");
  assert.deepEqual(result.mappings,[{key:"standard",visible:0},{key:"dual",visible:0}]);
  assert.doesNotMatch(JSON.stringify(result),/temporary-fixture|gid:/);
});

test("registration requires affirmative approval and verifies exactly one Preview subscription",async()=>{
  let writes=0;
  let lastApproval=false;
  const fetcher=async(url,options)=>{
    if(url.endsWith("/oauth/access_token")) return Response.json({access_token:token,scope:"read_orders",expires_in:86399});
    const body=JSON.parse(options.body);
    if(body.query.includes("currentAppInstallation")) return Response.json({data:{shop:{myshopifyDomain:shop},currentAppInstallation:installation}});
    if(body.query.startsWith("mutation")){
      assert.equal(lastApproval,true);
      assert.equal(new URL(url).hostname,shop);
      assert.match(body.query,/topic: ORDERS_PAID/);
      assert.deepEqual(body.variables,{subscription:{uri:target,format:"JSON"}});
      writes++;
      return Response.json({data:{webhookSubscriptionCreate:{webhookSubscription:{uri:target},userErrors:[]}}});
    }
    return Response.json({data:{webhookSubscriptions:{nodes:writes?[{uri:target}]:[],pageInfo:{hasNextPage:false}}}});
  };
  assert.equal((await verifyShopifyInstallation(client,fetcher,{approveRegistration:()=>false})).registration,"declined");
  assert.equal(writes,0);
  const result=await verifyShopifyInstallation(client,fetcher,{approveRegistration:report=>{
    assert.deepEqual(report.subscriptions,{exact:0,elsewhere:0});
    lastApproval=true;
    return true;
  }});
  assert.equal(result.registration,"verified");
  assert.deepEqual(result.subscriptions,{exact:1,elsewhere:0});
  assert.equal((await verifyShopifyInstallation(client,fetcher,{approveRegistration:()=>assert.fail()})).registration,"already_present");
  assert.equal(writes,1);
});

test("an ambiguous mutation is reconciled read-only and never retried",async()=>{
  let writes=0;
  const result=await verifyShopifyInstallation(client,async(url,options)=>{
    if(url.endsWith("/oauth/access_token")) return Response.json({access_token:token,scope:"read_orders",expires_in:86399});
    const {query}=JSON.parse(options.body);
    if(query.includes("currentAppInstallation")) return Response.json({data:{shop:{myshopifyDomain:shop},currentAppInstallation:installation}});
    if(query.startsWith("mutation")) {
      writes++;
      throw new Error("network fixture");
    }
    return Response.json({data:{webhookSubscriptions:{nodes:writes?[{uri:target}]:[],pageInfo:{hasNextPage:false}}}});
  },{approveRegistration:()=>true});
  assert.equal(result.registration,"verified_after_ambiguous_response");
  assert.equal(writes,1);
});

test("registration reports sanitized Shopify permission denials and never retries them",async()=>{
  for(const status of [200,403]){
    let writes=0;
    let reads=0;
    const response={errors:[{message:"Access denied: protected customer data Level 1 for private@example.test",
      path:["webhookSubscriptionCreate","private@example.test"],extensions:{code:"ACCESS_DENIED",token}}]};
    await assert.rejects(verifyShopifyInstallation(client,async(url,options)=>{
      if(url.endsWith("/oauth/access_token")) return Response.json({access_token:token,scope:"read_orders",expires_in:86399});
      const {query}=JSON.parse(options.body);
      if(query.includes("currentAppInstallation")) return Response.json({data:{shop:{myshopifyDomain:shop},currentAppInstallation:installation}});
      if(query.startsWith("mutation")) { writes++; return Response.json(response,{status}); }
      reads++;
      return Response.json({data:{webhookSubscriptions:{nodes:[],pageInfo:{hasNextPage:false}}}});
    },{approveRegistration:()=>true}),error=>{
      assert.equal(error.diagnostic.registration.httpStatus,status);
      assert.deepEqual(error.diagnostic.subscriptions,{exact:0,elsewhere:0});
      assert.deepEqual(error.diagnostic.registration.errors,[{source:"graphql",code:"ACCESS_DENIED",
        field:["webhookSubscriptionCreate","[redacted]"],message:"Shopify requires or denied protected customer data access."}]);
      assert.doesNotMatch(JSON.stringify(error.diagnostic),/private@example|fixture-token/);
      return true;
    });
    assert.equal(writes,1);
    assert.equal(reads,3);
  }
});

test("registration requests userErrors.message and reports safe fields and normalized text",async()=>{
  let writes=0;
  await assert.rejects(verifyShopifyInstallation(client,async(url,options)=>{
    if(url.endsWith("/oauth/access_token")) return Response.json({access_token:token,scope:"read_orders",expires_in:86399});
    const {query}=JSON.parse(options.body);
    if(query.includes("currentAppInstallation")) return Response.json({data:{shop:{myshopifyDomain:shop},currentAppInstallation:installation}});
    if(query.startsWith("mutation")) {
      writes++;
      assert.match(query,/userErrors \{ field message \}/);
      return Response.json({data:{webhookSubscriptionCreate:{webhookSubscription:null,userErrors:[
        {field:["webhookSubscription","uri"],message:"Invalid URI https://example.test/?secret="+token},
        {field:["private@example.test"],message:"private@example.test",extensions:{code:token}},
      ]}}});
    }
    return Response.json({data:{webhookSubscriptions:{nodes:[],pageInfo:{hasNextPage:false}}}});
  },{approveRegistration:()=>true}),error=>{
    assert.equal(error.diagnostic.registration.code,"MUTATION_USER_ERRORS");
    assert.equal(error.diagnostic.registration.httpStatus,200);
    assert.deepEqual(error.diagnostic.registration.errors[0],{source:"userErrors",field:["webhookSubscription","uri"],
      message:"Shopify rejected the webhook destination."});
    assert.deepEqual(error.diagnostic.registration.errors[1].field,["[redacted]"]);
    assert.doesNotMatch(JSON.stringify(error.diagnostic),/example\.test|fixture-token/);
    return true;
  });
  assert.equal(writes,1);
});

test("ambiguous transport plus failed read-back reports both errors without exposing details",async()=>{
  let writes=0;
  await assert.rejects(verifyShopifyInstallation(client,async(url,options)=>{
    if(url.endsWith("/oauth/access_token")) return Response.json({access_token:token,scope:"read_orders",expires_in:86399});
    const {query}=JSON.parse(options.body);
    if(query.includes("currentAppInstallation")) return Response.json({data:{shop:{myshopifyDomain:shop},currentAppInstallation:installation}});
    if(query.startsWith("mutation")) {
      writes++;
      throw new Error("private@example.test "+token);
    }
    if(writes) return new Response("private@example.test",{status:503});
    return Response.json({data:{webhookSubscriptions:{nodes:[],pageInfo:{hasNextPage:false}}}});
  },{approveRegistration:()=>true}),error=>{
    assert.deepEqual(error.diagnostic,{registration:{httpStatus:null,code:"NO_HTTP_RESPONSE"},
      readback:{httpStatus:503,code:"HTTP_ERROR"}});
    return true;
  });
  assert.equal(writes,1);
});
