import {emitKeypressEvents,createInterface} from "node:readline";
import {pathToFileURL} from "node:url";

const shop = "pocket-retro-preview.myshopify.com";
const apiVersion = "2026-10";
const expectedApp = "Pocket Retro CAPI";
const destination = "https://feature-meta-pixel-capi.pocket-retro-commerce.pages.dev/api/meta/shopify-paid";
const base = "https://" + shop;

const installationQuery = `query VerifyCapiInstallation {
  shop { myshopifyDomain }
  currentAppInstallation { app { title } accessScopes { handle } }
}`;

const subscriptionQuery = `query VerifyCapiSubscriptions($after: String) {
  webhookSubscriptions(first: 50, after: $after, topics: [ORDERS_PAID]) {
    nodes { uri }
    pageInfo { hasNextPage endCursor }
  }
}`;

class VerificationError extends Error {}

async function requestJSON(fetcher,url,options,operation) {
  let response;
  try {
    response=await fetcher(url,{...options,redirect:"manual",signal:AbortSignal.timeout(10000)});
  } catch {
    throw new VerificationError(operation+" did not receive an HTTPS response.");
  }
  if (!response.ok) {
    if (response.body) await response.body.cancel().catch(()=>{});
    throw new VerificationError(operation+" returned HTTP "+response.status+".");
  }
  try { return await response.json(); }
  catch { throw new VerificationError(operation+" returned invalid JSON."); }
}

export async function verifyShopifyInstallation({clientId,clientSecret},fetcher=globalThis.fetch) {
  if (![clientId,clientSecret].every(value=>typeof value==="string" && /^[!-~]{8,512}$/.test(value)))
    throw new VerificationError("The Client ID and client secret must be entered without whitespace.");
  const exchange=await requestJSON(fetcher,base+"/admin/oauth/access_token",{
    method:"POST",body:new URLSearchParams({grant_type:"client_credentials",client_id:clientId,client_secret:clientSecret}),
  },"Shopify token exchange");
  if (typeof exchange?.access_token!=="string" || !/^[!-~]{8,2048}$/.test(exchange.access_token) ||
      !Number.isInteger(exchange.expires_in) || exchange.expires_in<1 || exchange.expires_in>86400)
    throw new VerificationError("Shopify did not return a valid temporary Admin API token.");

  async function admin(query,variables,operation) {
    const result=await requestJSON(fetcher,base+"/admin/api/"+apiVersion+"/graphql.json",{
      method:"POST",headers:{"content-type":"application/json","x-shopify-access-token":exchange.access_token},
      body:JSON.stringify({query,variables}),
    },operation);
    if (!result?.data || result.errors?.length) throw new VerificationError(operation+" was rejected by Shopify.");
    return result.data;
  }
  const details=await admin(installationQuery,{},"Shopify installation verification");
  if (details.shop?.myshopifyDomain!==shop) throw new VerificationError("Shopify returned a different store.");
  const installation=details.currentAppInstallation;
  if (installation?.app?.title!==expectedApp) throw new VerificationError("The installed app is not Pocket Retro CAPI.");
  const scopes=(installation.accessScopes || []).map(scope=>scope?.handle)
    .filter(handle=>typeof handle==="string" && /^[a-z0-9_]{1,80}$/.test(handle)).sort();
  const tokenScopes=typeof exchange.scope==="string" ? exchange.scope.split(",").map(scope=>scope.trim()) : [];
  if (!scopes.includes("read_orders") || !tokenScopes.includes("read_orders"))
    throw new VerificationError("The app installation or temporary token is missing read_orders.");

  let exact=0,elsewhere=0,cursor=null;
  const seen=new Set();
  for (;;) {
    const result=await admin(subscriptionQuery,{after:cursor},"Shopify paid-order subscription lookup");
    const connection=result.webhookSubscriptions;
    if (!Array.isArray(connection?.nodes) || typeof connection.pageInfo?.hasNextPage!=="boolean")
      throw new VerificationError("Shopify returned an incomplete subscription listing.");
    for (const subscription of connection.nodes) {
      if (subscription?.uri===destination) exact++;
      else elsewhere++;
    }
    if (!connection.pageInfo.hasNextPage) break;
    cursor=connection.pageInfo.endCursor;
    if (!cursor || seen.has(cursor) || seen.size>=19)
      throw new VerificationError("Shopify subscription pagination could not be completed safely.");
    seen.add(cursor);
  }
  return {shop,app:expectedApp,apiVersion,scopes,expiresIn:exchange.expires_in,
    subscriptions:{exact,elsewhere},destination};
}

function readSecret() {
  const input=process.stdin;
  emitKeypressEvents(input);
  process.stdout.write("Shopify client secret (hidden): ");
  return new Promise((resolve,reject)=>{
    const wasRaw=input.isRaw;
    let value="";
    function finish(error) {
      input.off("keypress",key);
      input.setRawMode(wasRaw);
      input.pause();
      process.stdout.write("\n");
      if (error) reject(error);
      else resolve(value);
    }
    function key(character, event) {
      if (event?.ctrl && ["c","d"].includes(event.name)) return finish(new VerificationError("Verification cancelled."));
      if (["return","enter"].includes(event?.name)) return finish();
      if (event?.name==="backspace") value=value.slice(0,-1);
      else if (!event?.ctrl && !event?.meta && typeof character==="string" && /^[!-~]+$/.test(character)) {
        if (value.length+character.length>512) return finish(new VerificationError("The secret exceeds the supported length."));
        value+=character;
      }
    }
    input.setRawMode(true);
    input.on("keypress",key);
    input.resume();
  });
}

async function main() {
  if (process.argv.length!==2 || !process.stdin.isTTY || !process.stdout.isTTY)
    throw new VerificationError("Run without arguments in an interactive terminal. Do not pass secrets on the command line.");
  const prompt=createInterface({input:process.stdin,output:process.stdout,terminal:true});
  let clientId;
  try { clientId=await new Promise(resolve=>prompt.question("Shopify Client ID: ",resolve)); }
  finally { prompt.close(); }
  const clientSecret=await readSecret();
  const result=await verifyShopifyInstallation({clientId:clientId.trim(),clientSecret});
  console.log(JSON.stringify(result,null,2));
  console.log("The temporary token was used in memory and was not printed or saved.");
  console.log("Only app-owned subscriptions are listed. Check Shopify Admin notifications separately for merchant-created webhooks.");
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  main().catch(error=>{
    console.error(error instanceof VerificationError ? error.message : "Verification could not be completed.");
    process.exitCode=1;
  });
}
