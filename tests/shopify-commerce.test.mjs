import assert from "node:assert/strict";
import { test } from "node:test";
import { colours, consoleImage, legacyConsoleVariant, supportsConsoleColour } from "../public/catalogue.js";
import { onRequestGet as getProducts } from "../functions/_shopify-products.js";
import { onRequestGet as getCart, onRequestPost as postCart } from "../functions/api/cart.js";

const domain = "shop.myshopify.com";
const origin = "https://pocket-retro.test";
const productId = n => "gid://shopify/Product/" + n;
const variantId = n => "gid://shopify/ProductVariant/" + n;
const id = "gid://shopify/Cart/mock?key=private";
const cookie = "pr_shopify_cart=" + encodeURIComponent(id);
const lineId = "gid://shopify/CartLine/example?cart=mock";
const env = {
  SHOPIFY_STORE_DOMAIN: domain,
  SHOPIFY_STOREFRONT_PRIVATE_TOKEN: "fixture-only",
  SHOPIFY_PRODUCT_IDS: JSON.stringify({ lite: productId(1), standard: productId(2), dual: productId(3), bundle: variantId(100) }),
  SHOPIFY_STOREFRONT_ENABLED: "true", SHOPIFY_CART_ENABLED: "true",
};
const cad = amount => ({ amount, currencyCode: "CAD" });
const fixtureVariant = (n, colour, amount, available = true) => ({
  id: variantId(n), availableForSale: available, selectedOptions: [{ name: "Colour", value: colour }],
  price: cad(amount), title: colour, product: { title: "R36S Dual RAM Edition" },
});
const permitted = [
  ["lite", "black white purple", "50.00"],
  ["standard", "black white purple", "55.00"],
  ["dual", "black white purple blue green red lake-blue yellow pink orange pure-white transparent-red", "75.00"],
];
const catalogueNodes = permitted.map(([, keys, price], i) => ({
  id: productId(i + 1),
  variants: { nodes: keys.split(" ").map((key, j) => fixtureVariant((i + 1) * 20 + j, colours[key][0], price, key !== "pink")) },
}));
const bundle = fixtureVariant(100, "Default Title", "14.99");
const item = catalogueNodes[2].variants.nodes[0];

function browserRequest(action, values = {}, session = true, requestOrigin = origin) {
  return new Request(origin + "/api/cart", {
    method: "POST",
    headers: {
      origin: requestOrigin, "content-type": "application/json",
      "CF-Connecting-IP": "192.0.2.15",
      ...(session ? { cookie } : {}),
    },
    body: JSON.stringify({ action, ...values }),
  });
}

function cartFixture({ quantity = 1, codes = [], url = `https://${domain}/checkouts/test`,
  variant = item, total = quantity * 55.00 } = {}) {
  return {
    id,
    checkoutUrl: url,
    totalQuantity: quantity,
    discountCodes: codes,
    cost: { subtotalAmount: cad((quantity * 55.00).toFixed(2)), totalAmount: cad(total.toFixed(2)) },
    lines: { pageInfo: { hasNextPage: false }, nodes: quantity ? [{
      id: lineId, quantity, cost: { totalAmount: cad(total.toFixed(2)) }, merchandise: variant,
    }] : [] },
  };
}

test("catalogue maps exactly the 12 supported configurations, live prices, and accessory IDs", async t => {
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, `https://${domain}/api/2026-04/graphql.json`);
    assert.equal(options.headers["Shopify-Storefront-Private-Token"], env.SHOPIFY_STOREFRONT_PRIVATE_TOKEN);
    assert.deepEqual(JSON.parse(options.body).variables.ids, [productId(3), variantId(100)]);
    const nodes = structuredClone(catalogueNodes);
    nodes[0].variants.nodes.push(fixtureVariant(150, "Sapphire Blue", "50.00"));
    nodes[2].variants.nodes[1].price = cad("53.25");
    return Response.json({ data: { nodes: [...nodes, bundle] } });
  });
  const request = new Request(origin + "/api/products");
  const response = await getProducts({ request, env });
  assert.equal(response.headers.get("cache-control"), "no-store");
  const data = await response.json();
  assert.equal(data.products.length, 13);
  for (const [i, [edition, keys, price]] of permitted.entries()) {
    if (edition !== "dual") {
      assert.ok(data.products.every(p => p.edition !== "lite"));
      continue;
    }
    assert.deepEqual(data.products.filter(p => p.edition === edition).map(p => [
      p.colour, p.id, p.price_cents, p.available,
    ]), keys.split(" ").map((key, j) => [
      key, variantId((i + 1) * 20 + j), key === "white" && edition === "dual" ? 5325 : Math.round(price * 100), key !== "pink",
    ]));
  }
  assert.equal(data.products.find(p => p.accessory === "bundle").id, bundle.id);
  assert.doesNotMatch(JSON.stringify(data), /fixture-only|checkoutUrl/);
});

