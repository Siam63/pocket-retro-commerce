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

const createSubscription = `mutation CreateCapiPaidWebhook($subscription: WebhookSubscriptionInput!) {
  webhookSubscriptionCreate(topic: ORDERS_PAID, webhookSubscription: $subscription) {
    webhookSubscription { uri }
    userErrors { field message }
  }
}`;

const safeCodes = new Set(["ACCESS_DENIED","FORBIDDEN","UNAUTHORIZED","THROTTLED",
  "INTERNAL_SERVER_ERROR","INTERNAL_ERROR","BAD_USER_INPUT","GRAPHQL_VALIDATION_FAILED","INVALID",
  "RESOURCE_NOT_FOUND","NOT_FOUND","APP_NOT_INSTALLED","PROTECTED_CUSTOMER_DATA_REQUIRED"]);
const safeFields = new Set(["webhookSubscriptionCreate","webhookSubscription","topic","uri","callbackUrl",
  "format","includeFields","filter","metafieldNamespaces","shop","currentAppInstallation","webhookSubscriptions"]);

class VerificationError extends Error {
  constructor(message,diagnostic) {
    super(message);
    this.diagnostic=diagnostic;
  }
}

function safeMessage(value) {
  // Never echo an upstream message. Allowlist a useful explanation of known
  // Shopify errors, as URI, token, customer data or input can be echoed.
  if (typeof value!=="string") return undefined;
  if (/protected customer data|protected data|level\s*[12]\b/i.test(value))
    return "Shopify requires or denied protected customer data access.";
  if (/read_orders|access denied|permission|not authorized|access scope|unauthorized|forbidden|app .{0,40}not approved/i.test(value))
    return "Shopify denied access. Verify read_orders and the app's protected data approval.";
  if (/already (?:exists|taken|registered|subscribed)|duplicate/i.test(value))
    return "Shopify reports an existing or duplicate subscription.";
  if (/throttl|rate limit/i.test(value)) return "Shopify rate-limited the request.";
  if (/\buri\b|callback|endpoint|https|\burl\b/i.test(value)) return "Shopify rejected the webhook destination.";
  if (/topic|orders_paid|orders\/paid/i.test(value)) return "Shopify rejected the webhook topic.";
  if (/format|json/i.test(value)) return "Shopify rejected the webhook format or input.";
  return "Shopify supplied an error message that was withheld because it could contain private data.";
}

function errorDetails(errors,source) {
  if (!Array.isArray(errors)) return [];
  return errors.slice(0,10).map(error=>{
    const code=error?.extensions?.code;
    const path=error?.field ?? error?.path;
    const field=Array.isArray(path) ? path.slice(0,8).map(part=>safeFields.has(part) ? part : "[redacted]") : [];
    const message=safeMessage(error?.message);
    return {source,...(safeCodes.has(code)?{code}:{}),...(field.length?{field}:{}),...(message?{message}:{})};
  });
}

async function requestJSON(fetcher,url,options,operation) {
  let response;
  try {
    response=await fetcher(url,{...options,redirect:"manual",signal:AbortSignal.timeout(10000)});
  } catch {
    throw new VerificationError(operation+" did not receive an HTTPS response.",{httpStatus:null,code:"NO_HTTP_RESPONSE"});
  }
  const httpStatus=response.status;
  let body;
  try { body=await response.json(); }
  catch {
    throw new VerificationError(response.ok ? operation+" returned invalid JSON." : operation+" returned HTTP "+httpStatus+".",
      {httpStatus,code:response.ok ? "INVALID_RESPONSE" : "HTTP_ERROR"});
  }
  if (!response.ok)
    throw new VerificationError(operation+" returned HTTP "+httpStatus+".",
      {httpStatus,code:"HTTP_ERROR",errors:errorDetails(body?.errors,"graphql")});
  return {body,httpStatus};
}

