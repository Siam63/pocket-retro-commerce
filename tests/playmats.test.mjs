import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { layouts, MAT } from "../public/playmat-studio/layouts.js";
import { isPlaymatRequest, playmatInbox, sendPlaymatAlert } from "../functions/_playmat-alert.js";
import { designs, designImage, edges, filterDesigns, priceRanges, priceText, pricing, requestMessage, imageOf, listTags, mergeDesigns } from "../public/playmat-studio/catalogue.js";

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
  const store = read("shopify-stage/index.html");
  assert.match(store, /<section id="pr-playmats"/);
  assert.match(store, new RegExp(`From \\$${pricing.CAD.regular} CAD`));
});

test("the page states delivery, sleeve and final-sale terms", () => {
  assert.match(page, /5 to 7 business days/);
  assert.match(page, /its own sleeve/);
  assert.match(page, /final sale/);
  assert.match(page, /14-day console guarantee doesn’t cover playmats/);
});

test("each currency has a fixed price or an email quote for every edge", () => {
  assert.deepEqual(Object.keys(pricing), ["CAD", "USD"]);
  for (const prices of Object.values(pricing)) for (const edge of Object.keys(edges)) assert.ok(prices[edge] === null || prices[edge] > 0, edge);
  assert.equal(priceText("regular", "CAD"), `$${pricing.CAD.regular} CAD`);
  assert.equal(priceText("stitched", "USD", 3), `$${pricing.USD.stitched * 3} USD`);
  assert.match(page, new RegExp(`id="price">\\$${pricing.CAD.regular} CAD<`));
});

test("filters combine type, price and tag, and respect per-design prices", () => {
  const list = [
    { id: "a", tags: ["Space"] },
    { id: "b", tags: ["Gaming", "New"], pricing: { CAD: { regular: 30, stitched: 70, double: 80 } } },
  ];
  const ids = f => filterDesigns(f, "CAD", list).map(m => [m.design.id, m.options]);
  assert.deepEqual(ids({}), [["a", ["regular", "stitched", "double"]], ["b", ["regular", "stitched", "double"]]]);
  assert.deepEqual(ids({ price: "low" }), [["b", ["regular"]]]);
  assert.deepEqual(ids({ price: "high", type: "double" }), [["b", ["double"]]]);
  assert.deepEqual(ids({ price: "mid", type: "double" }), []);
  assert.deepEqual(ids({ tag: "space", price: "mid" }), [["a", ["regular", "stitched"]]]);
  for (const d of designs) assert.ok(d.tags.length, d.id);
  for (let i = 1; i < priceRanges.length; i++) assert.equal(priceRanges[i].min, priceRanges[i - 1].max);
});

test("size is stated and requests record currency and destination", () => {
  assert.match(page, /24 × 14 in \(610 × 356 mm\), 2 to 3 mm thick/);
  const message = requestMessage({ design: "Loon Lake", edge: "regular", zones: "", quantity: 2, currency: "USD", country: "United States", postal: "" });
  assert.match(message, new RegExp(`Price shown: \\$${pricing.USD.regular * 2} USD`));
  assert.match(message, /Ship to: United States$/m);
});

test("the longest request fits the contact endpoint limit", () => {
  const message = requestMessage({ design: `Your image (${"n".repeat(255)})`, custom: false, edge: "stitched", zones: "pokemon",
    quantity: 500, currency: "USD", country: "c".repeat(60), postal: "p".repeat(12), link: "l".repeat(400), notes: "x".repeat(1800) });
  assert.ok(message.length <= 3000);
  assert.match(message, /Edge: Stitched edge\nCard zones: Pokémon\nQuantity: 500\n/);
});

test("US shipping is marked Coming Soon and cannot be chosen", () => {
  assert.match(page, /<option disabled>United States \(Coming Soon!\)<\/option>/);
  assert.match(page, /US shipping is Coming Soon!/);
});

const alertEnv = { RESTOCK_EMAIL_SEND_KEY: "fixture", RESTOCK_EMAIL_FROM: "shop@example.test" };
const request = { first_name: "Test", last_name: "Buyer\nBcc: x", email: "buyer@example.test", subject: "Playmat request: 1 x Regular edge", description: "Design: Loon Lake" };

test("playmat alerts go to the store inbox with the customer as reply-to", async () => {
  const calls = [];
  assert.equal(await sendPlaymatAlert(alertEnv, "id-1", request, async (...args) => { calls.push(args); return { id: "sent" }; }), true);
  const [, recipient, email, key] = calls[0];
  assert.equal(recipient, playmatInbox);
  assert.equal(email.reply_to, "buyer@example.test");
  assert.doesNotMatch(email.subject, /\n/);
  assert.match(email.text, /Design: Loon Lake/);
  assert.equal(key, "pocket-retro-playmat/id-1");
  assert.equal(isPlaymatRequest({ subject: "General question" }), false);
});

test("playmat alerts retry once on a temporary failure and never throw when unconfigured", async () => {
  let calls = 0;
  assert.equal(await sendPlaymatAlert(alertEnv, "id-2", request, async () => { calls++; return { code: "provider_500", retry: true }; }), false);
  assert.equal(calls, 2);
  assert.equal(await sendPlaymatAlert({}, "id-3", request, async () => { throw Error("must not send"); }), false);
});

test("published designs join the built-in ones, and hidden built-ins drop out", () => {
  const list = mergeDesigns({
    designs: [{ id: "new-mat", name: "New", line: "", tags: ["Other TCGs"], image: "/api/playmat-image?id=new-mat&v=1" }, { id: designs[1].id, name: "Renamed", line: "x", tags: ["Zoo"] }],
    hidden: [designs[0].id],
  });
  assert.equal(list[0].id, "new-mat");
  assert.equal(list.length, designs.length);
  assert.ok(!list.some(d => d.id === designs[0].id));
  assert.equal(list.find(d => d.id === designs[1].id).name, "Renamed");
  assert.equal(imageOf(list[0], true), "/api/playmat-image?id=new-mat&v=1&size=small");
  assert.equal(imageOf(designs[0], true), designImage(designs[0].id, true));
  assert.equal(listTags(list)[0], "Other TCGs");
  assert.equal(listTags(list).at(-1), "Zoo");
});

test("every card zone fits on the mat without overlapping, with the right count per game", () => {
  for (const [id, { zones }] of Object.entries(layouts)) {
    for (const z of zones) assert.ok(z.x >= 10 && z.y >= 10 && z.x + z.width <= MAT.width - 10 && z.y + z.height <= MAT.height - 10, `${id} ${z.label}`);
    zones.forEach((a, i) => zones.slice(i + 1).forEach(b => assert.ok(
      a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, `${id}: ${a.label} overlaps ${b.label}`)));
  }
  const count = (id, label) => layouts[id].zones.filter(z => z.label === label).length;
  assert.deepEqual([count("yugioh", "Monster"), count("yugioh", "Spell and trap"), count("yugioh", "Extra monster")], [5, 5, 2]);
  assert.deepEqual([count("pokemon", "Prize"), count("pokemon", "Bench"), count("pokemon", "Active")], [6, 5, 1]);
  assert.deepEqual([count("onepiece", "Character"), count("onepiece", "Leader"), count("onepiece", "Stage")], [5, 1, 1]);
});
