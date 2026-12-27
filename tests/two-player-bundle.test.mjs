import assert from "node:assert/strict";
import { test } from "node:test";
import { renderGamingBundles } from "../public/bundle-collection.js";
import { editions } from "../public/catalogue.js";
import { twoPlayerCard, twoPlayerPrice } from "../public/shopify-stage/two-player-bundle.js";
import { onRequestPost } from "../functions/api/cart.js";

const variantId = n => "gid://shopify/ProductVariant/" + n;
const cad = amount => ({ amount, currencyCode: "CAD" });
const node = (n, title, availableForSale = true) => ({ id: variantId(n), title, availableForSale, price: cad("84.99"),
  selectedOptions: [{ name: "Colour", value: title }], product: { title: "R36S Original" } });
const variants = [node(1, "Vanta Black"), node(2, "Frost White"), node(3, "Rose Pink", false)];
const env = {
  SHOPIFY_STORE_DOMAIN: "shop.myshopify.com", SHOPIFY_STOREFRONT_PRIVATE_TOKEN: "fixture-only",
  SHOPIFY_PRODUCT_IDS: JSON.stringify({ dual: "gid://shopify/Product/3" }),
  SHOPIFY_STOREFRONT_ENABLED: "true", SHOPIFY_CART_ENABLED: "true",
};

async function add(t, body, sold = () => true) {
  const sent = [];
  t.mock.method(globalThis, "fetch", async (_, options) => {
    const { query, variables } = JSON.parse(options.body);
    if (query.includes("PocketRetroCatalogue"))
      return Response.json({ data: { nodes: [{ id: "gid://shopify/Product/3", variants: { nodes: variants } }] } });
    sent.push(variables.input.lines);
    const nodes = variables.input.lines.map((line, i) => ({
      id: "gid://shopify/CartLine/" + i, quantity: sold(line.merchandiseId) ? line.quantity : 0,
      cost: { totalAmount: cad("70.00") }, merchandise: variants.find(item => item.id === line.merchandiseId),
      discountAllocations: [{ title: "2-Player Bundle", discountedAmount: cad("5.00") }, { discountedAmount: cad("1.00") }],
    }));
    return Response.json({ data: { cartCreate: { userErrors: [], warnings: [], cart: { id: "gid://shopify/Cart/a", totalQuantity: 2,
      discountCodes: [], cost: { subtotalAmount: cad("140.00"), totalAmount: cad("140.00") },
      lines: { pageInfo: { hasNextPage: false }, nodes } } } } });
  });
  const origin = "https://pocket-retro.test";
  const response = await onRequestPost({ env, request: new Request(origin + "/api/cart", { method: "POST",
    headers: { origin, "content-type": "application/json" }, body: JSON.stringify({ action: "add", ...body }) }) });
  return { status: response.status, data: await response.json(), sent };
}

test("the bundle is $149.99 for two consoles and always ships free", () => {
  const { bundle, separate } = twoPlayerPrice(...Array(2).fill({ price_cents: editions.dual.price }));
  assert.deepEqual([bundle, separate], [14999, 16998]);
  assert.match(twoPlayerCard(), /Free Shipping to Canada/);
});

test("the live bundle section offers every colour to both players", () => {
  const html = renderGamingBundles(twoPlayerCard());
  assert.equal(html.match(/<option /g).length, editions.dual.colours.length * 2);
  assert.ok(html.indexOf('data-bundle="two-player"') < html.indexOf('data-bundle="kit"'));
  assert.doesNotMatch(renderGamingBundles(), /two-player/);
});

test("both consoles are added in one request and automatic savings are named", async t => {
  const { status, data, sent } = await add(t, { variantId: variantId(1), pairId: variantId(2) });
  assert.equal(status, 200);
  assert.equal(data.notice, undefined);
  assert.deepEqual(sent, [[{ merchandiseId: variantId(1), quantity: 1 }, { merchandiseId: variantId(2), quantity: 1 }]]);
  assert.deepEqual(data.cart.lines[0].savings, [{ title: "2-Player Bundle", amount: 500 }]);
});

test("two of the same colour become one line of two", async t => {
  const { sent } = await add(t, { variantId: variantId(1), pairId: variantId(1) });
  assert.deepEqual(sent, [[{ merchandiseId: variantId(1), quantity: 2 }]]);
});

test("a sold out or invalid second console adds nothing", async t => {
  for (const [pairId, expected] of [[variantId(3), 409], [variantId(99), 409], ["x", 400], [null, 400]]) {
    const { status, sent } = await add(t, { variantId: variantId(1), pairId });
    assert.equal(status, expected, pairId);
    assert.equal(sent.length, 0);
    t.mock.restoreAll();
  }
});

test("the shopper is told when a console sells out as the bundle is added", async t => {
  const { data } = await add(t, { variantId: variantId(1), pairId: variantId(2) }, id => id !== variantId(2));
  assert.match(data.notice, /bundle is incomplete/);
});

test("the saving is shown as a sticker that follows the bundle price", () => {
  assert.match(twoPlayerCard(), /<span class="pr-save-sticker">Save <b data-two-saving><\/b><\/span>/);
});
