import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { privateCheckout } from "../functions/api/private-checkout.js";
import { restockHash } from "../functions/_restock.js";

const origin = "https://shoppocketretro.com";
const now = 1812340000;
const invite = "a".repeat(64);
const variant = "gid://shopify/ProductVariant/68687044051189";
const candidate = { id: variant, sku: "PR-R36S-STD-BLACK", availableForSale: true };
const price = { amount: "55.00", currencyCode: "CAD" };
const checkoutUrl = "https://3hny9f-0h.myshopify.com/checkouts/fixture";
const cart = {
  checkoutUrl, totalQuantity: 1, buyerIdentity: { countryCode: "CA" }, cost: { subtotalAmount: price },
  lines: { nodes: [{ quantity: 1, merchandise: candidate }], pageInfo: { hasNextPage: false } },
};

async function setup(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(readFileSync(new URL("../migrations/0003_private_checkout.sql", import.meta.url), "utf8"));
  return {
    DB: { prepare(sql) { return { bind(...args) { return { first: () => db.prepare(sql).get(...args) }; } }; } },
    CF_PAGES_BRANCH: "main", PRIVATE_CHECKOUT_ENABLED: "true", PRIVATE_CHECKOUT_EXPIRES_AT: String(now + 86400),
    PRIVATE_CHECKOUT_INVITE_HASH: await restockHash(invite), SHOPIFY_PURCHASING_ENABLED: "false",
    SHOPIFY_STOREFRONT_PRIVATE_TOKEN: "fixture", SHOPIFY_STORE_DOMAIN: "3hny9f-0h.myshopify.com",
  };
}

function request(data, cookie, from = origin, url = origin) {
  const headers = cookie ? { Cookie: cookie } : {};
  return new Request(url + "/api/private-checkout", data ? {
    method: "POST", headers: { ...headers, Origin: from, "Content-Type": "application/json" }, body: JSON.stringify(data),
  } : { headers });
}

test("private checkout fails closed on public, forged, expired and cross-site requests", async t => {
  const env = await setup(t);
  const query = () => assert.fail("Shopify should not be contacted");
  const redeem = { action: "redeem", invite };
  for (const patch of [
    { PRIVATE_CHECKOUT_ENABLED: "false" }, { CF_PAGES_BRANCH: "preview" },
    { SHOPIFY_PURCHASING_ENABLED: "true" }, { PRIVATE_CHECKOUT_EXPIRES_AT: String(now) },
    { PRIVATE_CHECKOUT_EXPIRES_AT: String(now + 86401) },
    { SHOPIFY_STORE_DOMAIN: "wrong.myshopify.com" },
  ]) assert.equal((await privateCheckout(request(redeem), { ...env, ...patch }, { now, query })).status, 404);
  assert.equal((await privateCheckout(request(redeem, null, origin, "https://preview.example"), env, { now, query })).status, 404);
  for (const req of [request(), request({ action: "checkout" }), request(redeem, null, "https://other.example"),
    request({ ...redeem, invite: "b".repeat(64) }), request({ ...redeem, quantity: 2 })]) {
    assert.equal((await privateCheckout(req, env, { now, query })).status, 403);
  }
});

test("one redemption and one CAD checkout handoff under concurrent requests", async t => {
  const env = await setup(t);
  let creates = 0;
  const query = (_config, _request, operation, variables) => {
    if (operation.includes("PrivateCheckoutCandidate")) return { node: { ...candidate, price } };
    assert.deepEqual(variables, { input: { buyerIdentity: { countryCode: "CA" }, lines: [{ merchandiseId: variant, quantity: 1 }] } });
    creates++;
    return { cartCreate: { cart, userErrors: [], warnings: [] } };
  };
  const call = (req, when = now, cfg = env) => privateCheckout(req, cfg, { now: when, query });
  const verify = await call(request({ action: "verify", invite }));
  assert.deepEqual(await verify.json(), { status: "available", priceCents: 5500 });
  assert.equal(verify.headers.has("Set-Cookie"), false);
  assert.equal((await call(request({ action: "verify", invite: "b".repeat(64) }))).status, 403);
  const redeem = () => call(request({ action: "redeem", invite }));
  const states = await Promise.all([redeem(), redeem()]);
  assert.deepEqual(states.map(r=>r.status).sort(), [200,403]);
  const header = states.find(r=>r.ok).headers.get("Set-Cookie");
  assert.match(header, /^__Host-pr-private-checkout=[0-9a-f]{64}; Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=900$/);
  const cookie = header.split(";")[0];
  assert.equal((await call(request(null,cookie), now + 900)).status,403);
  assert.equal((await call(request(null,cookie), now, {...env, PRIVATE_CHECKOUT_ENABLED:"false"})).status,404);
  assert.deepEqual(await (await call(request(null,cookie))).json(),{status:"available",priceCents:5500});
  assert.equal((await call(request({action:"checkout",quantity:2},cookie))).status,403);
  const finish = () => call(request({action:"checkout"},cookie));
  const results = await Promise.all([finish(),finish()]);
  assert.deepEqual(results.map(r=>r.status).sort(), [200,403]);
  assert.deepEqual(await results.find(r=>r.ok).json(),{checkoutUrl});
  assert.equal(creates,1);
});

test("wrong Shopify quantity, currency, price, variant or checkout host cannot yield a link", async t => {
  for (const patch of [
    { totalQuantity: 2 }, { checkoutUrl: "https://elsewhere.example/checkout" },
    { cost: { subtotalAmount: { amount: "55.00", currencyCode: "USD" } } },
    { cost: { subtotalAmount: { amount: "53.99", currencyCode: "CAD" } } },
    { lines: { ...cart.lines, nodes: [{ quantity:1, merchandise:{ ...candidate, sku:"wrong" } }] } },
  ]) {
    const env = await setup(t);
    const redeem = await privateCheckout(request({action:"redeem",invite}),env,{now});
    const cookie = redeem.headers.get("Set-Cookie").split(";")[0];
    const query = () => ({ cartCreate: { cart:{...cart,...patch},userErrors:[],warnings:[] } });
    const r = await privateCheckout(request({action:"checkout"},cookie),env,{now,query});
    assert.equal(r.ok,false);
    assert.equal((await r.json()).checkoutUrl,undefined);
  }
});