test("missing secrets, unpublished products, ambiguous options, foreign currency and upstream failures", async t => {
  const request = new Request(origin + "/api/products");
  const unconfigured = await getProducts({ request, env: {} });
  assert.deepEqual(await unconfigured.json(), { products: [], status: "unconfigured", cartEnabled: false });
  const fetch = t.mock.method(globalThis, "fetch", async () => {
    const nodes = structuredClone(catalogueNodes);
    nodes[2].variants.nodes.push(fixtureVariant(151, "Vanta Black", "55.00"));
    nodes[2].variants.nodes[1].price.currencyCode = "USD";
    return Response.json({ data: { nodes: [nodes[2], null, null] } });
  });
  const partial = await getProducts({ request, env });
  assert.deepEqual((await partial.json()).products.map(p => p.id), Array.from({length:10}, (_,i)=>variantId(62+i)));
  fetch.mock.mockImplementation(async () => { throw Error("network fixture"); });
  const offline = await getProducts({ request, env });
  assert.equal(offline.status, 503);
  assert.deepEqual(await offline.json(), { products: [], status: "offline", cartEnabled: false });
});

test("cart creates, adds, updates, removes, verifies Shopify vouchers and carries an HttpOnly cart ID", async t => {
  let current = cartFixture();
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const { query, variables } = JSON.parse(options.body);
    calls.push({ query, variables, headers: options.headers });
    if (query.includes("PocketRetroCatalogue"))
      return Response.json({ data: { nodes: [...catalogueNodes, bundle] } });
    if (query.startsWith("\n  query")) return Response.json({ data: { cart: current } });
    const op = Object.keys({
      cartCreate: 1, cartLinesAdd: 1, cartLinesUpdate: 1, cartLinesRemove: 1, cartDiscountCodesUpdate: 1,
    }).find(name => query.includes(name + "("));
    assert.ok(op);
    if (op === "cartLinesUpdate") current = cartFixture({ quantity: variables.lines[0].quantity });
    if (op === "cartLinesRemove") current = cartFixture({ quantity: 0 });
    return Response.json({ data: { [op]: { cart: current, userErrors: [], warnings: [] } } });
  });

  const created = await postCart({ request: browserRequest("add", { variantId: item.id, bundleId: bundle.id }, false), env });
  assert.equal(created.status, 200);
  assert.match(created.headers.get("set-cookie"), /HttpOnly; SameSite=Lax/);
  assert.match(created.headers.get("set-cookie"), /Secure/);
  const createdCart = (await created.json()).cart;
  assert.equal(createdCart.total, 5500);
  assert.equal(createdCart.lines[0].image, consoleImage("dual", "black"));
  assert.equal(createdCart.lines[0].edition, "dual");
  assert.equal(createdCart.lines[0].colour, "black");
  assert.deepEqual(calls.at(-1).variables.input, {
    buyerIdentity: { countryCode: "CA" },
    lines: [{ merchandiseId: item.id, quantity: 1 }, { merchandiseId: bundle.id, quantity: 1 }],
  });
  assert.equal(calls.at(-1).headers["Shopify-Storefront-Buyer-IP"], "192.0.2.15");

  current = cartFixture({ quantity: 2 });
  const added = await postCart({ request: browserRequest("add", { variantId: item.id }), env });
  assert.equal((await added.json()).cart.quantity, 2);
  assert.match(calls.at(-1).query, /cartLinesAdd\(/);

  const stale = await postCart({ request: browserRequest("update", { lineId, expectedQuantity: 1, quantity: 3 }), env });
  assert.equal(stale.status, 409);
  assert.equal((await stale.json()).cart.quantity, 2);
  const updated = await postCart({ request: browserRequest("update", { lineId, expectedQuantity: 2, quantity: 3 }), env });
  assert.equal((await updated.json()).cart.quantity, 3);
  assert.deepEqual(calls.at(-1).variables, { cartId: id, lines: [{ id: lineId, quantity: 3 }] });

  current = cartFixture({ codes: [{ code: "RETRO5", applicable: true }], total: 50.00 });
  const applied = await postCart({ request: browserRequest("discount", { code: " RETRO5 " }), env });
  const quote = await applied.json();
  assert.equal(quote.cart.subtotal, 5500);
  assert.equal(quote.cart.total, 5000);
  assert.deepEqual(quote.cart.codes, [{ code: "RETRO5", applicable: true }]);
  assert.deepEqual(calls.at(-1).variables.discountCodes, ["RETRO5"]);
  assert.equal(quote.checkoutUrl, undefined);
  assert.doesNotMatch(JSON.stringify(quote), /key=private/);

  current = cartFixture({ codes: [{ code: "UNKNOWN", applicable: false }] });
  const invalid = await postCart({ request: browserRequest("discount", { code: "UNKNOWN" }), env });
  assert.deepEqual((await invalid.json()).cart.codes, [{ code: "UNKNOWN", applicable: false }]);

  const result = await postCart({ request: browserRequest("remove", { lineId, expectedQuantity: 1 }), env });
  assert.equal(result.status, 200);
  assert.equal((await result.json()).cart.quantity, 0);
  assert.deepEqual(calls.at(-1).variables.lineIds, [lineId]);
});

