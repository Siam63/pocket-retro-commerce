import { shopifyStorefrontEnabled } from "./_commerce-mode.js";

const storefrontPages = new Set([
  "/", "/index.html", "/consoles", "/accessories", "/gallery", "/checkout",
  "/reviews", "/faq", "/shipping-returns", "/contact", "/about"
]);

export async function onRequest(context) {
  const { env, request } = context;
  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/$/, "") || "/";
  const enabled = shopifyStorefrontEnabled(env);
  if (!enabled && (pathname === "/shopify-stage" || pathname.startsWith("/shopify-stage/"))) {
    return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  if (!["GET", "HEAD"].includes(request.method) || !storefrontPages.has(pathname) || (!enabled && pathname === "/")) {
    return context.next();
  }
  url.pathname = enabled ? "/shopify-stage/" : "/";
  url.search = "";
  const response = await env.ASSETS.fetch(new Request(url, request));
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "no-store");
  return new Response(response.body, { status: response.status, headers });
}
