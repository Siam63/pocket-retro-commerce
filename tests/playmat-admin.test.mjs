import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { managePlaymats, onRequest } from "../functions/api/admin/playmats.js";
import { onRequestGet as image } from "../functions/api/playmat-image.js";
import { onRequestGet as list } from "../functions/api/playmats.js";
import { designs } from "../public/playmat-studio/catalogue.js";

const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(60, 7)]).toString("base64");
const images = { large: jpeg, small: jpeg };
const design = { name: "Café Dragon", line: "Tiny dragon, large latte.", tags: ["Other TCGs", "Fantasy", "fantasy"], status: "live", rights: "own", rights_note: "", price_cad: "", price_usd: "" };
const site = "https://fixture.example";

function fixture(t) {
  const sqlite = new DatabaseSync(":memory:");
  t.after(() => sqlite.close());
  const DB = {
    prepare(sql) {
      const bound = args => ({
        async first() { return sqlite.prepare(sql).get(...args) ?? null; },
        async all() { return { results: sqlite.prepare(sql).all(...args) }; },
        async run() { return this.execute(); },
        execute() { return { meta: { changes: Number(sqlite.prepare(sql).run(...args).changes) } }; },
      });
      return { ...bound([]), bind: (...args) => bound(args) };
    },
    async batch(statements) { return statements.map(s => s.execute()); },
  };
  const env = { DB };
  const admin = async (method, query = "", body, headers = {}) => {
    const response = await managePlaymats({ env, request: new Request(`${site}/api/admin/playmats${query}`, {
      method, headers: { Origin: site, "Content-Type": "application/json", ...headers }, body: body && JSON.stringify(body),
    }) }, { authorize: async () => {} });
    return { status: response.status, data: await response.json() };
  };
  const published = async () => (await list({ env })).json();
  const picture = id => image({ env, request: new Request(`${site}/api/playmat-image?id=${id}&size=small`) });
  return { env, admin, published, picture };
}

test("the playmat admin API rejects anyone without a verified login", async () => {
  for (const method of ["GET", "POST", "DELETE"]) {
    const opened = { get DB() { throw Error("database must not be opened"); } };
    for (const headers of [{}, { "Cf-Access-Jwt-Assertion": "a.b.c" }]) {
      assert.equal((await onRequest({ env: opened, request: new Request(`${site}/api/admin/playmats`, { method, headers }) })).status, 401);
    }
  }
});

test("a published design appears publicly without its rights notes", async t => {
  const { admin, published, picture } = fixture(t);
  const saved = await admin("POST", "", { ...design, images, rights_note: "private note", price_cad: "39.50" });
  assert.deepEqual(saved, { status: 200, data: { ok: true, id: "cafe-dragon" } });
  const data = await published();
  assert.deepEqual(data.designs[0].tags, ["Other TCGs", "Fantasy"]);
  assert.deepEqual(data.designs[0].pricing.CAD, { regular: 39.5, stitched: 39.5 });
  assert.doesNotMatch(JSON.stringify(data), /private note|rights/);
  const file = await picture("cafe-dragon");
  assert.equal(file.headers.get("Content-Type"), "image/jpeg");
  assert.equal(Buffer.from(await file.arrayBuffer()).toString("base64"), jpeg);
  assert.equal((await admin("POST", "", { ...design, images })).data.id, "cafe-dragon-2");
});

test("publishing needs artwork rights, and licensed artwork needs a reference", async t => {
  const { admin, published, picture } = fixture(t);
  assert.match((await admin("POST", "", { ...design, images, rights: "" })).data.error, /who owns the artwork/);
  assert.match((await admin("POST", "", { ...design, images, rights: "licensed", rights_note: "yes" })).data.error, /licence holder/);
  assert.equal((await admin("POST", "", { ...design, images, rights: "", status: "draft" })).status, 200);
  assert.deepEqual((await published()).designs, []);
  assert.equal((await picture("cafe-dragon")).status, 404);
  assert.match((await admin("POST", "?id=cafe-dragon", { ...design, rights: "" })).data.error, /who owns/);
  assert.equal((await admin("POST", "?id=cafe-dragon", { ...design, rights: "licensed", rights_note: "Example Studio, agreement 1042" })).status, 200);
  assert.equal((await published()).designs.length, 1);
  assert.equal((await picture("cafe-dragon")).status, 200);
});

test("built-in designs can be hidden, edited and restored", async t => {
  const { admin, published } = fixture(t), id = designs[0].id;
  assert.equal((await admin("POST", `?id=${id}`, { ...design, status: "draft" })).status, 200);
  assert.deepEqual((await published()).hidden, [id]);
  assert.equal((await admin("POST", `?id=${id}`, { ...design, tags: ["New"] })).status, 200);
  assert.equal((await published()).designs[0].image, undefined);
  assert.equal((await admin("DELETE", `?id=${id}`)).status, 200);
  assert.deepEqual(await published(), { hidden: [], designs: [] });
});

test("admin saves reject other origins, bad images, bad prices and unknown designs", async t => {
  const { admin } = fixture(t);
  assert.equal((await admin("POST", "", { ...design, images }, { Origin: "https://outside.example" })).status, 403);
  assert.equal((await admin("POST", "", design)).status, 400);
  assert.equal((await admin("POST", "", { ...design, images: { large: "PHN2Zz4=", small: jpeg } })).status, 400);
  assert.equal((await admin("POST", "", { ...design, images, price_cad: "-5" })).status, 400);
  assert.equal((await admin("POST", "", { ...design, images, tags: Array(9).fill("a") })).status, 400);
  assert.equal((await admin("POST", "?id=missing", { ...design, images })).status, 404);
  assert.equal((await admin("DELETE", "?id=missing")).status, 404);
  assert.deepEqual((await admin("GET")).data.designs, []);
});
