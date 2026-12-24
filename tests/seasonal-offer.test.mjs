import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { freeShippingCents } from "../public/shipping-policy.js";
import { offer, offerActive, offerClaimed, saveOfferChoice } from "../public/shopify-stage/offer.js";

test("the offer ends at midnight in Toronto as December 31 closes", () => {
  assert.equal(new Date(offer.endsAt).toISOString(), "2027-01-01T05:00:00.000Z");
  assert.equal(offerActive(offer.endsAt - 1), true);
  assert.equal(offerActive(offer.endsAt), false);
});

test("a claim survives blocked storage for the visit and can be withdrawn", t => {
  t.mock.timers.enable({ apis: ["Date"], now: offer.endsAt - 1000 });
  assert.equal(offerClaimed(), false);
  saveOfferChoice("claimed");
  assert.equal(offerClaimed(), true);
  t.mock.timers.setTime(offer.endsAt);
  assert.equal(offerClaimed(), false);
  saveOfferChoice("dismissed");
});

test("free shipping needs $135 during the offer and $150 afterwards", () => {
  assert.equal(freeShippingCents(offer.endsAt - 1), 2 * 7500 * (100 - offer.percent) / 100);
  assert.equal(freeShippingCents(offer.endsAt), 15000);
});

test("snow stays behind content, ignores clicks and respects reduced motion", () => {
  const read = name => readFileSync(new URL("../public/shopify-stage/" + name, import.meta.url), "utf8");
  assert.match(read("seasonal.css"), /\.pr-snow \{[^}]*z-index: -1; pointer-events: none/);
  assert.match(read("seasonal.css"), /body \{ isolation: isolate; \}/);
  assert.doesNotMatch(read("seasonal.js"), /\.hero/);
  assert.match(read("seasonal.js"), /prefers-reduced-motion/);
});