test("checkout, CSRF, unavailable lines, expired carts fail safely", async t => {
  const enabled = { ...env, SHOPIFY_PURCHASING_ENABLED: "true" };
  const blocked = await postCart({ request: browserRequest("checkout"), env });
  assert.equal(blocked.status, 503);
  assert.equal((await postCart({ request: browserRequest("add", { variantId: item.id }, true, "https://other.test"), env })).status, 403);

  let current = cartFixture();
  const fetch = t.mock.method(globalThis, "fetch", async (url, options) => {
    const { query } = JSON.parse(options.body);
    if (query.includes("PocketRetroCatalogue")) return Response.json({ data: { nodes: catalogueNodes } });
    return Response.json({ data: { cart: current } });
  });

  const save = await getCart({ request: new Request(origin + "/api/cart", { headers: { cookie } }), env: enabled });
  assert.equal((await save.json()).checkoutUrl, undefined);
  assert.doesNotMatch(JSON.parse(fetch.mock.calls.at(-1).arguments[1].body).query, /checkoutUrl/);
  const next = await postCart({ request: browserRequest("checkout"), env: enabled });
  assert.equal((await next.json()).checkoutUrl, `https://${domain}/checkouts/test`);

  current = cartFixture({ url: "https://different.example/checkout" });
  assert.equal((await postCart({ request: browserRequest("checkout"), env: enabled })).status, 503);
  current = cartFixture({ variant: { ...item, availableForSale: false } });
  assert.equal((await postCart({ request: browserRequest("checkout"), env: enabled })).status, 409);
  assert.equal((await postCart({ request: browserRequest("add", { variantId: variantId(68) }, false), env })).status, 409);

  current = null;
  const expired = await getCart({ request: new Request(origin + "/api/cart", { headers: { cookie } }), env });
  assert.equal((await expired.json()).cart, null);
  assert.match(expired.headers.get("set-cookie"), /Max-Age=0/);
});

test("mapping rejects malformed, duplicate and wrong-kind IDs before sending Shopify a request", async t => {
  const fetch = t.mock.method(globalThis, "fetch");
  const log = t.mock.method(console, "warn", () => {});
  const request = new Request(origin + "/api/products");
  for (const bad of ['{"lite":', { dual: [productId(1)] }, { dual: variantId(1) },
    { bundle: variantId(1), "hard-shell-case-only": variantId(1) }, { bundle: productId(1) }, { other: variantId(1) }]) {
    assert.equal((await getProducts({ request, env: { ...env, SHOPIFY_PRODUCT_IDS: bad } })).status, 503);
  }
  assert.equal(fetch.mock.callCount(), 0);
  assert.ok(log.mock.calls.every(call => JSON.parse(call.arguments[0]).category === "configuration"));
});

