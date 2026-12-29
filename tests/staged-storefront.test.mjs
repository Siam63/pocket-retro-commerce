import test from "node:test";
import assert from "node:assert/strict";
import { onRequest } from "../functions/_middleware.js";
import { onRequestGet as getCart, onRequestPost as postCart } from "../functions/api/cart.js";
import { showProductPhoto } from "../public/product-photo.js";
import { restockQuantity } from "../public/contact-form.js";
import { readFileSync } from "node:fs";
import { editions, consoleImage, localConsoleSources, isIllustrativeConsoleImage, isConsolePhotoPending } from "../public/catalogue.js";

test("storefront deep links preserve their URL and use the legacy page until Shopify browsing is enabled", async () => {
  const pagesRoutes = JSON.parse(readFileSync(new URL("../public/_routes.json", import.meta.url)));
  for (const path of ["/faq", "/gallery/", "/checkout", "/consoles", "/accessories", "/gaming-bundles", "/gaming-bundles/"]) {
    assert.ok(pagesRoutes.include.includes(path), `Cloudflare Pages must route ${path} through middleware`);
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

test("all 12 variants map to exact-colour images and correctly labelled exterior references", () => {
  assert.deepEqual(Object.values(editions).map(edition => [edition.price, edition.colours.length]), [[8499,12]]);

  const shared = ["r36s-transparent-black.png", "r36s-solid-white.png", "r36s-transparent-purple.png"];
  const dual = [...shared, "r36s-transparent-blue.png", "r36s-transparent-green.png",
    "r36s-reference-solid-red.webp", "r36s-lake-blue-64gb.png", "r36s-reference-yellow.webp", "r36s-reference-pink.webp",
    "r36s-transparent-orange.webp", "r36s-reference-pure-white-v2.webp", "r36s-reference-transparent-red.webp"];
  for (const [edition, names] of Object.entries({ dual })) {
    assert.deepEqual(editions[edition].colours.map(colour => consoleImage(edition, colour)), names.map(name => name ? "/images/" + name : ""));
    for (const colour of editions[edition].colours) {
      const image = consoleImage(edition, colour);
      assert.equal(isConsolePhotoPending(edition, colour), !image);
      if (!image) continue;
      const expectedLabel = edition === "dual" && ["orange", "red", "yellow", "pink", "pure-white", "transparent-red"].includes(colour);
      assert.equal(isIllustrativeConsoleImage(edition, colour, image), expectedLabel);
      const derivatives = localConsoleSources(image).split(", ").map(entry => entry.split(" ")[0]);
      assert.equal(derivatives.length, 2);
      for (const path of [image, ...derivatives]) assert.ok(readFileSync(new URL("../public" + path, import.meta.url)).length);
    }
  }
  assert.equal(consoleImage("lite", "yellow"), "");
  assert.equal(consoleImage("standard", "orange"), "");
  assert.equal(consoleImage("unsupported", "black"), "");
  assert.equal(consoleImage("dual", "constructor"), "");
  assert.equal(localConsoleSources("https://cdn.shopify.com/fixture.png"),"");
});


test("Pure White uses the same versioned photo family even with a supplied image, and Frost White stays separate", () => {
  const attrs = new Map();
  const image = {
    getAttribute: name => attrs.get(name),
    removeAttribute: name => attrs.delete(name),
    set src(value) { attrs.set("src", value); },
    set srcset(value) { attrs.set("srcset", value); },
  };
  const sizes = "(max-width: 760px) 85vw, 43vw";
  showProductPhoto(image, { edition: "dual", colour: "pure-white", image: "/images/r36s-solid-white.png", sizes });
  assert.equal(attrs.get("src"), "/images/r36s-reference-pure-white-v2.webp");
  assert.equal(attrs.get("srcset"), "/images/responsive/r36s-reference-pure-white-v2-480.webp 480w, /images/responsive/r36s-reference-pure-white-v2-960.webp 960w");
  image.onerror();
  assert.equal(attrs.get("src"), "/images/r36s-reference-pure-white-v2.webp");
  assert.equal(attrs.has("srcset"), false);
  showProductPhoto(image, { edition: "dual", colour: "white", sizes });
  assert.equal(attrs.get("src"), "/images/r36s-solid-white.png");
  assert.equal(attrs.get("srcset"), "/images/responsive/r36s-solid-white-480.webp 480w, /images/responsive/r36s-solid-white-960.webp 960w");
  showProductPhoto(image, { edition: "dual", colour: "pure-white", sizes });
  assert.match(attrs.get("srcset"), /pure-white-v2-960/);
});

test("flagship shows no aggregate rating and uses one customer-facing name", () => {
  assert.deepEqual(Object.keys(editions), ["dual"]);
  assert.equal(editions.dual.name, "R36S Original");
  assert.equal(editions.dual.rating, undefined);
  assert.doesNotMatch(readFileSync(new URL("../public/shopify-stage/store.js", import.meta.url), "utf8"), /aggregateRating/);
  assert.equal(editions.dual.badge, undefined);
});

test("old edition links redirect permanently to the flagship and retain the colour", async () => {
  for (const edition of ["standard", "lite"]) {
    const response = await onRequest({
      request: new Request("https://fixture.example/consoles?edition=" + edition + "&colour=white"),
      env: {}, next: () => assert.fail("Expected a redirect"),
    });
    assert.equal(response.status, 301);
    assert.equal(response.headers.get("Location"), "https://fixture.example/consoles?colour=white#pr-edition-shop");
  }
});

test("both storefronts present the same three tracked shipping rates in order", () => {
  for (const script of ["store-enhancements.js", "shopify-stage/store-enhancements.js"]) {
    const source = readFileSync(new URL("../public/" + script, import.meta.url), "utf8");
    const grid = source.match(/<div class="pr-shipping-grid">([\s\S]*?)<\/div>/)[1];
    const cards = [...grid.matchAll(/<span>([^<]+)<\/span><strong>([^<]+)<\/strong><p>([^<]+)<\/p>/g)];
    assert.deepEqual(cards.map(card => card.slice(1)), [
      ["CANADA STANDARD", "FREE", "Free Shipping to Canada, no minimum"],
      ["CANADA EXPRESS", "$20 CAD", "Tracked Express"],
      ["OUTSIDE CANADA", "Not yet", "Online orders ship within Canada only"],
    ]);
    assert.match(source, /Standard shipping is free on every Canadian order/);
  }
});

test("checkout-paused inquiry remains accessible after removing the obsolete restock banner", () => {
  const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  assert.doesNotMatch(html, /id="pr-restock-title"/);
  assert.match(html, /class="pr-restock-inquiry"[\s\S]*?Need help ordering\?[\s\S]*?href="\/contact\?inquiry=restock"/);
});

test("restock quantity defaults safely and accepts quantities from 1 through 20", () => {
  for (const value of ["1", "4", "20"]) assert.equal(restockQuantity(value), value);
  for (const value of [null, "", "0", "21", "2.5", "2e1", " 4", "-1"]) assert.equal(restockQuantity(value), "1");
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

test("each storefront starts from one entry script, and only the legacy one has a catalogue grid", () => {
  const readPublic = path => readFileSync(new URL("../public/" + path, import.meta.url), "utf8");
  const legacy = readPublic("index.html");
  assert.equal((legacy.match(/id="pr-catalogue-editions"/g) ?? []).length, 1);
  assert.doesNotMatch(legacy, /src="[^"]*catalogue-filter\.js/);
  assert.ok(legacy.includes('src="/holiday-shop.js?'));
  assert.match(readPublic("holiday-shop.js"), /from ['"][^'"]*catalogue-filter\.js\?v=[^'"]+/);
  const live = readPublic("shopify-stage/index.html");
  assert.ok(live.includes('src="/shopify-stage/store.js?'));
  assert.doesNotMatch(live + readPublic("shopify-stage/store.js"), /pr-catalogue-editions|catalogue-filter/);
});
