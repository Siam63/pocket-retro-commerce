import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker from "../src/worker.js";
import { importApi } from "../src/imports.js";
import { inventoryValuation, procurementApi, procurementRows } from "../src/procurement.js";
import { financialReport } from "../src/finance.js";
import { landedCost } from "../public/landed.js";
import { readCsv, writeCsv } from "../public/csv.js";

const reply = (body,status=200) => Response.json(body,{status});
const columns = "day,channel,reference,sku,quantity,amount,tax,directCosts";
const mapping = Object.fromEntries(columns.split(",").map(key => [key,key]));
const csv = columns + "\r\n2024-01-01,ebay,ABC,SKU,2,20.10,0,1.01\r\n";
const vendor = {
  supplier:"Test supplier",reference:"invoice-123",sku:"sku",day:"2024-01-01",expected:"2024-01-07",
  quantity:"2",currency:"USD",exchangeRate:"1.250000",invoice:"10",shipping:"1",duties:"0.50"
};

function fixture(t) {
  const sql = new DatabaseSync(":memory:");
  t.after(() => sql.close());
  const migration = name => readFileSync(new URL("../migrations/" + name + ".sql",import.meta.url),"utf8");
  sql.exec(migration("0001_financial_ledger"));
  sql.exec("INSERT INTO ledger(kind,scope,reference,day,cents,payload,actor) VALUES('expense','operating','old','2024-01-01',1,'{}','test')");
  sql.exec(migration("0002_imports_procurement"));
  const db = {
    beforeBatch:null,
    prepare(query) {
      const statement = sql.prepare(query);
      const bound = args => ({
        all:async () => ({ results:statement.all(...args) }),
        run:async () => ({ meta:statement.run(...args) })
      });
      return { ...bound([]),bind:(...args) => bound(args) };
    },
    async batch(statements) {
      this.beforeBatch?.();
      sql.exec("BEGIN");
      try {
        for (const statement of statements) await statement.run();
        sql.exec("COMMIT");
      } catch (error) {
        sql.exec("ROLLBACK");
        throw error;
      }
    }
  };
  function request(path,body,origin="https://analytics.example") {
    return new Request("https://analytics.example" + path,{
      method:"POST",headers:{ Origin:origin,"Content-Type":"application/json" },body:JSON.stringify(body)
    });
  }
  async function file(action,body={},shopify=new Set(),origin) {
    const path = "/api/imports/" + action;
    return importApi(request(path,{ kind:"sale",mapping,csv,...body },origin),db,"test",path,async () => shopify,reply);
  }
  async function procurement(action,body) {
    const path = "/api/procurement" + action;
    return procurementApi(request(path,body),db,"test",path,reply);
  }
  return { sql,db,file,procurement };
}

test("CSV parses BOM, quoted delimiters and line breaks, rejects malformed widths, and escapes formulas", () => {
  assert.deepEqual(readCsv('\uFEFFname,sku\r\n"a, ""quoted""\nrecord",b\r\n').records,[['a, "quoted"\nrecord','b']]);
  assert.throws(() => readCsv('name,sku\n"a,b'),/Unclosed/);
  assert.throws(() => readCsv("name,sku\na,b,c"),/width/);
  assert.equal(writeCsv([["=1+1",-100]]),'"\'=1+1","-100"\r\n');
});

test("additive migration preserves records and authorized import checks Shopify, validation, and stable references", async t => {
  const { sql,db,file } = fixture(t);
  assert.equal(sql.prepare("SELECT reference FROM ledger").get().reference,"old");
  assert.equal((await file("preview",{},new Set(),"https://elsewhere.example")).status,403);
  const duplicate = await (await file("preview",{},new Set(["ABC"]))).json();
  assert.match(duplicate.issues[0].error,/Shopify/);
  assert.equal((await (await file("preview",{ csv:csv.replace("20.10","20.101") })).json()).issues.length,1);
  const { preview } = await (await file("preview")).json();
  assert.equal((await file("commit",{ preview,csv:csv.replace("20.10","20.11") })).status,400);
  assert.equal((await file("commit",{ preview })).status,201);
  assert.equal((await file("commit",{ preview })).status,409);
  assert.match((await (await file("preview",{ csv:csv.replace("ABC","#abc") })).json()).issues[0].error,/already exists/);
  assert.equal(sql.prepare("SELECT cents FROM ledger WHERE kind='sale'").get().cents,2010);
  assert.equal(sql.prepare("SELECT row_count FROM import_batches").get().row_count,1);
  assert.throws(() => sql.exec("UPDATE import_batches SET row_count=2"),/append-only/);
  const auditUrl = "https://analytics.example/api/imports";
  const audit = await importApi(new Request(auditUrl),db,"test","/api/imports",null,reply);
  const batch = (await audit.json()).rows[0];
  assert.equal(batch.row_count,1);
  const older = await importApi(new Request(auditUrl+"?before="+batch.cursor),db,"test","/api/imports",null,reply);
  assert.deepEqual((await older.json()).rows,[]);
  assert.equal(sql.prepare("PRAGMA integrity_check").get().integrity_check,"ok");
});