test("unpublished node errors do not discard other listings or expose upstream content", async t => {
  const log = t.mock.method(console, "warn", () => {});
  t.mock.method(globalThis, "fetch", async () => Response.json({
    data: { nodes: [null, catalogueNodes[2], null, null] },
    errors: [
      { path: ["nodes", 0], extensions: { code: "NOT_FOUND" }, message: "fixture-sensitive" },
      { path: ["nodes", 2], extensions: { code: "RESOURCE_NOT_FOUND" }, message: "fixture-sensitive" },
    ],
  }));
  const response = await getProducts({
    request: new Request(origin + "/api/products"),
    env: { ...env, SHOPIFY_PRODUCT_IDS: JSON.parse(env.SHOPIFY_PRODUCT_IDS) },
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).products.length, 12);
  assert.match(log.mock.calls[0].arguments[0], /unavailable_nodes/);
  assert.doesNotMatch(log.mock.calls[0].arguments[0], /fixture-sensitive/);
});

test("Preview diagnostics independently probe shop and separate failure categories without leaking data", async t => {
  const warning = t.mock.method(console, "warn", () => {});
  const info = t.mock.method(console, "info", () => {});
  const request = new Request("https://fixture.pages.dev/api/products");
  const preview = { ...env, SHOPIFY_CART_ENABLED: "false", SHOPIFY_PURCHASING_ENABLED: "false", CF_PAGES_BRANCH: "preview" };
  for (const [category, failCatalogue] of [
    ["http_auth", () => new Response("fixture-sensitive", { status: 401 })],
    ["http_redirect", () => new Response(null, { status: 302, headers: { location: "https://external.example" } })],
    ["graphql_auth", () => Response.json({ errors: [{ message: "fixture-sensitive", extensions: { code: "ACCESS_DENIED" } }] })],
    ["graphql", () => Response.json({ errors: [{ message: "fixture-sensitive" }] })],
    ["invalid_response", () => new Response("fixture-sensitive")],
    ["network", () => { throw new Error("fixture-sensitive"); }],
  ]) {
    const fetch = t.mock.method(globalThis, "fetch", async (url, options) => {
      const payload = JSON.parse(options.body);
      assert.equal(options.redirect, "manual");
      if (payload.query.includes("PocketRetroCatalogue")) return failCatalogue();
      assert.equal(payload.query, "query PocketRetroShop { shop { name } }");
      assert.equal(payload.variables, undefined);
      assert.equal(options.headers["Shopify-Storefront-Private-Token"], preview.SHOPIFY_STOREFRONT_PRIVATE_TOKEN);
      return Response.json({ data: { shop: { name: "fixture-sensitive" } } });
    });
    let pending;
    const response = await getProducts({ request, env: preview, waitUntil: promise => { pending = promise; } });
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { products: [], status: "offline", cartEnabled: false });
    assert.equal(await pending, true);
    assert.equal(fetch.mock.callCount(), 2);
    const lastWarning = warning.mock.calls.at(-1).arguments[0];
    const lastInfo = info.mock.calls.at(-1).arguments[0];
    assert.equal(JSON.parse(lastWarning).category, category);
    assert.equal(JSON.parse(lastInfo).category, "ok");
    assert.doesNotMatch(lastWarning + lastInfo, /fixture-sensitive|fixture-only/);
    fetch.mock.restore();
  }
});

 test("console images reject mismatched Shopify defaults and distinguish red and white variants", () => {
  const blue = {url:"https://cdn.shopify.com/blue.png",altText:"R36S Dual RAM Edition - Sapphire Blue"};
  for (const [colour, file] of Object.entries({ yellow: "yellow", pink: "pink", red: "solid-red", "pure-white": "pure-white-v2", "transparent-red": "transparent-red" })) {
    const expected = "/images/r36s-reference-" + file + ".webp";
    assert.equal(consoleImage("dual", colour, blue), expected);
    assert.equal(consoleImage("dual", colour, { url: blue.url, altText: "R36S Dual RAM Edition - " + colours[colour][0] }), expected);
  }
  assert.equal(consoleImage("dual","blue",blue),blue.url);
  assert.equal(consoleImage("dual","orange",blue),"/images/r36s-transparent-orange.webp");
  assert.equal(consoleImage("lite", "black"), "");
  assert.equal(consoleImage("dual", "orange", { url: blue.url, altText: "R36S Standard Edition - Solar Orange" }), "/images/r36s-transparent-orange.webp");
  assert.equal(consoleImage("dual", "orange", { url: blue.url, altText: "R36S Dual RAM Edition - Solar Orange" }), blue.url);
  assert.equal(consoleImage("dual", "blue", { ...blue, url: "https://unverified.example/image.png" }), "/images/r36s-transparent-blue.png");
  assert.equal(consoleImage("standard","black"),"");
 });

