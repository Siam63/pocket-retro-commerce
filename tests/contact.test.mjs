import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { onRequestPost } from "../functions/api/contact.js";

function fixture(t) {
  const sqlite = new DatabaseSync(":memory:");
  t.after(()=>sqlite.close());
  const db = {
    prepare(sql) {
      const bound = args=>({ execute() {
        const stmt=sqlite.prepare(sql);
        return {meta:{ changes:stmt.run(...args).changes }};
      }});
      return {...bound([]),bind:(...args)=>bound(args)};
    },
    async batch(statements) {
      sqlite.exec("BEGIN");
      try {
        const result=statements.map(statement=>statement.execute());
        sqlite.exec("COMMIT");
        return result;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    }
  };
  const sample = { kind:"restock",first_name:"Fixture",last_name:"User",email:"test@example.test",edition:"dual",colour:"black",quantity:"2" };
  function send(overrides={},origin="https://fixture.example",body,env={}) {
    return onRequestPost({env:{DB:db,...env},request:new Request("https://fixture.example/api/contact",{
      method:"POST",headers:{Origin:origin,"Content-Type":"application/json"},
      body:body ?? JSON.stringify({...sample,...overrides})
    })});
  }
  return {sqlite,send};
}

test("restock inquiries retain approved preferences in the existing contact inbox and suppress retries",async t=>{
  const {sqlite,send}=fixture(t);
  const results=await Promise.all([send(),send({email:" TEST@EXAMPLE.TEST "})]);
  assert.deepEqual(results.map(result=>result.status).sort(),[200,429]);
  const rows=sqlite.prepare("SELECT subject,description FROM contact_messages").all();
  assert.equal(rows.length,1);
  assert.equal(rows[0].subject,"Restock inquiry · R36S Original");
  assert.equal(rows[0].description,"Colour: Vanta Black\nQuantity: 2");
});

test("contact rejects spoofed origins, unsupported colours, oversized requests and honeypots",async t=>{
  const {send}=fixture(t);
  assert.equal((await send({},"https://outside.example")).status,403);
  assert.equal((await send({ colour:"invalid-colour" })).status,400);
  assert.equal((await send({ quantity:"21" })).status,400);
  assert.equal((await send({ website:"spam" })).status,400);
  assert.equal((await send({},"https://fixture.example"," ".repeat(17000))).status,400);
});

test("general messages use the existing form contract and the per-sender limit leaves other senders available",async t=>{
  const {sqlite,send}=fixture(t);
  for(let i=0;i<4;i++) assert.equal((await send({kind:"general",subject:"General "+i,description:"Synthetic request"})).status,200);
  const limited=await send({description:"Another request"});
  assert.equal(limited.status,429);
  assert.equal(limited.headers.get("Retry-After"),"3600");
  assert.equal((await send({email:"other@example.test"})).status,200);
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM contact_messages").get().n,5);
});

test("a playmat request is saved and alerts the store, other messages do not", async t=>{
  const {send}=fixture(t);
  const sent=[];
  t.mock.method(globalThis,"fetch",async(url,options)=>{ sent.push([url,JSON.parse(options.body)]); return new Response("down",{status:400}); });
  const env={RESTOCK_EMAIL_SEND_KEY:"fixture",RESTOCK_EMAIL_FROM:"shop@example.test"};
  assert.equal((await send({kind:"general",subject:"Playmat request: 1 x Regular edge",description:"Design: Loon Lake"},undefined,undefined,env)).status,200);
  assert.equal((await send({kind:"general",subject:"Question",description:"Hello"},undefined,undefined,env)).status,200);
  assert.equal(sent.length,1);
  assert.equal(sent[0][1].reply_to,"test@example.test");
});
