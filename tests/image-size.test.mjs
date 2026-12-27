import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { shopifyImageSources } from "../public/product-photo.js";

const read = name => readFileSync(new URL("../public/" + name, import.meta.url), "utf8");

test("Shopify photos are requested at 480 and 960 pixels and keep their version", () => {
  const url = "https://cdn.shopify.com/s/files/1/console.png?v=7";
  assert.equal(shopifyImageSources(url), url + "&width=480 480w, " + url + "&width=960 960w");
  assert.equal(shopifyImageSources("/images/console.png"), "");
  assert.equal(shopifyImageSources(undefined), "");
});

test("full-size PNG photos always come with smaller sources", () => {
  const card = read("catalogue-filter.js");
  assert(card.indexOf("image.srcset = localConsoleSources(source)") < card.indexOf("image.src = source"));
  for (const page of ["pages.js", "index.html"]) {
    for (const [tag] of read("shopify-stage/" + page).matchAll(/<img\s[^>]*\.png"[^>]*>/g)) assert.match(tag, /srcset=/, page);
  }
  assert.match(read("shopify-stage/pages.js"), /r36s-transparent-purple\.png"[^>]*loading="lazy"/);
});
