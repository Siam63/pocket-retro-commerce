const endpoint = "https://shoppocketretro.com/api/restock/aggregate";
const count = value => Number.isSafeInteger(value) && value >= 0;
const totals = ["customers", "subscriptions", "units", "queued", "sent", "failed"];

export async function restockDemand(env, fetcher = fetch) {
  if (typeof env.RESTOCK_AGGREGATE_KEY !== "string" || env.RESTOCK_AGGREGATE_KEY.length < 32) return null;
  try {
    const response = await fetcher(endpoint, {
      headers: { Authorization: "Bearer " + env.RESTOCK_AGGREGATE_KEY, Accept: "application/json" },
      redirect: "manual", signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (data.currency !== "CAD" || totals.some(key => !count(data[key])) ||
        !(data.potentialCents === null || count(data.potentialCents)) ||
        !Array.isArray(data.byVariant) || data.byVariant.length > 18) return null;
    const byVariant = [];
    for (const row of data.byVariant) {
      if (!/^PR-R36S-(?:LITE|STD|DUAL)-[A-Z]+$/.test(row.sku || "") ||
          !count(row.subscriptions) || !count(row.units) ||
          !(row.potentialCents === null || count(row.potentialCents))) return null;
      byVariant.push({ sku: row.sku, subscriptions: row.subscriptions, units: row.units, potentialCents: row.potentialCents });
    }
    return { ...Object.fromEntries(totals.map(key => [key, data[key]])),
      potentialCents: data.potentialCents, byVariant, currency: "CAD", conversions: null };
  } catch { return null; }
}