test("a cart priced for another country moves to Canada, hides stuck lines and survives an outage", async t => {
  let offline = true;
  let moves = 0;
  const stuck = { ...cartFixture(), totalQuantity: 0, buyerIdentity: { countryCode: "US" } };
  stuck.lines.nodes[0].quantity = 0;
  let stored = stuck;
  t.mock.method(globalThis,"fetch",async (url,options)=>{
    if (offline) throw Error("synthetic network outage");
    const { query,variables } = JSON.parse(options.body);
    if (query.includes("cartBuyerIdentityUpdate")) {
      moves += 1;
      assert.deepEqual(variables,{cartId:id,buyerIdentity:{countryCode:"CA"}});
      const { checkoutUrl, ...cart } = stored;
      stored = {...stored,buyerIdentity:{countryCode:"CA"}};
      return Response.json({data:{cartBuyerIdentityUpdate:{cart:{...cart,buyerIdentity:{countryCode:"CA"}},userErrors:[],warnings:[]}}});
    }
    if (query.includes("PocketRetroCatalogue")) return Response.json({data:{nodes:catalogueNodes}});
    return Response.json({data:{cart:stored}});
  });
  const load = () => getCart({env,request:new Request(origin + "/api/cart",{headers:{cookie}})});
  const failed = await load();
  assert.equal(failed.status,502);
  assert.equal(failed.headers.get("Set-Cookie"),null);
  offline = false;
  const { cart } = await (await load()).json();
  assert.equal(cart.country,"CA");
  assert.deepEqual(cart.lines,[]);
  await load();
  assert.equal(moves,1);

  const enabled = { ...env, SHOPIFY_PURCHASING_ENABLED: "true" };
  const empty = await postCart({env:enabled,request:browserRequest("checkout")});
  assert.equal(empty.status,409);
  stored = {...cartFixture(),buyerIdentity:{countryCode:"US"}};
  const checkout = await postCart({env:enabled,request:browserRequest("checkout")});
  assert.equal((await checkout.json()).checkoutUrl,`https://${domain}/checkouts/test`);
  assert.equal((await postCart({env,request:browserRequest("country",{country:"US"})})).status,400);
});

test("Shopify excludes and rejects all retired Standard and Lite variants", async t => {
  const nodes = structuredClone(catalogueNodes);
  const unsupportedIds = [...nodes[0].variants.nodes, ...nodes[1].variants.nodes].map(variant => variant.id);
  const extraColours = Object.keys(colours).filter(key => !["black", "white", "purple"].includes(key));
  for (const index of [0, 1]) {
    for (const colour of extraColours) {
      const id = 150 + unsupportedIds.length;
      unsupportedIds.push(variantId(id));
      nodes[index].variants.nodes.push(fixtureVariant(id, colours[colour][0], permitted[index][2]));
    }
  }
  const mocked = t.mock.method(globalThis, "fetch", async (_url, options) => {
    assert.match(JSON.parse(options.body).query, /\bnodes\b/);
    return Response.json({ data: { nodes: [...nodes, bundle] } });
  });
  const response = await getProducts({ request: new Request(origin + "/api/products"), env });
  const products = (await response.json()).products;
  assert.equal(products.filter(p => p.edition).length, 12);
  assert.deepEqual(products.filter(p => p.colour === "orange").map(p => p.edition), ["dual"]);
  for (const variantId of unsupportedIds) {
    assert.equal((await postCart({ request: browserRequest("add", { variantId }, false), env })).status, 409);
  }
  assert.equal(mocked.mock.callCount(), 25);
});

test("legacy parsing recognizes retired Lite IDs without enabling them", () => {
  for (const [edition, keys] of permitted) {
    for (const colour of Object.keys(colours)) {
      const variant = legacyConsoleVariant(colour + "-" + edition);
      assert.deepEqual(variant, { edition, colour });
      assert.equal(supportsConsoleColour(variant.edition, variant.colour), edition === "dual" && keys.split(" ").includes(colour));
    }
  }
  assert.deepEqual(legacyConsoleVariant("tblack"), { edition: "standard", colour: "black" });
  assert.equal(legacyConsoleVariant("silicone-case"), null);
});

