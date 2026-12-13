import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { onRequestGet } from "../functions/api/products.js";
import { parseProductMappings } from "../functions/_shopify.js";
import { publicEdition } from "../public/catalogue.js";

test("D1 retirement is idempotent and preserves stock, prices, accessories and order history", async t => {
  const sqlite = new DatabaseSync(":memory:");
  t.after(() => sqlite.close());
  sqlite.exec(readFileSync(new URL("../schema.sql", import.meta.url), "utf8"));
  sqlite.exec("CREATE TABLE pr_store_migrations(version TEXT PRIMARY KEY, applied_at INTEGER NOT NULL); INSERT INTO pr_store_migrations VALUES ('pr-store-update-2026-11-30-v1',1)");
  const insert = sqlite.prepare("INSERT INTO products(id,name,description,price_cents,stock,image,active,sort_order) VALUES(?,?,?,?,?,?,1,0)");
  for (const [id, price, stock] of [["black-lite", 5000, 4], ["purple-lite", 5000, 2], ["white-lite", 5000, 1], ["tblack", 5500, 5], ["white-dual", 6500, 9]]) {
    insert.run(id, id, "", price, stock, "/images/test.webp");
  }
  sqlite.exec("INSERT INTO order_items VALUES ('old-order','black-lite','Historical item',1,5000)");
  const DB = {
    prepare(sql) {
      const statement = sqlite.prepare(sql);
      const bind = (...args) => ({
        first: async () => statement.get(...args),
        all: async () => ({results: statement.all(...args)}),
        run: () => statement.run(...args),
      });
      return {...bind(), bind};
    },
    batch(statements) {
      sqlite.exec("BEGIN");
      try {
        const results = statements.map(statement => statement.run());
        sqlite.exec("COMMIT");
        return results;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  };
  const request = new Request("https://fixture.example/api/products");
  for (let i = 0; i < 2; i++) {
    const {products} = await (await onRequestGet({request, env:{DB}})).json();
    assert.ok(products.every(product => !product.id.endsWith("-lite")));
    assert.ok(products.some(product => product.id === "bundle"));
  }
  const rows = sqlite.prepare("SELECT id,stock,active,price_cents FROM products WHERE id IN ('black-lite','purple-lite','white-lite','tblack','white-dual') ORDER BY id").all();
  assert.deepEqual(rows.map(row => Object.values(row)), [
    ["black-lite",4,0,5000], ["purple-lite",2,0,5000], ["tblack",5,1,5500], ["white-dual",9,1,6500], ["white-lite",1,0,5000],
  ]);
  assert.equal(sqlite.prepare("SELECT product_id FROM order_items WHERE order_id='old-order'").get().product_id,"black-lite");
  assert.equal(sqlite.prepare("SELECT count(*) n FROM pr_store_migrations WHERE version='pr-retire-lite-editions-2026-12-v1'").get().n,1);
});

test("old Lite links select Standard and a stale Shopify mapping cannot affect other editions", () => {
  assert.equal(publicEdition("lite"),"standard");
  assert.equal(publicEdition("dual"),"dual");
  const standard = "gid://shopify/Product/1";
  const dual = "gid://shopify/Product/2";
  const bundle = "gid://shopify/ProductVariant/3";
  assert.deepEqual(parseProductMappings({lite: standard, standard, dual, bundle}),{standard,dual,bundle});
  assert.deepEqual(parseProductMappings({lite: {invalid:true}, standard, dual, bundle}),{standard,dual,bundle});
});
