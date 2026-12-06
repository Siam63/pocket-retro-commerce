import test from "node:test";
import assert from "node:assert/strict";
import { onRequestPost as capture } from "../functions/api/paypal/capture.js";
import { onRequestGet as historicalOrders } from "../functions/api/admin/orders.js";

const request = () => new Request("https://fixture.example/api/paypal/capture",{
  method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:"fixture-order"})
});

test("legacy capture remains idempotent for paid history and checks pending captures before writing", async t=>{
  let updates=0;
  let order={id:"fixture-order",status:"paid",paypal_order_id:"fixture-processor",total_cents:4499,expires_at:Math.floor(Date.now()/1000)+600};
  let providerAmount="44.98";
  const db={prepare(sql){return {bind(...args){return {
    first:async()=>order,
    run:async()=>{assert.match(sql,/UPDATE orders SET status='paid'/);assert.equal(args[1],"fixture-capture");updates++;}
  }}}}};
  const provider=t.mock.method(globalThis,"fetch",async url=>{
    if(url.endsWith("/v1/oauth2/token"))return Response.json({access_token:"fixture"});
    return Response.json({status:"COMPLETED",id:"fixture-processor",purchase_units:[{
      custom_id:order.id,payments:{captures:[{id:"fixture-capture",status:"COMPLETED",amount:{currency_code:"CAD",value:providerAmount}}]}
    }]});
  });
  const env={DB:db,PAYPAL_ENV:"sandbox",PAYPAL_CLIENT_ID:"fixture",PAYPAL_CLIENT_SECRET:"fixture"};
  assert.deepEqual(await (await capture({request:request(),env})).json(),{status:"paid"});
  assert.equal(provider.mock.callCount(),0);
  order={...order,status:"pending"};
  assert.equal((await capture({request:request(),env})).status,409);
  assert.equal(updates,0);
  providerAmount="44.99";
  assert.deepEqual(await (await capture({request:request(),env})).json(),{status:"paid"});
  assert.equal(updates,1);
});

test("historical admin rejects anonymous and malformed assertions before opening D1",async ()=>{
  const url="https://fixture.example/api/admin/orders";
  for(const headers of [{},{"Cf-Access-Jwt-Assertion":"invalid"}]){
    const response=await historicalOrders({
      request:new Request(url,{headers}),env:{ACCESS_TEAM_DOMAIN:"fixture.cloudflareaccess.com",ACCESS_AUD:"fixture",
        DB:{prepare(){throw Error("database must not be reached");}}}
    });
    assert.equal(response.status,401);
  }
});
