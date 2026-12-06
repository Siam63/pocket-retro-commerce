import { restockDemand } from "./restock.js";
import { activeLedger, cadCents, financeApi, financialReport, InputError, monthStart, quarterStart, taxReport, torontoDay } from "./finance.js";
import { importApi, referenceKey } from "./imports.js";
import { inventoryValuation, procurementApi, procurementRows } from "./procurement.js";
import { writeCsv } from "../public/csv.js";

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
 return {start:torontoMidnight(d.toISOString().slice(0,10)),end:now.toISOString()};
}
function torontoMidnight(day){
 const midnight=day+"T00:00:00Z";
 const fmt=new Intl.DateTimeFormat("en-US",{timeZone:"America/Toronto",timeZoneName:"longOffset"});
 const offset=fmt.formatToParts(new Date(Date.parse(midnight)+5*3600000)).find(p=>p.type==="timeZoneName").value.slice(3);
 return midnight.replace("Z",offset||"+00:00");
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
async function paginate(load,limit=100){
 let cursor=null,rows=[];
 for(let i=0;i<limit;i++){const page=await load(cursor);rows.push(...page.nodes);if(!page.pageInfo.hasNextPage)return rows;cursor=page.pageInfo.endCursor;}
 throw Error("Pagination limit reached");
}
const orderReferencesQuery = `query ImportOrderReferences($after: String) {
  orders(first: 100, after: $after) {
    pageInfo { hasNextPage endCursor }
    nodes { id name sourceIdentifier confirmationNumber }
  }
}`;

async function shopifyReferences(env) {
 await shopifyToken(env);
 if (!tokenCache?.scopes.has("read_all_orders")) {
  throw new InputError("Sales imports require Shopify read_all_orders to check historical duplicates.", { cause:503 });
 }
 const rows = await paginate(async after => (await shop(env,orderReferencesQuery,{after})).orders,30);
 return new Set(rows.flatMap(order => [order.id,order.name,order.sourceIdentifier,order.confirmationNumber]).filter(Boolean).map(referenceKey));
}
function money(value) {
 if (value?.currencyCode !== "CAD") throw Error("Unsupported currency");
 const amount = String(value.amount).replace(/(\.\d{2})0+$/, "$1");
 return amount.startsWith("-") ? -cadCents(amount.slice(1)) : cadCents(amount);
}
async function sales(env,range){
 const rows=await paginate(async after=>(await shop(env,`query($after:String,$q:String!){orders(first:100,after:$after,query:$q){pageInfo{hasNextPage endCursor} nodes{createdAt cancelledAt test tags displayFinancialStatus displayFulfillmentStatus currentSubtotalPriceSet{shopMoney{amount currencyCode}} currentTotalTaxSet{shopMoney{amount currencyCode}} currentTotalPriceSet{shopMoney{amount currencyCode}} totalRefundedSet{shopMoney{amount currencyCode}}}}}`,{after,q:"created_at:>='"+range.start+"' created_at:<'"+range.end+"' test:false"})).orders);
 const result=summarizeSales(rows);
 return {...result,partialHistory:!tokenCache?.scopes.has("read_all_orders") && Date.parse(range.start)<Date.now()-59*86400000};
}
export function summarizeSales(rows){
 const paid=rows.filter(isPaid);
 const daily={};let revenue=0,refunds=0,subtotal=0,tax=0;
for(const o of paid){const n=money(o.currentTotalPriceSet.shopMoney);revenue+=n;subtotal+=money(o.currentSubtotalPriceSet.shopMoney);tax+=money(o.currentTotalTaxSet.shopMoney);refunds+=money(o.totalRefundedSet.shopMoney);const day=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Toronto",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(o.createdAt));daily[day]=(daily[day]||0)+n;}
 return {revenue,subtotal,tax,refunds,orders:paid.length,average:paid.length?Math.round(revenue/paid.length):0,pending:paid.filter(o=>!["FULFILLED","FULFILLMENT_NOT_REQUIRED"].includes(o.displayFulfillmentStatus)).length,daily:Object.entries(daily).sort()};
}
function isPaid(o){
 return !o.test&&!o.cancelledAt&&!o.tags?.includes("FULFILLMENT-TEST")&&!o.tags?.includes("DO-NOT-SHIP")&&["PAID","PARTIALLY_REFUNDED","REFUNDED"].includes(o.displayFinancialStatus);
}
async function inventory(env){
 const rows=await paginate(async after=>(await shop(env,`query($after:String){productVariants(first:100,after:$after){pageInfo{hasNextPage endCursor} nodes{id title sku inventoryQuantity inventoryItem{tracked inventoryLevels(first:50){pageInfo{hasNextPage} nodes{location{name} quantities(names:["available","committed"]){name quantity}}}} product{title status}}}}`,{after})).productVariants);
 return summarizeInventory(rows);
}
export function summarizeInventory(rows){
 return rows.filter(v=>/^R36S (Lite|Standard|Dual RAM) Edition$/.test(v.product.title)&&["ACTIVE","DRAFT"].includes(v.product.status)).map(v=>{
 const levels=v.inventoryItem.inventoryLevels;if(levels?.pageInfo?.hasNextPage)throw Error("Inventory location pagination required");
 const q=(name,state)=>{if(!v.inventoryItem.tracked)return null;const matches=levels?.nodes.filter(x=>x.location.name===name)||[];return matches.length?matches.reduce((sum,x)=>{const value=x.quantities.find(y=>y.name===state)?.quantity;if(!Number.isInteger(value))throw Error("Missing inventory quantity");return sum+value;},0):null;};
 return {id:v.id,stockState:v.inventoryItem.tracked ? null : "Untracked",name:v.product.title+" / "+v.title,sku:v.sku,status:v.product.status,local:q("Shop location","available"),supplier:q("dsers-fulfillment-service","available"),committed:q("dsers-fulfillment-service","committed")};
 });
}
export async function traffic(env,range){
 if(!env.CF_ANALYTICS_TOKEN?.trim()||!env.CF_ZONE_ID)throw Error("Cloudflare not configured");
 const url="https://api.cloudflare.com/client/v4/graphql";
 const headers={Authorization:"Bearer "+env.CF_ANALYTICS_TOKEN.trim()};
 const zone=env.CF_ZONE_ID;
 const settings=await gql(url,headers,`query($zone: string){viewer{zones(filter:{zoneTag:$zone}){settings{httpRequestsAdaptiveGroups{enabled maxDuration notOlderThan}}}}}`,{zone});
 const limits=settings.viewer.zones[0]?.settings?.httpRequestsAdaptiveGroups;
 if(!limits?.enabled||!(limits.maxDuration>0)||!(limits.notOlderThan>0))throw Error("Zone unavailable");
 const end=new Date(range.end).getTime();
 const requested=new Date(range.start).getTime();
 const start=Math.min(end,Math.max(requested,Date.now()-limits.notOlderThan*1000+10000,end-limits.maxDuration*1000));
 const coverage={start:new Date(start).toISOString(),end:range.end,partial:start>requested};
 if(start===end)return {...coverage,requests:null,visits:null};
 const d=await gql(url,headers,`query($zone: string,$start: Time,$end: Time){viewer{zones(filter:{zoneTag:$zone}){httpRequestsAdaptiveGroups(limit:1,filter:{datetime_geq:$start,datetime_lt:$end,clientRequestHTTPHost:"shoppocketretro.com",requestSource:"eyeball"}){count sum{visits}}}}}`,{zone,start:coverage.start,end:coverage.end});
 const groups=d.viewer.zones[0]?.httpRequestsAdaptiveGroups;
 if(!Array.isArray(groups))throw Error("Zone unavailable");
 if(!groups.length)return {...coverage,requests:0,visits:0};
 const {count,sum}=groups[0];
 if(!Number.isFinite(count)||count<0||!Number.isFinite(sum?.visits)||sum.visits<0)throw Error("Zone unavailable");
 return {...coverage,requests:count,visits:sum.visits};
}
function previousPeriod(period, range, today) {
 const start = range.start.slice(0,10);
 const previousEnd = new Date(Date.parse(start) - 86400000).toISOString().slice(0,10);
 const previousStart = period === "year" ? (Number(start.slice(0,4))-1)+"-01-01" :
  period === "month" ? monthStart(start,-1) :
  period === "week" ? new Date(Date.parse(start)-7*86400000).toISOString().slice(0,10) : previousEnd;
 return { start: previousStart, end: previousEnd, currentStart: start, today };
}

async function shopifyPerformance(env, start, end) {
 await shopifyToken(env);
 // Leave headroom at the rolling default order-access boundary.
 if (!tokenCache?.scopes.has("read_all_orders") && Date.parse(start) < Date.now()-59*86400000) {
  throw Error("Shopify history unavailable");
 }
 const rows = await paginate(async after => (await shop(env,`query($after:String,$q:String!){
  orders(first:25,after:$after,query:$q){pageInfo{hasNextPage endCursor}
  nodes{name createdAt cancelledAt test tags displayFinancialStatus
   lineItems(first:30){pageInfo{hasNextPage} nodes{sku title currentQuantity priceAfterAllDiscountsBeforeTaxesSet{shopMoney{amount currencyCode}}}}
  }}}
 `,{after,q:"created_at:>='"+start+"' created_at:<'"+end+"' test:false"})).orders);
 return rows.filter(isPaid).flatMap(order => {
  if (order.lineItems.pageInfo.hasNextPage) throw Error("Shopify line item limit");
  return order.lineItems.nodes.filter(item => item.currentQuantity > 0).map(item => ({
   sku:item.sku?.trim().toUpperCase(),name:item.title,quantity:item.currentQuantity,
   cents:money(item.priceAfterAllDiscountsBeforeTaxesSet.shopMoney),day:torontoDay(order.createdAt),reference:order.name
  }));
 });
}

async function financeOverview(env, period, range) {
 const today = torontoDay(range.end);
 const dates = previousPeriod(period,range,today);
 const month = monthStart(today);
 const start = [dates.start,month,quarterStart(today,-4)].sort()[0];
 const active = activeLedger(env.FINANCE,start,today);
 const getShopify = (day,end) => shopifyPerformance(env,torontoMidnight(day),end).catch(() => null);
 const [rows, recent, previous] = await Promise.all([
  active,
  getShopify([month,dates.currentStart].sort()[0],range.end),
  getShopify(dates.start,range.start)
 ]);
 // A long selected period can exceed Shopify history even when the current month is available.
 const monthReport = recent === null && dates.currentStart < month ?
  await getShopify(month,range.end) : recent;
 const target = rows.find(row => row.kind === "target" && row.day === month);
 return {
  current:financialReport(rows,recent,dates.currentStart,today),
  previous:{...financialReport(rows,previous,dates.start,dates.end),start:dates.start,end:dates.end},
  target:{ cents:target?.cents ?? null, actual:financialReport(rows,monthReport,month,today).revenue, month },
  tax:taxReport(rows,today)
 };
}

async function exportReport(env, url) {
 const period = url.searchParams.get("period") || "month";
 const kind = url.searchParams.get("kind");
 if (!["today","week","month","year"].includes(period) || !["sales","expenses","summary"].includes(kind)) {
  return json({ error:"Invalid export selection." },400);
 }
 const range = dateRange(period);
 const start = range.start.slice(0,10);
 const end = torontoDay(range.end);
 try {
  const rows = await activeLedger(env.FINANCE,start,end);
  let csv;
  if (kind === "expenses") {
   csv = [["date","reference","category","amount_cad_cents"],
    ...rows.filter(row => row.kind==="expense").map(row => [row.day,row.reference,row.payload.category,row.cents])];
  } else {
   const shopifyLines = await shopifyPerformance(env,range.start,range.end).catch(() => null);
   if (kind === "sales") {
    if (!shopifyLines) return json({ error:"Shopify coverage is incomplete for the selected sales export. Select a shorter reporting period." },503);
    csv = [["date","channel","reference","sku","units","merchandise_cad_cents"],
     ...rows.filter(row => row.kind==="sale").flatMap(row => row.payload.items.map(item =>
      [row.day,row.scope,row.reference,item.sku,item.quantity,item.cents])),
     ...shopifyLines.map(item => [item.day,"shopify",item.reference,item.sku,item.quantity,item.cents])];
   } else {
    const f = financialReport(rows,shopifyLines,start,end);
    csv = [["start","end","shopify_coverage","revenue_cad_cents","manual_revenue_cad_cents","cogs_cad_cents",
     "gross_profit_cad_cents","recorded_direct_costs_cad_cents","contribution_profit_cad_cents",
     "recorded_expenses_cad_cents","profit_after_expenses_cad_cents","missing_cost_units"],
     [start,end,shopifyLines ? "complete" : "unavailable",f.revenue,f.manualRevenue,f.cogs,f.grossProfit,
      f.directCosts,f.contributionProfit,f.expenses,f.recordedProfit,f.unknownCostUnits]];
   }
  }
  return new Response(writeCsv(csv),{ headers:{
   "Content-Type":"text/csv; charset=utf-8","Content-Disposition":'attachment; filename="'+kind+'-'+period+'.csv"',
   "Cache-Control":"no-store","X-Content-Type-Options":"nosniff"
  } });
 } catch {
  console.warn("EXPORT_UNAVAILABLE","report");
  return json({ error:"Export data unavailable." },503);
 }
}

export default {async fetch(req,env){
 if(!await authorized(req,env))return json({error:"Unauthorized"},403);
 const url=new URL(req.url);
 if(["/api/imports","/api/imports/preview","/api/imports/commit"].includes(url.pathname)){
  return importApi(req,env.FINANCE,env.ACCESS_EMAIL,url.pathname,()=>shopifyReferences(env),json);
 }
 if(["/api/procurement","/api/procurement/receive","/api/procurement/reverse"].includes(url.pathname)){
  return procurementApi(req,env.FINANCE,env.ACCESS_EMAIL,url.pathname,json);
 }
 if(["/api/ledger","/api/ledger/reverse"].includes(url.pathname))return financeApi(req,env.FINANCE,env.ACCESS_EMAIL,url.pathname);
 if(req.method!=="GET")return json({error:"Method not allowed"},405);
 if(url.pathname==="/api/restock-demand"){
  const data=await restockDemand(env);
  return data ? json(data) : json({error:"Restock demand unavailable"},503);
 }
 if(url.pathname==="/api/export")return exportReport(env,url);
 if(url.pathname==="/api/overview"){
 const period=url.searchParams.get("period")||"today";if(!["today","week","month","year"].includes(period))return json({error:"Invalid period"},400);
 const range=dateRange(period);const results=await Promise.allSettled([sales(env,range),inventory(env),traffic(env,range),financeOverview(env,period,range)]);
 const data={range,updatedAt:new Date().toISOString()};
 ["sales","inventory","traffic","finance"].forEach((k,i)=>{
 const result=results[i];
 if(result.status==="fulfilled"){data[k]={status:"ready",data:result.value};return;}
 const message=result.reason?.message||"";
 const code=/^(transport_timeout|transport_failure|upstream_http_[0-9]{3}|shopify_auth_http_[0-9]{3}_(?:unknown|app_not_installed|invalid_client|invalid_grant|invalid_request|unauthorized_client|unsupported_grant_type|invalid_scope)|upstream_graphql_error|Shopify not configured|Invalid Shopify token response|Unexpected Shopify permissions|Cloudflare not configured|Zone unavailable)$/.test(message)?message:"processing_error";
 console.warn("SOURCE_UNAVAILABLE",k,code);
 data[k]={status:"unavailable"};
 });
 if(data.inventory.status==="ready" && env.FINANCE){
  try { data.inventory.data=inventoryValuation(await procurementRows(env.FINANCE,true),data.inventory.data); }
  catch { console.warn("PROCUREMENT_UNAVAILABLE","valuation"); }
 }
 return json(data);
 }
 if(url.pathname.startsWith("/api/"))return json({error:"Not found"},404);
 const res=await env.ASSETS.fetch(req);const headers=new Headers(res.headers);headers.set("Cache-Control","no-store");headers.set("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'");headers.set("X-Content-Type-Options","nosniff");return new Response(res.body,{status:res.status,headers});
}};