test("an unsupported console already in a cart cannot have its quantity increased", async t => {
  const orange = fixtureVariant(151, "Unknown Colour", "55.00");
  const mocked = t.mock.method(globalThis, "fetch", async () => Response.json({data:{cart:cartFixture({variant:orange})}}));
  const response = await postCart({request:browserRequest("update",{lineId,quantity:2,expectedQuantity:1}),env});
  assert.equal(response.status,409);
  const result = await response.json();
  assert.match(result.error,/does not support/);
  assert.equal(result.cart.lines[0].available,false);
  const checkout = await postCart({request:browserRequest("checkout"),
    env:{...env,SHOPIFY_PURCHASING_ENABLED:"true"}});
  assert.equal(checkout.status,409);
  assert.equal((await checkout.json()).checkoutUrl,undefined);
  assert.equal(mocked.mock.callCount(),2);
});


test("retired console lines cannot be increased or checked out even after retitling", async t => {
  let variant = {...item, product: {title: "R36S Lite Edition"}};
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({data:{cart:cartFixture({variant})}}));
  const active = {...env, SHOPIFY_PURCHASING_ENABLED: "true"};
  assert.equal((await postCart({request:browserRequest("update",{lineId,quantity:2,expectedQuantity:1}),env:active})).status,409);
  assert.equal((await postCart({request:browserRequest("checkout"),env:active})).status,409);
  variant = {...item, product: {title: "R36S Original", id: productId(16001732542709)}};
  assert.equal((await postCart({request:browserRequest("update",{lineId,quantity:2,expectedQuantity:1}),env:active})).status,409);
  assert.equal((await postCart({request:browserRequest("checkout"),env:active})).status,409);
  assert.equal(fetch.mock.callCount(),4);
});

test("the CAPI Preview cart refuses a non-test store before contacting Shopify", async t => {
  const url = "https://feature-meta-pixel-capi.pocket-retro-commerce.pages.dev/api/cart";
  const env = {
    SHOPIFY_STOREFRONT_ENABLED: "true",
    SHOPIFY_STORE_DOMAIN: "production-example.myshopify.com",
  };
  const fetch = t.mock.method(globalThis, "fetch", () => {
    throw new Error("Unexpected Shopify request");
  });
  const get = await getCart({ request: new Request(url), env });
  const post = await postCart({
    request: new Request(url, {
      method: "POST",
      headers: { origin: new URL(url).origin, "content-type": "application/json" },
      body: "{}",
    }),
    env,
  });
  assert.equal(get.status, 503);
  assert.equal(post.status, 503);
  assert.equal(fetch.mock.callCount(), 0);
});

