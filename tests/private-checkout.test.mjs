import assert from "node:assert/strict";
import { test } from "node:test";
import { onRequestGet, onRequestPost } from "../functions/api/private-checkout.js";

test("retired private checkout returns Gone even with old credentials and cannot create a cart", async t => {
  const fetch = t.mock.method(globalThis, "fetch", () => assert.fail("Shopify must not be called"));
  for (const [handler, method] of [[onRequestGet, "GET"], [onRequestPost, "POST"]]) {
    const response = await handler({
      request: new Request("https://shoppocketretro.com/api/private-checkout", { method }),
      env: { PRIVATE_CHECKOUT_ENABLED: "true", SHOPIFY_PURCHASING_ENABLED: "false" },
    });
    assert.equal(response.status, 410);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.equal((await response.json()).checkoutUrl, undefined);
  }
  assert.equal(fetch.mock.callCount(), 0);
});