export async function verifyShopifyInstallation({clientId,clientSecret},fetcher=globalThis.fetch,{approveRegistration}={}) {
  if (![clientId,clientSecret].every(value=>typeof value==="string" && /^[!-~]{8,512}$/.test(value)))
    throw new VerificationError("The Client ID and client secret must be entered without whitespace.");
  const {body:exchange}=await requestJSON(fetcher,base+"/admin/oauth/access_token",{
    method:"POST",body:new URLSearchParams({grant_type:"client_credentials",client_id:clientId,client_secret:clientSecret}),
  },"Shopify token exchange");
  if (typeof exchange?.access_token!=="string" || !/^[!-~]{8,2048}$/.test(exchange.access_token) ||
      !Number.isInteger(exchange.expires_in) || exchange.expires_in<1 || exchange.expires_in>86400)
    throw new VerificationError("Shopify did not return a valid temporary Admin API token.");

  async function admin(query,variables,operation,{includeStatus=false}={}) {
    const {body:result,httpStatus}=await requestJSON(fetcher,base+"/admin/api/"+apiVersion+"/graphql.json",{
      method:"POST",headers:{"content-type":"application/json","x-shopify-access-token":exchange.access_token},
      body:JSON.stringify({query,variables}),
    },operation);
    if (!result?.data || result.errors?.length) throw new VerificationError(operation+" was rejected by Shopify.",
      {httpStatus,code:"GRAPHQL_ERROR",errors:errorDetails(result?.errors,"graphql")});
    return includeStatus ? {data:result.data,httpStatus} : result.data;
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

  async function listPaidSubscriptions() {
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
    return {exact,elsewhere};
  }

  const report={shop,app:expectedApp,apiVersion,scopes,expiresIn:exchange.expires_in,
    subscriptions:await listPaidSubscriptions(),destination};
  if (!approveRegistration) return report;
  if (report.subscriptions.exact===1 && report.subscriptions.elsewhere===0) return {...report,registration:"already_present"};
  if (report.subscriptions.exact || report.subscriptions.elsewhere)
    throw new VerificationError("Existing paid-order subscriptions must be reviewed before adding another.");
  if (!await approveRegistration(report)) return {...report,registration:"declined"};

  const recheck=await listPaidSubscriptions();
  if (recheck.exact || recheck.elsewhere)
    throw new VerificationError("Subscriptions changed after the audit. No registration was attempted.");
  let registrationError;
  try {
    const result=await admin(createSubscription,{subscription:{uri:destination,format:"JSON"}},
      "Shopify webhook registration",{includeStatus:true});
    const created=result.data.webhookSubscriptionCreate;
    if (created?.userErrors?.length) {
      registrationError={httpStatus:result.httpStatus,code:"MUTATION_USER_ERRORS",errors:errorDetails(created.userErrors,"userErrors")};
    } else if (created?.webhookSubscription?.uri!==destination) {
      registrationError={httpStatus:result.httpStatus,code:"UNCONFIRMED_MUTATION_RESPONSE"};
    }
  } catch (error) {
    registrationError=error instanceof VerificationError && error.diagnostic ? error.diagnostic : {httpStatus:null,code:"UNEXPECTED_RESPONSE"};
  }
  let subscriptions;
  try { subscriptions=await listPaidSubscriptions(); }
  catch (error) {
    throw new VerificationError("Shopify registration outcome is uncertain. Run the read-only verifier before retrying.",
      {registration:registrationError,readback:error instanceof VerificationError ? error.diagnostic : undefined});
  }
  if (subscriptions.exact!==1 || subscriptions.elsewhere!==0)
    throw new VerificationError("Exactly one intended paid-order webhook could not be confirmed. Review the diagnostic and subscriptions before retrying.",
      {registration:registrationError,subscriptions});
  return {...report,subscriptions,registration:registrationError ? "verified_after_ambiguous_response" : "verified",
    ...(registrationError ? {diagnostic:registrationError} : {})};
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
  const register=process.argv.length===3 && process.argv[2]==="--register";
  if ((!register && process.argv.length!==2) || !process.stdin.isTTY || !process.stdout.isTTY)
    throw new VerificationError("Run in an interactive terminal, optionally with --register. Do not pass secrets on the command line.");
  const prompt=createInterface({input:process.stdin,output:process.stdout,terminal:true});
  let clientId;
  try { clientId=await new Promise(resolve=>prompt.question("Shopify Client ID: ",resolve)); }
  finally { prompt.close(); }
  const clientSecret=await readSecret();
  const approveRegistration=register ? async report=>{
    console.log(JSON.stringify(report,null,2));
    const confirmation=createInterface({input:process.stdin,output:process.stdout,terminal:true});
    try {
      const answer=await new Promise(resolve=>confirmation.question("After checking Shopify Admin Notifications and approving this exact Preview webhook, type REGISTER ORDERS_PAID: ",resolve));
      return answer==="REGISTER ORDERS_PAID";
    } finally { confirmation.close(); }
  } : undefined;
  const result=await verifyShopifyInstallation({clientId:clientId.trim(),clientSecret},globalThis.fetch,{approveRegistration});
  console.log(JSON.stringify(result,null,2));
  console.log("The temporary token was used in memory and was not printed or saved.");
  console.log("Only app-owned subscriptions are listed. Check Shopify Admin notifications separately for merchant-created webhooks.");
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  main().catch(error=>{
    console.error(error instanceof VerificationError ? error.message : "Verification could not be completed.");
    if (error instanceof VerificationError && error.diagnostic) console.error(JSON.stringify(error.diagnostic,null,2));
    process.exitCode=1;
  });
}