test("cart review Preview refuses a production Shopify target on either deployment URL", async t => {
  const fetch = t.mock.method(globalThis, "fetch", () => assert.fail("Shopify must not be contacted"));
  const urls = [
    ["https://codex-shopify-cart-readine.pocket-retro-commerce.pages.dev/api/cart", {}],
    ["https://fixture.pocket-retro-commerce.pages.dev/api/cart", { CF_PAGES_BRANCH: "codex/shopify-cart-readiness" }],
  ];
  for (const [url, deployment] of urls) {
    const response = await getCart({ request: new Request(url), env: {
      ...env, ...deployment, SHOPIFY_STORE_DOMAIN: "3hny9f-0h.myshopify.com",
    } });
    assert.equal(response.status, 503);
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test("production storefront rejects test credentials and cross-store console IDs", async t => {
  const fetch = t.mock.method(globalThis, "fetch", () => assert.fail("Shopify must not be contacted"));
  const request = new Request("https://shoppocketretro.com/api/products");
  const wrongShop = await getProducts({ request, env: {...env, SHOPIFY_STORE_DOMAIN:"pocket-retro-preview.myshopify.com"} });
  assert.equal((await wrongShop.json()).status, "unconfigured");
  const wrongMapping = await getProducts({request, env:{
    ...env, SHOPIFY_STORE_DOMAIN:"3hny9f-0h.myshopify.com",
    SHOPIFY_PRODUCT_IDS:JSON.stringify({standard:productId(15609985859804),dual:productId(15609985794268)}),
  }});
  assert.equal(wrongMapping.status, 503);
  assert.equal(fetch.mock.callCount(),0);
});

test("production checkout rechecks the live catalogue and rejects another store's URL", async t => {
  const production = "https://shoppocketretro.com";
  const store = "3hny9f-0h.myshopify.com";
  const standard = productId(16001732542709);
  const dual = productId(16001732673781);
  const active = {...env,SHOPIFY_STORE_DOMAIN:store, SHOPIFY_PURCHASING_ENABLED:"true",
    SHOPIFY_CHECKOUT_HOST:"pocket-retro-preview.myshopify.com",
    SHOPIFY_PRODUCT_IDS:JSON.stringify({standard,dual})};
  let cart = cartFixture({url:"https://pocket-retro-preview.myshopify.com/checkouts/test"});
  let variant = item;
  const fetch = t.mock.method(globalThis,"fetch", async (url,options) => {
    assert.equal(new URL(url).hostname,store);
    const {query} = JSON.parse(options.body);
    return Response.json({data:query.includes("PocketRetroCatalogue") ?
      {nodes:[{id:dual,variants:{nodes:[variant]}}]} : {cart}});
  });
  const send = () => postCart({request:new Request(production+"/api/cart",{
    method:"POST",headers:{origin:production,"content-type":"application/json",cookie},
    body:JSON.stringify({action:"checkout"}),
  }),env:active});
  assert.equal((await send()).status,503);
  cart = cartFixture({url:"https://"+store+"/checkouts/test"});
  variant = {...item,availableForSale:false};
  assert.equal((await send()).status,409);
  variant = item;
  const response = await send();
  assert.equal(response.status,200);
  assert.equal((await response.json()).checkoutUrl,cart.checkoutUrl);
  assert.equal(fetch.mock.callCount(),6);
});

test("Coming Soon products cannot be added, increased, or checked out by direct requests", async t => {
  const held = fixtureVariant(101, "Default Title", "10.00");
  const active = {...env, SHOPIFY_PURCHASING_ENABLED:"true",
    SHOPIFY_PRODUCT_IDS:JSON.stringify({standard:productId(2),dual:productId(3),"silicone-case":held.id})};
  const fetch = t.mock.method(globalThis,"fetch",async (_url, options) => {
    const {query} = JSON.parse(options.body);
    assert.doesNotMatch(query,/mutation/);
    return Response.json({data:query.includes("PocketRetroCatalogue") ?
      {nodes:[catalogueNodes[1],catalogueNodes[2],held]} : {cart:cartFixture({variant:held})}});
  });
  const add = await postCart({request:browserRequest("add",{variantId:held.id}),env:active});
  assert.equal(add.status,409);
  const fake = await postCart({request:browserRequest("add",{variantId:"protection"}),env:active});
  assert.equal(fake.status,400);
  const update = await postCart({request:browserRequest("update",{lineId,quantity:2,expectedQuantity:1}),env:active});
  assert.equal(update.status,409);
  const checkout = await postCart({request:browserRequest("checkout"),env:active});
  assert.equal(checkout.status,409);
  assert.equal((await checkout.json()).checkoutUrl,undefined);
  assert.equal(fetch.mock.callCount(),4);
});

test("visitors outside Canada get a Canadian cart, and an item Shopify cannot supply is reported as sold out", async t => {
  let supplied = true;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const { query, variables } = JSON.parse(options.body);
    if (query.includes("PocketRetroCatalogue")) return Response.json({ data: { nodes: catalogueNodes } });
    assert.match(query, /cartCreate/);
    assert.deepEqual(variables.input.buyerIdentity, { countryCode: "CA" });
    const cart = cartFixture();
    if (!supplied) { cart.lines.nodes[0].quantity = 0; cart.totalQuantity = 0; }
    return Response.json({ data: { cartCreate: { cart, userErrors: [],
      warnings: supplied ? [] : [{ code: "MERCHANDISE_OUT_OF_STOCK" }] } } });
  });
  const add = async () => {
    const request = browserRequest("add", { variantId: item.id }, false);
    Object.defineProperty(request, "cf", { value: { country: "US" } });
    return (await postCart({ env, request })).json();
  };
  const bought = await add();
  assert.equal(bought.notice, undefined);
  assert.equal(bought.cart.quantity, 1);
  supplied = false;
  const missing = await add();
  assert.match(missing.notice, /just sold out/);
  assert.deepEqual(missing.cart.lines, []);
});

test("a claimed holiday offer discounts every add, keeps other codes, expires and never loses the item", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-28T12:00:00-05:00") });
  let current = cartFixture();
  let outcome = "applied";
  let calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const { query, variables } = JSON.parse(options.body);
    if (query.includes("PocketRetroCatalogue")) return Response.json({ data: { nodes: catalogueNodes } });
    if (query.startsWith("\n  query")) return Response.json({ data: { cart: current } });
    const op = ["cartCreate", "cartLinesAdd", "cartDiscountCodesUpdate"].find(name => query.includes(name + "("));
    calls.push(op);
    let cart = current;
    if (op === "cartDiscountCodesUpdate") {
      assert.deepEqual(variables, { cartId: id, discountCodes: ["NEWYEAR10"] });
      if (outcome === "down") throw Error("fixture outage");
      cart = cartFixture({ codes: [{ code: "NEWYEAR10", applicable: outcome === "applied" }], total: outcome === "applied" ? 49.50 : 55 });
    }
    return Response.json({ data: { [op]: { cart, userErrors: [], warnings: [] } } });
  });
  const add = async (values = { offer: true }, session = true) => {
    calls = [];
    const response = await postCart({ request: browserRequest("add", { variantId: item.id, ...values }, session), env });
    assert.equal(response.status, 200);
    return response.json();
  };

  const created = await add({ offer: true }, false);
  assert.deepEqual(calls, ["cartCreate", "cartDiscountCodesUpdate"]);
  assert.equal(created.cart.total, 4950);
  assert.equal(created.notice, undefined);
  await add();
  assert.deepEqual(calls, ["cartLinesAdd", "cartDiscountCodesUpdate"]);
  await add({});
  assert.deepEqual(calls, ["cartLinesAdd"]);

  for (outcome of ["rejected", "down"]) {
    const kept = await add();
    assert.equal(kept.cart.quantity, 1);
    assert.match(kept.notice, /10% offer did not apply/);
  }
  outcome = "applied";
  current = cartFixture({ codes: [{ code: "RETRO5", applicable: true }], total: 50 });
  assert.equal((await add()).cart.codes[0].code, "RETRO5");
  assert.deepEqual(calls, ["cartLinesAdd"]);

  current = cartFixture();
  t.mock.timers.setTime(Date.parse("2027-01-01T00:00:00-05:00"));
  await add();
  assert.deepEqual(calls, ["cartLinesAdd"]);
});

