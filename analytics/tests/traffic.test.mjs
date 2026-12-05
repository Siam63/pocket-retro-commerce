import { test, mock } from "node:test";
import assert from "node:assert/strict";
import worker, { traffic } from "../src/worker.js";

test("private Worker verifies the JWT signature before fetching Cloudflare traffic", async t => {
  t.after(() => mock.restoreAll());
  const keys = await crypto.subtle.generateKey({
    name: "RSASSA-PKCS1-v1_5", modulusLength:2048, publicExponent:new Uint8Array([1,0,1]), hash:"SHA-256"
  },true,["sign","verify"]);
  const jwk = { ...await crypto.subtle.exportKey("jwk",keys.publicKey),kid:"test" };
  const env = {
    ACCESS_TEAM_DOMAIN:"https://example.cloudflareaccess.com", ACCESS_AUD:"testing", ACCESS_EMAIL:"owner@example.test",
    CF_ZONE_ID:"zone", CF_ANALYTICS_TOKEN:"test-token"
  };
  const encode = data => Buffer.from(JSON.stringify(data)).toString("base64url");
  const content = encode({ kid:jwk.kid,alg:"RS256" }) + "." + encode({
    iss:env.ACCESS_TEAM_DOMAIN,aud:[env.ACCESS_AUD],email:env.ACCESS_EMAIL,exp:Math.floor(Date.now()/1000)+60
  });
  const signature = Buffer.from(await crypto.subtle.sign("RSASSA-PKCS1-v1_5",keys.privateKey,Buffer.from(content))).toString("base64url");
  let analyticsCalls = 0;
  mock.method(globalThis,"fetch",async (url,options) => {
    if (url.endsWith("/certs")) return Response.json({ keys:[jwk] });
    analyticsCalls++;
    assert.equal(url,"https://api.cloudflare.com/client/v4/graphql");
    assert.equal(options.headers.Authorization,"Bearer test-token");
    const { query, variables } = JSON.parse(options.body);
    assert.equal(variables.zone,"zone");
    const response = query.includes("settings") ?
      { settings:{ httpRequestsAdaptiveGroups:{ enabled:true,maxDuration:3600,notOlderThan:86400 } } } :
      { httpRequestsAdaptiveGroups:[{ count:123,sum:{ visits:45 } }] };
    return Response.json({ data:{ viewer:{ zones:[response] } } });
  });
  const url = "https://analytics.example/api/overview?period=year";
  const req = assertion => new Request(url,{ headers:{ "Cf-Access-Jwt-Assertion":assertion } });
  assert.equal((await worker.fetch(req(content+".AA"),env)).status,403);
  assert.equal(analyticsCalls,0);
  const res = await worker.fetch(req(content+"."+signature),env);
  assert.equal(res.status,200);
  const { traffic:source } = await res.json();
  assert.equal(source.status,"ready");
  assert.equal(source.data.visits,45);
  assert.equal(source.data.requests,123);
  assert.equal(source.data.partial,true);
  assert.equal(Date.parse(source.data.end)-Date.parse(source.data.start),3600000);
  assert.equal(analyticsCalls,2);
});

test("upstream HTTP 200 with GraphQL errors rejects traffic", async t => {
  t.after(() => mock.restoreAll());
  mock.method(globalThis,"fetch",async () => Response.json({ errors:[{ message:"Internal detail" }] }));
  await assert.rejects(traffic({ CF_ZONE_ID:"zone",CF_ANALYTICS_TOKEN:"example" },{}), /upstream_graphql_error/);
});
