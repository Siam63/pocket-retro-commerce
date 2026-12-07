import assert from "node:assert/strict";
import test from "node:test";
import { restockDemand } from "../src/restock.js";
import worker from "../src/worker.js";

const RESTOCK_AGGREGATE_KEY = "fixture-aggregate-key-for-local-testing-only";
const row = { sku:"PR-R36S-LITE-PURPLE", subscriptions:2, units:3, potentialCents:13497 };

test("restock demand uses the scoped credential and drops private upstream fields", async () => {
  const data=await restockDemand({RESTOCK_AGGREGATE_KEY}, async(url,{headers,redirect})=>{
    assert.equal(url,"https://shoppocketretro.com/api/restock/aggregate");
    assert.equal(headers.Authorization,"Bearer "+RESTOCK_AGGREGATE_KEY);
    assert.equal(redirect,"manual");
    return Response.json({ customers:2, subscriptions:2, units:3, potentialCents:13497, queued:1, sent:0, failed:0,
      currency:"CAD", conversions:99, email:"should-not-leak@example.test", byVariant:[{ ...row, email:"redacted" }] });
  });
  assert.deepEqual(data.byVariant,[row]);
  assert.equal(data.potentialCents,13497);
  assert.equal(data.conversions,null);
  assert(!JSON.stringify(data).includes("email"));
});

test("unconfigured or invalid aggregate data is unavailable and BI API still requires Access", async () => {
  assert.equal(await restockDemand({},()=>assert.fail()),null);
  assert.equal(await restockDemand({RESTOCK_AGGREGATE_KEY},()=>Response.json({currency:"USD"})),null);
  const response=await worker.fetch(new Request("https://fixture.example/api/restock-demand"),{});
  assert.equal(response.status,403);
});
