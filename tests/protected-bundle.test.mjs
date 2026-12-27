import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync } from "node:fs";
import { gamingBundles, protectedConsolePhoto, renderGamingBundles } from "../public/bundle-collection.js";
import { colours, editions } from "../public/catalogue.js";
import { protectedBundleActions } from "../public/shopify-stage/protected-bundle.js";
import { onRequestGet as getProducts } from "../functions/api/products.js";
import { onRequestPost as postCart } from "../functions/api/cart.js";

const origin = "https://shoppocketretro.com";
const dual = "gid://shopify/Product/16001732673781";
const kitId = gamingBundles.kit.productId;
const env = {
  SHOPIFY_STORE_DOMAIN: "3hny9f-0h.myshopify.com", SHOPIFY_STOREFRONT_PRIVATE_TOKEN: "fixture-only",
  SHOPIFY_PRODUCT_IDS: JSON.stringify({ dual }), SHOPIFY_STOREFRONT_ENABLED: "true",
  SHOPIFY_CART_ENABLED: "true", SHOPIFY_PURCHASING_ENABLED: "true", CF_PAGES_BRANCH: "main",
};
const cad = { amount: "109.99", currencyCode: "CAD" };
const variants = editions.dual.colours.map((key, i) => ({
  id: "gid://shopify/ProductVariant/" + (i + 1), title: colours[key][0], availableForSale: key !== "pink", price: cad,
  selectedOptions: [{ name: "Colour", value: colours[key][0] }], product: { id: kitId, title: "Protected Bundle" },
}));

function mock(t) {
  t.mock.method(globalThis, "fetch", async (_, options) => {
    const { query, variables } = JSON.parse(options.body);
    if (query.includes("PocketRetroCatalogue"))
      return Response.json({ data: { nodes: variables.ids.map(id => id === kitId ? { id, variants: { nodes: variants } } : null) } });
    const line = variables.input.lines[0];
    return Response.json({ data: { cartCreate: { userErrors: [], warnings: [], cart: { id: "gid://shopify/Cart/a", totalQuantity: 1,
      discountCodes: [], cost: { subtotalAmount: cad, totalAmount: cad }, lines: { pageInfo: { hasNextPage: false }, nodes: [{
        id: "gid://shopify/CartLine/1", quantity: 1, cost: { totalAmount: cad }, discountAllocations: [],
        merchandise: variants.find(item => item.id === line.merchandiseId) }] } } } } });
  });
}

test("the live card can be bought and carries the blurb", () => {
  const html = renderGamingBundles("", protectedBundleActions());
  assert.match(html, /Protected Bundle/);
  assert.match(html, /\$109\.99 CAD<\/strong><\/div>\s*<p class="pr-collection-blurb">Essential protection bundle for your R36S device\.<\/p>/);
  assert.doesNotMatch(html, /Coming Soon|Complete Kit/);
  assert.equal(html.match(/<option /g).length, 12);
});

test("the live store sells the bundle in all 12 colours without mixing it into the consoles", async t => {
  mock(t);
  const { products } = await (await getProducts({ request: new Request(origin + "/api/products"), env })).json();
  assert.equal(products.length, 12);
  assert.ok(products.every(item => item.kit === "protected" && !item.edition && item.price_cents === 10999 && item.image));
  assert.deepEqual(products.filter(item => !item.available).map(item => item.colour), ["pink"]);
});

test("the bundle goes into the cart under its own name with its colour photo", async t => {
  mock(t);
  const add = variantId => postCart({ env, request: new Request(origin + "/api/cart", { method: "POST",
    headers: { origin, "content-type": "application/json" }, body: JSON.stringify({ action: "add", variantId }) }) });
  const { cart } = await (await add(variants[0].id)).json();
  assert.deepEqual([cart.lines[0].name, cart.lines[0].available, cart.lines[0].kit, cart.lines[0].image],
    ["Protected Bundle · Vanta Black", true, true, "/images/r36s-transparent-black.png"]);
  assert.equal((await add(variants[editions.dual.colours.indexOf("pink")].id)).status, 409);
});

test("every console colour has a photo with the glass protector", () => {
  for (const colour of editions.dual.colours) {
    const { src, srcset, alt } = protectedConsolePhoto(colour);
    for (const file of [src, ...srcset.split(", ").map(item => item.split(" ")[0])]) assert.ok(existsSync("public" + file), file);
    assert.ok(alt.startsWith(colours[colour][0]));
  }
});