test("emptying a discounted cart or using a code that does not fit is not reported as a cart adjustment", async t => {
  let result = {};
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const { query } = JSON.parse(options.body);
    if (query.includes("PocketRetroCatalogue")) return Response.json({ data: { nodes: catalogueNodes } });
    if (query.startsWith("\n  query")) return Response.json({ data: { cart: cartFixture() } });
    const op = ["cartLinesRemove", "cartLinesUpdate", "cartLinesAdd", "cartDiscountCodesUpdate"].find(name => query.includes(name + "("));
    return Response.json({ data: { [op]: { cart: cartFixture(result), userErrors: [], warnings: [{ code: result.warning }] } } });
  });
  const send = async (action, values, next) => {
    result = next;
    return (await postCart({ request: browserRequest(action, values), env })).json();
  };
  const line = { lineId, expectedQuantity: 1 };
  const codes = [{ code: "NEWYEAR10", applicable: false }];
  const emptied = await send("remove", line, { quantity: 0, codes, warning: "DISCOUNT_NO_ENTITLED_LINE_ITEMS" });
  assert.equal(emptied.cart.quantity, 0);
  assert.equal(emptied.notice, undefined);
  assert.equal((await send("discount", { code: "NOPE" }, { codes, warning: "DISCOUNT_NOT_FOUND" })).notice, undefined);
  assert.match((await send("update", { ...line, quantity: 5 }, { warning: "MERCHANDISE_NOT_ENOUGH_STOCK" })).notice, /adjusted your cart/);
  assert.match((await send("add", { variantId: item.id }, { codes, warning: "DISCOUNT_NOT_FOUND" })).notice, /adjusted your cart/);
});
