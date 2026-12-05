import test from "node:test";
import assert from "node:assert/strict";
import { onRequest } from "../functions/_middleware.js";
import { onRequestGet as getCart, onRequestPost as postCart } from "../functions/api/cart.js";
import { editions, consoleImage, localConsoleSources } from "../public/catalogue.js";

test("storefront deep links preserve their URL and use the legacy page until Shopify browsing is enabled", async () => {
  for (const path of ["/faq", "/gallery/", "/checkout", "/consoles", "/accessories"]) {
    for (const enabled of [false, true]) {
      const request = new Request("https://fixture.example" + path);
      const response = await onRequest({
        request,
        env: {
          SHOPIFY_STOREFRONT_ENABLED: String(enabled),
          ASSETS: { fetch: async asset => new Response(new URL(asset.url).pathname) },
        },
        next: () => { throw Error("The deep link must resolve to the selected storefront shell."); },
      });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("Cache-Control"), "no-store");
      assert.equal(await response.text(), enabled ? "/shopify-stage/" : "/");
    }
  }
});

test("Shopify URLs cannot activate shopping when the independent storefront switch is off", async () => {
  const env = { SHOPIFY_CART_ENABLED: "true", SHOPIFY_PURCHASING_ENABLED: "true" };
  let storefrontAssetCalled = false;
  const response = await onRequest({
    request: new Request("https://fixture.example/shopify-stage/store.js"),
    env,
    next: () => { storefrontAssetCalled = true; },
  });
  assert.equal(response.status, 404);
  assert.equal(storefrontAssetCalled, false);
  for (const handler of [getCart, postCart]) {
    assert.equal((await handler({ env, request: new Request("https://fixture.example/api/cart") })).status, 404);
  }
});

test("edition matrix exposes 18 approved choices and leaves missing photos empty", () => {
  assert.deepEqual(Object.values(editions).map(edition => [edition.price, edition.colours.length]), [[4499,3],[5499,3],[6499,12]]);
  assert.equal(editions.standard.position, "Best Value");
  assert.equal(editions.dual.position, "Fan Favourite");
  for (const colour of editions.lite.colours) assert.equal(consoleImage("lite",colour),"");
  for (const colour of ["yellow","pink","pure-white","transparent-red"]) assert.equal(consoleImage("dual",colour),"");
  assert.match(localConsoleSources(consoleImage("dual","black")),/480w,.*960w/);
  assert.equal(localConsoleSources("https://cdn.shopify.com/fixture.png"),"");
});


test("catalogue release blocks new legacy orders in both modes without blocking existing payment capture or contact", async () => {
  for (const enabled of [false,true]) {
    const env = { SHOPIFY_STOREFRONT_ENABLED:String(enabled) };
    for (const path of ["/api/checkout","/api/checkout/","/api/paypal/create"]) {
      const response = await onRequest({
        request:new Request("https://fixture.example"+path,{method:"POST"}),
        env,next:()=>{throw Error("Order handler must not run");}
      });
      assert.equal(response.status,503);
      assert.match((await response.json()).error,/temporarily paused/);
    }
    for (const path of ["/api/contact","/api/paypal/capture"]) {
      const response=await onRequest({
        request:new Request("https://fixture.example"+path,{method:"POST"}),
        env,next:()=>new Response("allowed")
      });
      assert.equal(await response.text(),"allowed");
    }
  }
});
