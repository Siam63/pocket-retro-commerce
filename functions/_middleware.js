import { storefrontMetadata } from "./_storefront-seo.js";
import { shopifyStorefrontEnabled } from "./_commerce-mode.js";

const storefrontPages = new Set([
  "/", "/index.html", "/consoles", "/accessories", "/gaming-bundles", "/gallery", "/checkout",
  "/reviews", "/faq", "/shipping-returns", "/contact", "/about"
]);

// For a few minutes after a release, some locations still run the previous one. Asked for a new
// file, they can answer with the old version of it or with the homepage, and a stored copy of
// either leaves customers with a cart that never starts. Scripts and styles carry a fingerprint
// of their contents in ?v= (scripts/stamp-assets.mjs), so a wrong answer is caught here and
// never stored. The page then reloads itself (see "release recovery" in index.html).
const fingerprint = /^[0-9a-f]{12}$/;
const isPage = response => /text\/html/.test(response.headers.get("Content-Type") || "");
const notReady = () => new Response("Not ready", { status: 404, headers: { "Cache-Control": "no-store" } });

async function versionedAsset({ env, request, next }, url) {
  const wanted = url.searchParams.get("v");
  const code = /\.(js|css)$/.test(url.pathname);
  // Ask for the whole file, because a "not modified" answer has no contents to check.
  const headers = new Headers(request.headers);
  if (code) for (const name of ["If-None-Match", "If-Modified-Since", "Range"]) headers.delete(name);
  const clean = new Request(url, { headers });
  let asset = await next(clean);
  const missing = () => (!asset.ok && asset.status !== 304) || isPage(asset);
  for (let attempt = 1; missing() && env.ASSETS && attempt <= 4; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 250 * attempt));
    asset = await env.ASSETS.fetch(clean);
  }
  if (missing()) return notReady();
  if (!code) return asset;
  const body = await asset.arrayBuffer();
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", body));
  const actual = [...digest.slice(0, 6)].map(byte => byte.toString(16).padStart(2, "0")).join("");
  const exact = actual === wanted;
  if (!exact && fingerprint.test(wanted)) return notReady();
  const answer = new Headers(asset.headers);
  answer.set("Cache-Control", exact ? "public, max-age=31536000, immutable" : "no-cache");
  return new Response(body, { headers: answer });
}

export async function onRequest(context) {
  const { env, request } = context;
  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/$/, "") || "/";
  if (["GET", "HEAD"].includes(request.method) &&
      ["/", "/index.html", "/consoles"].includes(pathname) &&
      /^(standard|lite)$/i.test(url.searchParams.get("edition") || "")) {
    url.pathname = "/consoles";
    url.searchParams.delete("edition");
    url.searchParams.delete("filter");
    url.hash = "#pr-edition-shop";
    return Response.redirect(url, 301);
  }
  const enabled = shopifyStorefrontEnabled(env);
  // Catalogue-only transition: no new legacy reservations or PayPal orders.
  // Leave capture available for already-created orders and preserve admin/history.
  if (request.method === "POST" && ["/api/checkout", "/api/paypal/create"].includes(pathname)) {
    return Response.json({ error: "Online ordering is temporarily paused. Contact Pocket Retro for restock updates." }, {
      status: 503, headers: { "Cache-Control": "no-store" }
    });
  }
  if (!enabled && (pathname === "/shopify-stage" || pathname.startsWith("/shopify-stage/"))) {
    return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  if (request.method === "GET" && url.searchParams.has("v") && /\.(js|css|webp|png|jpg|svg|woff2)$/.test(pathname)) {
    return versionedAsset(context, url);
  }
  if (!["GET", "HEAD"].includes(request.method) || !storefrontPages.has(pathname)) {
    return context.next();
  }
  url.pathname = enabled ? "/shopify-stage/" : "/";
  url.search = "";
  const response = await env.ASSETS.fetch(new Request(url, request));
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "no-store");
  return storefrontMetadata(new Response(response.body, { status: response.status, headers }), pathname, enabled);
}
