import { matchingSecret, restockError, restockJSON, restockProducts } from "./_restock.js";

export async function restockAggregate(db) {
  const [totals, demand, deliveries] = await db.batch([
    db.prepare(`SELECT count(*) AS subscriptions, count(DISTINCT email) AS customers,
      coalesce(sum(quantity),0) AS units FROM restock_subscriptions WHERE status='active'`),
    db.prepare(`SELECT sku, count(*) AS subscriptions, sum(quantity) AS units
      FROM restock_subscriptions WHERE status='active' GROUP BY sku ORDER BY units DESC, sku`),
    db.prepare("SELECT status,count(*) AS count FROM restock_outbox GROUP BY status"),
  ]);
  const known = new Map(restockProducts.map(item => [item.sku, item]));
  const byVariant = demand.results.map(({ sku, subscriptions, units }) => {
    const item = known.get(sku);
    return { sku, subscriptions, units, edition: item?.edition, colour: item?.colour, label: item?.label,
      potentialCents: item ? item.price * units : null };
  });
  const delivery = Object.fromEntries(deliveries.results.map(row => [row.status, row.count]));
  return { ...totals.results[0], byVariant,
    potentialCents: byVariant.some(row => row.potentialCents == null) ? null : byVariant.reduce((sum, row) => sum + row.potentialCents, 0),
    queued: (delivery.queued || 0) + (delivery.sending || 0), sent: delivery.sent || 0,
    failed: (delivery.failed || 0) + (delivery.uncertain || 0), conversions: null, currency: "CAD" };
}

export async function aggregateResponse(request, env) {
  const auth = request.headers.get("Authorization");
  if (!auth?.startsWith("Bearer ") || !await matchingSecret(auth.slice(7), env.RESTOCK_AGGREGATE_KEY)) {
    return restockError("Unauthorized", 401);
  }
  try {
    return restockJSON(await restockAggregate(env.DB));
  } catch {
    return restockError("Restock demand unavailable.", 503);
  }
}
