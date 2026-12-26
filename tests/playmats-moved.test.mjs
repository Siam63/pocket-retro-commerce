import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = file => readFileSync(new URL("../public/" + file, import.meta.url), "utf8");

test("old playmat links go to Mat Theory and the store no longer mentions playmats", () => {
  // /playmats is served without Functions (see _routes.json), so the redirect has to live in _redirects.
  assert.match(read("_redirects"), /^\/playmats https:\/\/mattheory\.ca\/ 301$/m);
  for (const file of ["shopify-stage/index.html", "index.html", "storefront-navigation.js", "sitemap.xml", "admin.html"]) assert.doesNotMatch(read(file), /playmat|mat theory/i, file);
});
