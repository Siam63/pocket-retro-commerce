import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import vm from "node:vm";
import { onRequestPost } from "../functions/api/checkout-estimate.js";

const validCode = "PR5-ABCDEFGHIJKL";
const items = [{ id: "blue", qty: 1 }, { id: "green", qty: 1 }];

async function estimate({ country = "CA", voucherCode = "", prices = [5500, 5500],
  noBox = true, available = true, bundle = false, bundlePrice = 1499 } = {}) {
  const products = new Map([
    ["blue", { id: "blue", price_cents: prices[0], stock: 1, no_box: Number(noBox) }],
    ["green", { id: "green", price_cents: prices[1], stock: 1, no_box: 0 }],
    ["bundle", { id: "bundle", price_cents: bundlePrice, stock: 1 }],
  ]);
  const reads = [];
  const DB = {
    prepare(sql) {
      assert.match(sql, /^SELECT /);
      return {
        bind(value) {
          reads.push(value);
          return {
            first: async () => sql.includes("referral_vouchers")
              ? (available && value === validCode ? { code: value } : null)
              : products.get(value),
          };
        },
      };
    },
  };
  const request = new Request("https://example.test/api/checkout-estimate", {
    method: "POST",
    body: JSON.stringify({
      country, voucher_code: voucherCode,
      items: bundle ? [...items, { id: "bundle", qty: 1 }] : items,
    }),
  });
  const response = await onRequestPost({ request, env: { DB } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  return { quote: await response.json(), reads };
}

test("No Box and a verified voucher adjust the subtotal without changing paid Canadian standard shipping", async () => {
  assert.deepEqual((await estimate()).quote, {
    subtotal_cents: 10450, shipping_cents: 1200, voucher_cents: 0,
  });
  for (const [country, tier] of [["CA", 1200], ["US", 1500], ["JP", 2200]]) {
    const { quote, reads } = await estimate({ country, voucherCode: " " + validCode.toLowerCase() + " " });
    assert.deepEqual(quote, { subtotal_cents: 9950, shipping_cents: tier, voucher_cents: 500 });
    assert.deepEqual(reads, ["blue", "green", validCode]);
  }
});

test("free tracked shipping starts at exactly $150 after the voucher", async () => {
  for (const [beforeVoucher, shipping] of [[15499, 1200], [15500, 0], [15501, 0]]) {
    const { quote } = await estimate({ noBox: false, prices: [5000, beforeVoucher - 5000], voucherCode: validCode });
    assert.equal(quote.subtotal_cents, beforeVoucher - 500);
    assert.equal(quote.shipping_cents, shipping);
  }
});

test("the $14.99 standalone bundle does not trigger the $15.00 bundle discount", async () => {
  const { quote } = await estimate({ bundle: true, bundlePrice: 1499, voucherCode: validCode });
  assert.deepEqual(quote, { subtotal_cents: 11449, shipping_cents: 1200, voucher_cents: 500 });
});

test("the $15.00 bundle price qualifies for $5 savings alongside No Box and voucher", async () => {
  const { quote } = await estimate({ bundle: true, bundlePrice: 1500, voucherCode: validCode });
  assert.deepEqual(quote, { subtotal_cents: 10950, shipping_cents: 1200, voucher_cents: 500 });
});

test("malformed or unavailable vouchers are flagged and excluded from the estimate", async () => {
  for (const [voucherCode, message, reads] of [
    ["PR5-BAD", /invalid/i, ["blue", "green"]],
    [validCode, /unavailable or already redeemed/i, ["blue", "green", validCode]],
  ]) {
    const result = await estimate({ voucherCode, available: false });
    assert.match(result.quote.voucher_error, message);
    assert.equal(result.quote.voucher_cents, 0);
    assert.equal(result.quote.subtotal_cents, 10450);
    assert.deepEqual(result.reads, reads);
  }
});

test("the storefront waits for verification and ignores stale responses", async () => {
  const source = await readFile(new URL("../public/store-enhancements.js", import.meta.url), "utf8");
  const preview = {};
  const voucher = { value: "" };
  const form = { elements: { country: { value: "CA" } } };
  const selectors = { "#pr-shipping-preview": preview, "#pr-voucher-code": voucher, "#orderForm": form };
  const timers = new Map();
  let timerId = 0;
  const pending = [];
  const context = vm.createContext({
    document: {
      readyState: "loading",
      addEventListener() {},
      querySelector: selector => selectors[selector],
    },
    cart: { blue: 1, green: 1 },
    setTimeout(callback) {
      timers.set(++timerId, callback);
      return timerId;
    },
    clearTimeout: id => timers.delete(id),
    fetch: () => new Promise(resolve => pending.push(
      quote => resolve({ ok: true, json: async () => quote }),
    )),
  });
  vm.runInContext(source.replace(" function init(){", " globalThis.updateEstimate=updateEstimate;\n function init(){"), context);
  const runTimer = () => {
    const [id, run] = timers.entries().next().value;
    timers.delete(id);
    return run();
  };

  context.updateEstimate();
  const beforeVoucher = runTimer();
  voucher.value = validCode;
  context.updateEstimate();
  assert.match(preview.textContent, /Checking referral voucher/);
  const afterVoucher = runTimer();
  pending[1]({ subtotal_cents: 9950, shipping_cents: 1000, voucher_cents: 500 });
  await afterVoucher;
  assert.match(preview.textContent, /Voucher discount: \$5\.00 CAD.*Estimated subtotal: \$99\.50 CAD.*Estimated shipping: \$10\.00 CAD/);
  pending[0]({ subtotal_cents: 10450, shipping_cents: 1200, voucher_cents: 0 });
  await beforeVoucher;
  assert.match(preview.textContent, /Estimated shipping: \$10\.00 CAD/);
});

test('RETRO5 retains the Canadian qualifying subtotal and leaves other rates separate', async()=>{
 for(const [country,shipping_cents] of [['CA',0],['US',1500],['JP',0]]){
 const {quote,reads}=await estimate({country,voucherCode:' retro5 ',noBox:false,prices:[7500,7500]});
 assert.deepEqual(quote,{subtotal_cents:14500,shipping_cents,voucher_cents:500});
 assert.deepEqual(reads,['blue','green']);
 }
});
