const shopPattern = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/;
const productionShop = "3hny9f-0h.myshopify.com";
const scopes = ["read_products", "read_inventory", "read_locations"];
let cache;

class DiagnosticFailure extends Error {
  constructor(code) { super(code); this.code = code; }
}

function failure(code) {
  return { code };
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
  const response = await fetcher(`https://${state.shop}/admin/oauth/access_token`, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(8000),
    body: new URLSearchParams({ grant_type: "client_credentials", client_id: state.id, client_secret: state.secret }),
  });
  if (!response.ok) {
    throw new DiagnosticFailure(response.status >= 400 && response.status < 500 && response.status !== 429
      ? "credentials_exchange_rejected" : "api_error");
  }
  const body = await response.json();
  if (!validScopes(String(body?.scope || "").split(",").map(scope => scope.trim()))) {
    throw new DiagnosticFailure("unexpected_scopes");
  }
  if (typeof body.access_token !== "string" || !body.access_token ||
      !Number.isSafeInteger(body.expires_in) || body.expires_in <= 0) {
    throw new DiagnosticFailure("api_error");
  }
  const lifetime = body.expires_in * 1000;
  const refreshAt = started + lifetime - Math.min(60_000, lifetime / 10);
  if (clock() >= refreshAt) throw new DiagnosticFailure("api_error");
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
      const response = await fetcher(`https://${shop}/admin/api/2026-10/graphql.json`, {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(8000),
        headers: { "X-Shopify-Access-Token": token, "Content-Type": "application/json" },
        body: JSON.stringify({ query, variables }),
      });
      const body = response.ok ? await response.json() : null;
      const errors = Array.isArray(body?.errors) ? body.errors : [];
      if (response.status === 401 || errors.some(error => error?.extensions?.code === "UNAUTHENTICATED")) {
        if (client && state.token?.value === token) state.token = null;
        continue;
      }
      if (response.status === 403 || errors.some(error => error?.extensions?.code === "ACCESS_DENIED")) {
        return failure("graphql_authentication_failed");
      }
      if (!response.ok || errors.length || !body?.data?.shop) return failure("api_error");
      const data = body.data;
      if (data.shop.myshopifyDomain !== shop) return failure("store_identity_mismatch");
      const development = data.shop.plan?.partnerDevelopment;
      if (development === true) return failure("development_store_rejected");
      if (development !== false) return failure("api_error");
      const granted = data.currentAppInstallation?.accessScopes;
      if (!Array.isArray(granted) || !validScopes(granted.map(scope => scope?.handle))) return failure("unexpected_scopes");
      return { data };
    }
    return failure("graphql_authentication_failed");
  } catch (error) {
    return failure(error instanceof DiagnosticFailure ? error.code : "api_error");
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
  return result.data ? { status: "production_installation_verified", domain } : { code: result.code, domain };
}
