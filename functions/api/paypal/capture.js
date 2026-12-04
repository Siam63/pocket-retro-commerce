// Historical orders remain in D1. New orders and payments go through Shopify.
export function onRequestPost() {
  return Response.json({ error: "Legacy checkout has closed. Contact Pocket Retro about an existing order." }, {
    status: 410,
    headers: { "cache-control": "no-store" },
  });
}
