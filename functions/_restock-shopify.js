const shopPattern = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/;
const productionShop = "3hny9f-0h.myshopify.com";
const scopes = ["read_products", "read_inventory", "read_locations"];
let cache;

class DiagnosticFailure extends Error {
  constructor(code, stage, httpStatus) {
    super(code);
    this.diagnostic = { code, stage, ...(Number.isInteger(httpStatus) ? { httpStatus } : {}) };
  }
}

function failure(code, stage = "configuration", httpStatus) {
  return new DiagnosticFailure(code, stage, httpStatus).diagnostic;
}

async function requestShopify(stage, fetcher, url, options) {
  try {
    // Cloudflare's pinned compatibility date does not support redirect: "error".
    // Manual mode keeps credentials on the intended host and preserves the HTTP status.
    return await fetcher(url, { ...options, redirect: "manual", signal: AbortSignal.timeout(8000) });
  } catch {
    throw new DiagnosticFailure(stage + "_network_failure", stage);
  }
}

async function readJSON(stage, response) {
  try {
    return await response.json();
  } catch (error) {
    const code = error instanceof SyntaxError ? "_json_invalid" : "_network_failure";
    throw new DiagnosticFailure(stage + code, stage, response.status);
  }
}

function validScopes(values) {
  const granted = new Set(values.filter(Boolean));
  return granted.size === scopes.length && scopes.every(scope => granted.has(scope));
}

export function restockShop(env) {
  const shop = env.RESTOCK_PRODUCTION_SHOP;
  return shopPattern.test(shop || "") && shop === env.SHOPIFY_STORE_DOMAIN ? shop : null;
}

export function hasRestockShopifyCredentials(env) {
  if (env.RESTOCK_SHOPIFY_CLIENT_ID || env.RESTOCK_SHOPIFY_CLIENT_SECRET) {
    return Boolean(env.RESTOCK_SHOPIFY_CLIENT_ID && env.RESTOCK_SHOPIFY_CLIENT_SECRET);
  }
  return Boolean(env.RESTOCK_ADMIN_READ_TOKEN);
}