test("a reference written after validation rolls back the entire import transaction", async t => {
  const { sql,db,file } = fixture(t);
  const lines = csv + "2024-01-02,ebay,SECOND,SKU,1,10.01,0,0\r\n";
  const { preview } = await (await file("preview",{ csv:lines })).json();
  db.beforeBatch = () => sql.exec(
    "INSERT INTO ledger(kind,scope,reference,day,cents,payload,actor) VALUES('sale','ebay','#second','2024-01-02',1001,'{}','concurrent')"
  );
  assert.equal((await file("commit",{ csv:lines,preview })).status,409);
  assert.equal(sql.prepare("SELECT count(*) AS n FROM import_batches").get().n,0);
  assert.deepEqual(sql.prepare("SELECT reference FROM ledger WHERE kind='sale'").all().map(r=>r.reference),["#second"]);
});

test("purchase records are append-only, receipt confirmation is unique, and valuation excludes DSers", async t => {
  const { sql,db,procurement } = fixture(t);
  assert.equal((await procurement("",vendor)).status,201);
  assert.equal((await procurement("",{ ...vendor,reference:"INVOICE-123" })).status,409);
  const stock = [{ sku:"sku",local:1,supplier:99 },{ sku:"unknown",local:1 }];
  let [local,unknown] = inventoryValuation(await procurementRows(db),stock);
  assert.equal(local.incoming,2);
  assert.equal(local.valuation,null);
  assert.equal((await procurement("/receive",{ id:1,day:"2023-12-31" })).status,409);
  assert.equal((await procurement("/receive",{ id:1,day:"2024-01-07" })).status,201);
  assert.equal((await procurement("/receive",{ id:1,day:"2024-01-07" })).status,409);
  [local,unknown] = inventoryValuation(await procurementRows(db),stock);
  assert.equal(local.valuation,700);
  assert.equal(local.incoming,0);
  assert.equal(unknown.valuation,null);
  assert.equal((await procurement("/reverse",{ id:1,reason:"Incorrect purchase" })).status,409);
  assert.equal((await procurement("/reverse",{ id:2,reason:"Incorrect delivery" })).status,201);
  assert.equal(inventoryValuation(await procurementRows(db),stock)[0].valuation,null);
  assert.equal((await procurement("/reverse",{ id:1,reason:"Replace purchase" })).status,201);
  assert.throws(() => sql.exec("DELETE FROM procurement"),/append-only/);
});

test("integer conversion and reporting retain missing-cost signals", () => {
  assert.equal(landedCost(vendor).landed,1400);
  assert.equal(landedCost({ ...vendor,quantity:"3",invoice:"0",shipping:"0.02",duties:"0" }).unitCost,1);
  assert.throws(() => landedCost({ ...vendor,currency:"CAD" }),/positive exchange rate/);
  const line = { day:"2024-01-01",sku:"SKU",quantity:1,cents:1000 };
  const rows = [{ kind:"cost",day:line.day,scope:"SKU",cents:700 }];
  assert.equal(financialReport(rows,[line],line.day,line.day).contributionProfit,300);
  assert.equal(financialReport([],[line],line.day,line.day).contributionProfit,null);
});

test("new imports, procurement, exports and templates require a verified Access assertion", async () => {
  const env = { ACCESS_TEAM_DOMAIN:"https://test.cloudflareaccess.com",ACCESS_AUD:"test",ACCESS_EMAIL:"test@example.invalid" };
  for (const path of ["/api/imports","/api/imports/commit","/api/procurement","/api/procurement/receive","/api/export?kind=sales","/templates/sales.csv"]) {
    const res = await worker.fetch(new Request("https://analytics.example" + path),env);
    assert.equal(res.status,403,path);
  }
});
