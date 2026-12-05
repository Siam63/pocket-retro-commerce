// All routes, including static assets, require a verified Access JWT.
const json=(data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
const decode=s=>Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(s.length/4)*4,"=")),c=>c.charCodeAt(0));
// Diagnostics contain only fixed reason codes, never JWTs, identities or credentials.
async function authorized(req,env){
 const deny=reason=>{console.warn("ACCESS_DENIED",reason);return false;};
 try {
 const issuer=env.ACCESS_TEAM_DOMAIN;
 if(!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer||"")||!env.ACCESS_AUD||!env.ACCESS_EMAIL)return deny("configuration");
 const token=req.headers.get("Cf-Access-Jwt-Assertion");
 if(!token)return deny("missing_jwt_header");
 if(token.split(".").length!==3)return deny("malformed_jwt");
 const [h,p,s]=token.split(".");
 const header=JSON.parse(new TextDecoder().decode(decode(h))), claims=JSON.parse(new TextDecoder().decode(decode(p)));
 if(header.alg!=="RS256")return deny("algorithm");
 if(claims.iss!==issuer)return deny("issuer");
 if(!Array.isArray(claims.aud)||!claims.aud.includes(env.ACCESS_AUD))return deny("audience");
 if(claims.email!==env.ACCESS_EMAIL)return deny("email");
 if(!(claims.exp>Date.now()/1000)||claims.nbf>Date.now()/1000)return deny("token_time");
 let response;
 try{
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),12000);
  try{response=await fetch(issuer+"/cdn-cgi/access/certs",{redirect:"manual",signal:controller.signal});}
  finally{clearTimeout(timer);}
 }catch(e){
  const name=e?.name;
  return deny(name==="AbortError"||name==="TimeoutError"?"jwks_timeout":name==="TypeError"?"jwks_type_error":"jwks_network_error");
 }
 if(response.status>=300&&response.status<400)return deny("jwks_redirect");
 if(!response.ok)return deny("jwks_http_"+response.status);
 const {keys}=await response.json();
 if(!Array.isArray(keys))return deny("jwks_format");
 const jwk=keys.find(k=>k.kid===header.kid);
 if(!jwk)return deny("unknown_key");
 const key=await crypto.subtle.importKey("jwk",jwk,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
 if(!await crypto.subtle.verify("RSASSA-PKCS1-v1_5",key,decode(s),new TextEncoder().encode(h+"."+p)))return deny("signature");
 return true;
 }catch{return deny("validation_exception");}
}
export function dateRange(period,now=new Date()){
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Toronto",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
 const get=t=>Number(parts.find(p=>p.type===t).value);
 const d=new Date(Date.UTC(get("year"),get("month")-1,get("day")));
 if(period==="week")d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
 if(period==="month")d.setUTCDate(1);
 if(period==="year")d.setUTCMonth(0,1);
 const midnight=d.toISOString().slice(0,10)+"T00:00:00Z";
 const fmt=new Intl.DateTimeFormat("en-US",{timeZone:"America/Toronto",timeZoneName:"longOffset"});
 const offset=fmt.formatToParts(new Date(d.getTime()+5*3600000)).find(p=>p.type==="timeZoneName").value.slice(3);
 return {start:midnight.replace("Z",offset),end:now.toISOString()};
}
async function boundedFetch(url,options){
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),12000);
 try{return await fetch(url,{...options,redirect:"manual",signal:controller.signal});}
 catch(e){throw Error(e?.name==="AbortError"?"transport_timeout":"transport_failure");}
 finally{clearTimeout(timer);}
}
async function gql(url,headers,query,variables){
 const r=await boundedFetch(url,{method:"POST",headers:{"Content-Type":"application/json",...headers},body:JSON.stringify({query,variables})});
 if(!r.ok)throw Error("upstream_http_"+r.status);
 const j=await r.json();if(j.errors?.length||!j.data)throw Error("upstream_graphql_error");return j.data;
}
// Cache only in the current Worker isolate. Never return or log credentials.
let tokenCache=null;
export async function shopifyToken(env){
 const domain=env.SHOPIFY_STORE_DOMAIN,id=env.SHOPIFY_CLIENT_ID,secret=env.SHOPIFY_CLIENT_SECRET;
 if(!/^[a-z0-9-]+\.myshopify\.com$/.test(domain||"")||!id||!secret)throw Error("Shopify not configured");
 const same=tokenCache&&tokenCache.domain===domain&&tokenCache.id===id&&tokenCache.secret===secret;
 if(same&&tokenCache.expires>Date.now()+60000)return tokenCache.token;
 if(same&&tokenCache.pending)return tokenCache.pending;
 const entry={domain,id,secret,expires:0};
 tokenCache=entry;
 entry.pending=(async()=>{
  const r=await boundedFetch("https://"+domain+"/admin/oauth/access_token",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({grant_type:"client_credentials",client_id:id.trim(),client_secret:secret.trim()})});
  if(!r.ok){
  let reason="unknown";
  try{const e=await r.json();const raw=String(e.error||"");if(["app_not_installed","invalid_client","invalid_grant","invalid_request","unauthorized_client","unsupported_grant_type","invalid_scope"].includes(raw))reason=raw;}catch{}
  throw Error("shopify_auth_http_"+r.status+"_"+reason);
 }
  const result=await r.json();
  if(typeof result.access_token!=="string"||!result.access_token||!Number.isFinite(Number(result.expires_in))||Number(result.expires_in)<=60)throw Error("Invalid Shopify token response");
  const scopes=new Set(String(result.scope||"").split(",").map(s=>s.trim()));
  if(!["read_orders","read_products","read_inventory","read_locations"].every(s=>scopes.has(s))||[...scopes].some(s=>s.startsWith("write_")))throw Error("Unexpected Shopify permissions");
  entry.token=result.access_token;entry.expires=Date.now()+Number(result.expires_in)*1000;entry.scopes=scopes;
  return entry.token;
 })();
 try{return await entry.pending;}catch(e){if(tokenCache===entry)tokenCache=null;throw e;}finally{entry.pending=null;}
}
async function shop(env,query,variables){
 const token=await shopifyToken(env);
 return gql("https://"+env.SHOPIFY_STORE_DOMAIN+"/admin/api/2026-10/graphql.json",{"X-Shopify-Access-Token":token},query,variables);
}
async function paginate(load){
 let cursor=null,rows=[];
 for(let i=0;i<100;i++){const page=await load(cursor);rows.push(...page.nodes);if(!page.pageInfo.hasNextPage)return rows;cursor=page.pageInfo.endCursor;}
 throw Error("Pagination limit reached");
}
const money=m=>{if(m?.currencyCode!=="CAD"||!Number.isFinite(Number(m.amount)))throw Error("Unsupported currency");return Math.round(Number(m.amount)*100);};
async function sales(env,range){
 const rows=await paginate(async after=>(await shop(env,`query($after:String,$q:String!){orders(first:100,after:$after,query:$q){pageInfo{hasNextPage endCursor} nodes{createdAt cancelledAt test tags displayFinancialStatus displayFulfillmentStatus currentSubtotalPriceSet{shopMoney{amount currencyCode}} currentTotalTaxSet{shopMoney{amount currencyCode}} currentTotalPriceSet{shopMoney{amount currencyCode}} totalRefundedSet{shopMoney{amount currencyCode}}}}}`,{after,q:"created_at:>='"+range.start+"' created_at:<='"+range.end+"' test:false"})).orders);
 return summarizeSales(rows);
}
export function summarizeSales(rows){
 const paid=rows.filter(o=>!o.test&&!o.cancelledAt&&!o.tags?.includes("FULFILLMENT-TEST")&&!o.tags?.includes("DO-NOT-SHIP")&&["PAID","PARTIALLY_REFUNDED","REFUNDED"].includes(o.displayFinancialStatus));
 const daily={};let revenue=0,refunds=0,subtotal=0,tax=0;
 for(const o of paid){const n=money(o.currentTotalPriceSet.shopMoney);revenue+=n;subtotal+=money(o.currentSubtotalPriceSet.shopMoney);tax+=money(o.currentTotalTaxSet.shopMoney);refunds+=money(o.totalRefundedSet.shopMoney);const day=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Toronto",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(o.createdAt));daily[day]=(daily[day]||0)+n;}
 return {revenue,subtotal,tax,refunds,orders:paid.length,average:paid.length?Math.round(revenue/paid.length):0,pending:paid.filter(o=>!["FULFILLED","FULFILLMENT_NOT_REQUIRED"].includes(o.displayFulfillmentStatus)).length,daily:Object.entries(daily).sort()};
}
async function inventory(env){
 const rows=await paginate(async after=>(await shop(env,`query($after:String){productVariants(first:100,after:$after){pageInfo{hasNextPage endCursor} nodes{id title sku inventoryQuantity inventoryItem{tracked inventoryLevels(first:50){pageInfo{hasNextPage} nodes{location{name} quantities(names:["available","committed"]){name quantity}}}} product{title status}}}}`,{after})).productVariants);
 return summarizeInventory(rows);
}
export function summarizeInventory(rows){
 return rows.filter(v=>/^R36S (Lite|Standard|Dual RAM) Edition$/.test(v.product.title)&&["ACTIVE","DRAFT"].includes(v.product.status)).map(v=>{
 const levels=v.inventoryItem.inventoryLevels;if(levels?.pageInfo?.hasNextPage)throw Error("Inventory location pagination required");
 const q=(name,state)=>{if(!v.inventoryItem.tracked)return null;const matches=levels?.nodes.filter(x=>x.location.name===name)||[];return matches.length?matches.reduce((sum,x)=>{const value=x.quantities.find(y=>y.name===state)?.quantity;if(!Number.isInteger(value))throw Error("Missing inventory quantity");return sum+value;},0):null;};
 return {name:v.product.title+" / "+v.title,sku:v.sku,status:v.product.status,local:q("Shop location","available"),supplier:q("dsers-fulfillment-service","available"),committed:q("dsers-fulfillment-service","committed")};
 });
}
async function traffic(env,range){
 if(!env.CF_ANALYTICS_TOKEN||!env.CF_ZONE_ID)throw Error("Cloudflare not configured");
 const d=await gql("https://api.cloudflare.com/client/v4/graphql",{Authorization:"Bearer "+env.CF_ANALYTICS_TOKEN},`query($zone: string,$start: Time,$end: Time){viewer{zones(filter:{zoneTag:$zone}){httpRequestsAdaptiveGroups(limit:1,filter:{datetime_geq:$start,datetime_leq:$end,clientRequestHTTPHost:"shoppocketretro.com",requestSource:"eyeball"}){count sum{visits}}}}}`,{zone:env.CF_ZONE_ID,start:new Date(range.start).toISOString(),end:range.end});
 const groups=d.viewer.zones[0]?.httpRequestsAdaptiveGroups;if(!groups)throw Error("Zone unavailable");
 return {requests:groups[0]?.count??0,visits:groups[0]?.sum?.visits??0};
}
export default {async fetch(req,env){
 if(!await authorized(req,env))return json({error:"Unauthorized"},403);
 const url=new URL(req.url);
 if(req.method!=="GET")return json({error:"Method not allowed"},405);
 if(url.pathname==="/api/overview"){
 const period=url.searchParams.get("period")||"today";if(!["today","week","month","year"].includes(period))return json({error:"Invalid period"},400);
 const range=dateRange(period);const results=await Promise.allSettled([sales(env,range),inventory(env),traffic(env,range)]);
 const data={range,updatedAt:new Date().toISOString()};
 ["sales","inventory","traffic"].forEach((k,i)=>{
 const result=results[i];
 if(result.status==="fulfilled"){data[k]={status:"ready",data:result.value};return;}
 const message=result.reason?.message||"";
 const code=/^(transport_timeout|transport_failure|upstream_http_[0-9]{3}|shopify_auth_http_[0-9]{3}_(?:unknown|app_not_installed|invalid_client|invalid_grant|invalid_request|unauthorized_client|unsupported_grant_type|invalid_scope)|upstream_graphql_error|Shopify not configured|Invalid Shopify token response|Unexpected Shopify permissions|Cloudflare not configured|Zone unavailable)$/.test(message)?message:"processing_error";
 console.warn("SOURCE_UNAVAILABLE",k,code);
 data[k]={status:"unavailable"};
 });
 return json(data);
 }
 if(url.pathname.startsWith("/api/"))return json({error:"Not found"},404);
 const res=await env.ASSETS.fetch(req);const headers=new Headers(res.headers);headers.set("Cache-Control","no-store");headers.set("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'");headers.set("X-Content-Type-Options","nosniff");return new Response(res.body,{status:res.status,headers});
}};