async function exchange(state, fetcher, clock) {
  const started = clock();
  const response = await requestShopify("oauth", fetcher, `https://${state.shop}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({ grant_type: "client_credentials", client_id: state.id, client_secret: state.secret }),
  });
  if (!response.ok) {
    const rejected = [400, 401, 403].includes(response.status);
    throw new DiagnosticFailure(rejected ? "credentials_exchange_rejected" : "oauth_http_failure", "oauth", response.status);
  }
  const body = await readJSON("oauth", response);
  const lifetime = body?.expires_in * 1000;
  const refreshAt = started + lifetime - Math.min(60_000, lifetime / 10);
  if (typeof body?.access_token !== "string" || !/^[!-~]+$/.test(body.access_token) ||
      !Number.isSafeInteger(body.expires_in) || !Number.isSafeInteger(lifetime) ||
      body.expires_in <= 0 || clock() >= refreshAt) {
    throw new DiagnosticFailure("oauth_token_invalid", "oauth", response.status);
  }
  if (typeof body.scope !== "string" || !validScopes(body.scope.split(",").map(scope => scope.trim()))) {
    throw new DiagnosticFailure("unexpected_scopes", "oauth", response.status);
  }
  return { value: body.access_token, refreshAt };
}

async function clientToken(state, fetcher, clock) {
  if (state.token && state.token.refreshAt > clock()) return state.token.value;
  if (!state.pending) {
    state.pending = exchange(state, fetcher, clock).then(token => {
      state.token = token;
      return token.value;
    }).finally(() => { state.pending = null; });
  }
  return state.pending;
}

async function queryResult(env, shop, query, variables, { fetcher = fetch, clock = Date.now } = {}) {
  if (!hasRestockShopifyCredentials(env)) return failure("missing_credentials");
  if (!shop) return failure("shop_domain_mismatch");
  const id = env.RESTOCK_SHOPIFY_CLIENT_ID, secret = env.RESTOCK_SHOPIFY_CLIENT_SECRET;
  const client = Boolean(id && secret);
  if (client && (!cache || cache.shop !== shop || cache.id !== id || cache.secret !== secret)) {
    cache = { shop, id, secret, token: null, pending: null };
  }
  const state = cache;
  try {
    for (let attempt = 0; attempt < (client ? 2 : 1); attempt++) {
      const token = client ? await clientToken(state, fetcher, clock) : env.RESTOCK_ADMIN_READ_TOKEN;
      const response = await requestShopify("graphql", fetcher, `https://${shop}/admin/api/2026-10/graphql.json`, {
        method: "POST",
        headers: { "X-Shopify-Access-Token": token, "Content-Type": "application/json" },
        body: JSON.stringify({ query, variables }),
      });
      const diagnose = code => failure(code, "graphql", response.status);
      const body = response.ok ? await readJSON("graphql", response) : null;
      const errors = Array.isArray(body?.errors) ? body.errors : [];
      if (response.status === 401 || errors.some(error => error?.extensions?.code === "UNAUTHENTICATED")) {
        if (client && state.token?.value === token) state.token = null;
        if (client && attempt === 0) continue;
        return diagnose("graphql_authentication_failed");
      }
      if (response.status === 403 || errors.some(error => error?.extensions?.code === "ACCESS_DENIED")) {
        return diagnose("graphql_authentication_failed");
      }
      if (!response.ok) return diagnose("graphql_http_failure");
      if (errors.length || !body || typeof body !== "object" || Array.isArray(body) ||
          (Object.hasOwn(body, "errors") && !Array.isArray(body.errors))) {
        return diagnose("graphql_query_error");
      }
      const data = body.data;
      const domain = data?.shop?.myshopifyDomain;
      if (typeof domain !== "string" || !shopPattern.test(domain)) return diagnose("shop_identity_missing");
      if (domain !== shop) return diagnose("store_identity_mismatch");
      const development = data.shop.plan?.partnerDevelopment;
      if (development === true) return diagnose("development_store_rejected");
      if (development !== false) return diagnose("development_indicator_invalid");
      const granted = data.currentAppInstallation?.accessScopes;
      if (!Array.isArray(granted) || !validScopes(granted.map(scope => scope?.handle))) return diagnose("unexpected_scopes");
      return { data };
    }
  } catch (error) {
    return error instanceof DiagnosticFailure ? error.diagnostic : failure("internal_error", "internal");
  }
}

export async function restockAdminQuery(env, query, variables, options) {
  const result = await queryResult(env, restockShop(env), query, variables, options);
  return result.data || null;
}

// Preview checkout can deliberately target a development shop. Only this read-only
// identity check can use the pinned production shop independently of that setting.
export async function restockShopifyStatus(request, env, options) {
  const storefront = env.SHOPIFY_STORE_DOMAIN;
  const configured = env.RESTOCK_PRODUCTION_SHOP;
  const preview = env.CF_PAGES === "1" && env.CF_PAGES_BRANCH && env.CF_PAGES_BRANCH !== "main" &&
    /^[a-z0-9-]+\.pocket-retro-commerce\.pages\.dev$/.test(new URL(request.url).hostname);
  const separate = Boolean(preview && configured === productionShop &&
    shopPattern.test(storefront || "") && storefront !== configured);
  const domain = separate ? "preview_store_differs" : restockShop(env) ? "matches" : "mismatch";
  const result = await queryResult(env, separate ? productionShop : restockShop(env), `query RestockInstallationStatus {
    shop { myshopifyDomain plan { partnerDevelopment } }
    currentAppInstallation { accessScopes { handle } }
  }`, {}, options);
  return result.data ? { status: "production_installation_verified", domain } : { ...result, domain };
}
