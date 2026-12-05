import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { activeLedger, cadCents, financeApi, financialReport, taxReport } from "../src/finance.js";

const migration = readFileSync(new URL("../migrations/0001_financial_ledger.sql", import.meta.url), "utf8");

function setup() {
  const sql = new DatabaseSync(":memory:");
  sql.exec(migration);
  const db = {
    prepare(query) {
      const statement = sql.prepare(query);
      function bound(args) {
        return {
          run: async () => ({ meta: { changes: statement.run(...args).changes } }),
          all: async () => ({ results: statement.all(...args) })
        };
      }
      return { ...bound([]), bind: (...args) => bound(args) };
    }
  };
  const url = "https://analytics.example/api/ledger";
  function send(payload, path = "", origin = "https://analytics.example") {
    const req = new Request(url + path, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    return financeApi(req, db, "owner@example.test", "/api/ledger" + path);
  }
  return { sql, db, send, url };
}

const sale = {
  kind: "sale", day: "2024-01-10", channel: "ebay", reference: "Order-123",
  amount: "30.50", tax: "1.19", directCosts: "2.75",
  items: [{ sku: "sku-a", quantity: 2, amount: "30.50" }]
};

test("integer cents, multi-line balancing and same-origin JSON", async () => {
  const { send } = setup();
  assert.equal(cadCents("10.01"), 1001);
  assert.throws(() => cadCents("0.001"));
  assert.equal((await send(sale, "", "https://elsewhere.example")).status, 403);
  assert.equal((await send({ ...sale, amount: "30.51" })).status, 400);
  assert.equal((await send({ ...sale, day: "2024-02-30" })).status, 400);
  assert.equal((await send(sale)).status, 201);
});

test("deduplication, append-only audit and configurable record corrections", async () => {
  const { sql, db, send, url } = setup();
  const outcomes = await Promise.all([send(sale), send({ ...sale, reference: "order-123" })]);
  assert.deepEqual(outcomes.map(r => r.status).sort(), [201, 409]);
  assert.throws(() => sql.exec("UPDATE ledger SET cents=0"), /append-only/);
  assert.throws(() => sql.exec("DELETE FROM ledger"), /append-only/);
  assert.equal((await send({ id: 1, reason: "Duplicate marketplace import" }, "/reverse")).status, 201);
  assert.equal((await send({ id: 1, reason: "Repeated reversal" }, "/reverse")).status, 409);
  assert.equal((await send(sale)).status, 409);
  const cost = { kind: "cost", day: "2024-01-01", sku: "sku-a", amount: "10" };
  assert.equal((await send(cost)).status, 201);
  assert.equal((await send({ id: 3, reason: "Correct unit cost" }, "/reverse")).status, 201);
  assert.equal((await send({ ...cost, amount: "11" })).status, 201);
  const rows = await activeLedger(db, "2024-01-01", "2024-02-01");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].cents, 1100);
  const audit = await financeApi(new Request(url), db, "owner@example.test", "/api/ledger");
  assert.equal((await audit.json()).rows.length, 5);
  assert.equal(sql.prepare("SELECT actor FROM ledger WHERE id=1").get().actor,"owner@example.test");
});

test("profit uses the effective unit cost, tracks expenses and withholds incomplete results", async () => {
  const { db, send } = setup();
  await send({ kind: "cost", sku: "sku-a", day: "2024-01-01", amount: "8" });
  await send({ kind: "cost", sku: "sku-a", day: "2024-02-01", amount: "10" });
  await send(sale);
  await send({ kind:"expense", day:"2024-01-15", amount:"1", reference:"Receipt-1", category:"Software" });
  const rows = await activeLedger(db,"2024-01-01","2024-01-31");
  const dates = ["2024-01-01","2024-01-31"];
  const shopify = [{ day:"2024-01-15", sku:"SKU-A", name:"Console", quantity:1, cents:1500 }];
  const result = financialReport(rows,shopify,...dates);
  assert.equal(result.revenue,4550);
  assert.equal(result.cogs,2400);
  assert.equal(result.grossProfit,2150);
  assert.equal(result.margin,2150/4550);
  assert.equal(result.recordedProfit,1775);
  assert.equal(result.products[0].units,3);
  assert.equal(financialReport(rows,null,...dates).revenue,null);
  assert.equal(financialReport(rows,[{ ...shopify[0], sku:"UNKNOWN" }],...dates).grossProfit,null);
});

test("GST/HST separates calendar-quarter and four-quarter coverage at the strict threshold", () => {
  const snapshot = (scope, day, cents) => ({ kind:"tax",scope,day,cents });
  const rows = [
    snapshot("2024-01-01","2024-03-31",750000),
    snapshot("2024-04-01","2024-06-30",750000),
    snapshot("2024-07-01","2024-09-30",750000),
    snapshot("2024-10-01","2024-12-31",750000),
    snapshot("2025-01-01","2025-01-02",750000)
  ];
  const today = "2025-01-02";
  assert.equal(taxReport(rows,today).priorFour,3000000);
  assert.equal(taxReport(rows,today).status,"Within threshold in recorded periods");
  assert.equal(taxReport(rows.slice(1),today).status,"Coverage incomplete");
  assert.equal(taxReport([...rows.slice(0,-1),snapshot("2025-01-01",today,750001)],today).status,"Threshold exceeded in recorded data");
  assert.equal(taxReport([snapshot("2025-01-01",today,3000001)],today).status,"Threshold exceeded in recorded data");
});
