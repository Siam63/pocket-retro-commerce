const shopPattern = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/;
const scopes = ["read_products", "read_inventory", "read_locations"];
let cache;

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
  if (!response.ok) throw new Error("restock_shopify_oauth");
  const body = await response.json();
  if (typeof body.access_token !== "string" || !body.access_token ||
      !Number.isSafeInteger(body.expires_in) || body.expires_in <= 0 ||
      !validScopes(String(body.scope || "").split(",").map(scope => scope.trim()))) {
    throw new Error("restock_shopify_credentials");
  }
  const lifetime = body.expires_in * 1000;
  const refreshAt = started + lifetime - Math.min(60_000, lifetime / 10);
  if (clock() >= refreshAt) throw new Error("restock_shopify_expired");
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

export async function restockAdminQuery(env, query, variables, { fetcher = fetch, clock = Date.now } = {}) {
  const shop = restockShop(env);
  if (!shop || !hasRestockShopifyCredentials(env)) return null;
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
      if (response.status === 401 || body?.errors?.some(error => error.extensions?.code === "UNAUTHENTICATED")) {
        if (client && state.token?.value === token) state.token = null;
        continue;
      }
      if (!response.ok || body.errors?.length || body.data?.shop?.myshopifyDomain !== shop || body.data.shop.plan?.partnerDevelopment !== false ||
          !validScopes((body.data.currentAppInstallation?.accessScopes || []).map(scope => scope.handle))) return null;
      return body.data;
    }
  } catch {
    return null;
  }
  return null;
}
