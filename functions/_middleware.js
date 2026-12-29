import { storefrontMetadata } from "./_storefront-seo.js";
import { shopifyStorefrontEnabled } from "./_commerce-mode.js";

const storefrontPages = new Set([
  "/", "/index.html", "/consoles", "/accessories", "/gaming-bundles", "/gallery", "/checkout",
  "/reviews", "/faq", "/shipping-returns", "/contact", "/about"
]);

// Right after a release, Cloudflare can answer for a new file with the homepage because the file
// has not reached that location yet. Saved copies of that answer would break the page for a day.
async function storefrontAsset({ env, request, next }, url) {
  const missing = response => !response.ok || /text\/html/.test(response.headers.get("Content-Type") || "");
  let asset = await next();
  for (let attempt = 1; missing(asset) && env.ASSETS && attempt <= 4; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 250 * attempt));
    asset = await env.ASSETS.fetch(new Request(url, request));
  }
  return missing(asset) ? new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } }) : asset;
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
  // Versioned scripts and styles change URL when they change, so browsers can keep them.
  if (request.method === "GET" && pathname.startsWith("/shopify-stage/") && url.searchParams.has("v")) {
    const asset = await storefrontAsset(context, url);
    if (!asset.ok) return asset;
    const headers = new Headers(asset.headers);
    headers.set("Cache-Control", "public, max-age=86400");
    return new Response(asset.body, { status: asset.status, headers });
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
