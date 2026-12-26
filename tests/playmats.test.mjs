import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { designs, designImage, edges, priceText, pricing, requestMessage } from "../public/playmat-studio/catalogue.js";

const root = new URL("../public/", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8");
const page = read("playmats.html");

test("every playmat design and local page asset exists", () => {
  assert.equal(new Set(designs.map(d => d.id)).size, designs.length);
  for (const { id } of designs) for (const small of [false, true]) {
    assert.ok(existsSync(new URL(designImage(id, small).slice(1), root)), id);
  }
  for (const [, path] of page.matchAll(/(?:src|href)="\/((?:playmat-studio|images|icons)\/[^"?]+)/g)) {
    assert.ok(existsSync(new URL(path, root)), path);
  }
});

test("playmats are reachable from the store and sitemap", () => {
  assert.match(read("storefront-navigation.js"), /\['\/playmats', 'Playmats'\]/);
  assert.match(read("sitemap.xml"), /shoppocketretro\.com\/playmats</);
});

test("the page states delivery, sleeve and final-sale terms", () => {
  assert.match(page, /5 to 7 business days/);
  assert.match(page, /its own sleeve/);
  assert.match(page, /final sale/);
  assert.match(page, /14-day console guarantee doesn’t cover playmats/);
});

test("each currency has a fixed positive price for every edge", () => {
  assert.deepEqual(Object.keys(pricing), ["CAD", "USD"]);
  for (const prices of Object.values(pricing)) for (const edge of Object.keys(edges)) assert.ok(prices[edge] > 0);
  assert.equal(priceText("regular", "CAD"), `$${pricing.CAD.regular} CAD`);
  assert.equal(priceText("stitched", "USD", 3), `$${pricing.USD.stitched * 3} USD`);
  assert.match(page, new RegExp(`id="price">\\$${pricing.CAD.regular} CAD<`));
});

test("size is stated and requests record currency and destination", () => {
  assert.match(page, /24 × 14 in \(610 × 356 mm\), 2 to 3 mm thick/);
  const message = requestMessage({ design: "Loon Lake", edge: "regular", zones: false, quantity: 2, currency: "USD", country: "United States", postal: "" });
  assert.match(message, new RegExp(`Price shown: \\$${pricing.USD.regular * 2} USD`));
  assert.match(message, /Ship to: United States$/m);
});

test("the longest request fits the contact endpoint limit", () => {
  const message = requestMessage({ design: `Your image (${"n".repeat(255)})`, custom: false, edge: "stitched", zones: true,
    quantity: 500, currency: "USD", country: "c".repeat(60), postal: "p".repeat(12), link: "l".repeat(400), notes: "x".repeat(1800) });
  assert.ok(message.length <= 3000);
  assert.match(message, /Edge: Stitched edge\nCard zones: Yes\nQuantity: 500\n/);
});
