import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { onRequest } from "../functions/_middleware.js";

test("old playmat links go to Mat Theory and the store no longer mentions playmats", async () => {
  for (const path of ["/playmats", "/playmats/", "/playmats?tag=Space"]) {
    const response = await onRequest({ env: {}, request: new Request("https://shoppocketretro.com" + path), next: () => assert.fail("should redirect") });
    assert.equal(response.status, 301);
    assert.equal(response.headers.get("Location"), "https://mattheory.ca/");
  }
  for (const file of ["shopify-stage/index.html", "index.html", "storefront-navigation.js", "sitemap.xml", "admin.html"]) {
    assert.doesNotMatch(readFileSync(new URL("../public/" + file, import.meta.url), "utf8"), /playmat|mat theory/i, file);
  }
});
