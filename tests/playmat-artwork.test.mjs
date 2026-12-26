import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { onRequestPost, pngSize } from "../functions/api/playmat-artwork.js";
import { maxArtworkBytes } from "../public/playmat-studio/catalogue.js";

const png = new Uint8Array(readFileSync(new URL("../public/icons/pocket-retro-pr-v1/favicon-48x48.png", import.meta.url)));
const id = "11111111-2222-4333-8444-555555555555";

function fixture(t, { status = 200, subject = "Playmat request: 1 x Regular edge", age = 0 } = {}) {
  const sqlite = new DatabaseSync(":memory:");
  t.after(() => sqlite.close());
  sqlite.exec("CREATE TABLE contact_messages(id TEXT PRIMARY KEY,first_name TEXT,last_name TEXT,email TEXT,subject TEXT,description TEXT,created_at INTEGER)");
  sqlite.prepare("INSERT INTO contact_messages VALUES (?,?,?,?,?,?,?)").run(id, "Test", "Buyer", "buyer@example.test", subject, "", Math.floor(Date.now() / 1000) - age);
  const DB = { prepare(sql) {
    const bound = args => ({
      async first() { return sqlite.prepare(sql).get(...args) ?? null; },
      async run() { return { meta: { changes: Number(sqlite.prepare(sql).run(...args).changes) } }; },
    });
    return { ...bound([]), bind: (...args) => bound(args) };
  } };
  const sent = [];
  const provider = { status };
  t.mock.method(console, "error", () => {});
  t.mock.method(globalThis, "fetch", async (url, options) => { sent.push(JSON.parse(options.body)); return Response.json({ id: "sent" }, { status: provider.status }); });
  const send = ({ body = png, headers = {}, request = id } = {}) => onRequestPost({
    env: { DB, RESTOCK_EMAIL_SEND_KEY: "fixture", RESTOCK_EMAIL_FROM: "shop@example.test" },
    request: new Request("https://fixture.example/api/playmat-artwork?request=" + request, {
      method: "POST", body, headers: { Origin: "https://fixture.example", "Content-Type": "image/png", "Content-Length": String(body.length), ...headers },
    }),
  });
  return { send, sent, provider };
}

test("a PNG is attached once, byte for byte, with the customer as reply-to", async t => {
  const { send, sent } = fixture(t);
  assert.equal((await send()).status, 200);
  assert.equal((await send()).status, 200);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].reply_to, "buyer@example.test");
  assert.equal(sent[0].attachments[0].filename, "playmat-11111111.png");
  assert.deepEqual(new Uint8Array(Buffer.from(sent[0].attachments[0].content, "base64")), png);
  assert.match(sent[0].text, /48 x 48 pixels/);
});

test("a failed image can be sent again", async t => {
  const { send, sent, provider } = fixture(t, { status: 500 });
  assert.equal((await send()).status, 503);
  provider.status = 200;
  assert.equal((await send()).status, 200);
  assert.equal(sent.length, 2);
});

test("artwork rejects other sites, other formats, oversized files and unknown requests", async t => {
  const { send, sent } = fixture(t);
  assert.equal((await send({ headers: { Origin: "https://outside.example" } })).status, 403);
  assert.equal((await send({ headers: { "Content-Type": "image/svg+xml" } })).status, 415);
  assert.equal((await send({ body: new TextEncoder().encode("<svg>" + " ".repeat(100)) })).status, 415);
  assert.equal((await send({ headers: { "Content-Length": String(maxArtworkBytes + 1) } })).status, 413);
  assert.equal((await send({ request: "99999999-2222-4333-8444-555555555555" })).status, 404);
  assert.equal((await send({ request: "x" })).status, 400);
  assert.equal(sent.length, 0);
  assert.deepEqual(pngSize(png), { width: 48, height: 48 });
});

test("artwork needs a recent playmat request", async t => {
  assert.equal((await fixture(t, { subject: "General question" }).send()).status, 404);
  assert.equal((await fixture(t, { age: 3600 }).send()).status, 404);
});
