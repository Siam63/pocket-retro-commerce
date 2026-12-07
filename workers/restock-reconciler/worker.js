const endpoint = "https://shoppocketretro.com/api/restock/reconcile";
const maxSKUs = 18;

export async function runReconciliation(env, fetcher = fetch) {
  if (env.RESTOCK_SCHEDULER_ENABLED !== "true" || !env.RESTOCK_RECONCILE_KEY || env.RESTOCK_RECONCILE_KEY.length < 32) {
    return { state: "inactive" };
  }
  const request = (url, method = "GET") => fetcher(url, {
    method, headers: { Authorization: "Bearer " + env.RESTOCK_RECONCILE_KEY },
    redirect: "manual", signal: AbortSignal.timeout(method === "GET" ? 8000 : 45000),
  });
  const plan = await request(endpoint);
  if (plan.status === 409) return { state: "dispatch_disabled" };
  if (!plan.ok) throw new Error("restock_reconciliation_plan_failed");
  const { skus } = await plan.json();
  if (!Array.isArray(skus) || skus.length > maxSKUs ||
      skus.some(sku => typeof sku !== "string" || !/^PR-R36S-(?:LITE|STD|DUAL)-[A-Z]+$/.test(sku))) {
    throw new Error("restock_reconciliation_invalid_plan");
  }
  const unique = [...new Set(skus)];
  let failed = 0;
  for (let i = 0; i < unique.length; i += 3) {
    const batch = await Promise.allSettled(unique.slice(i,i+3).map(sku =>
      request(endpoint + "?" + new URLSearchParams({ sku }), "POST")));
    if (batch.some(result => result.status === "fulfilled" && result.value.status === 409)) {
      return { state: "dispatch_disabled" };
    }
    failed += batch.filter(result => result.status === "rejected" || !result.value.ok).length;
  }
  if (failed) throw new Error("restock_reconciliation_partial_failure");
  return { state: "completed", reconciled: unique.length };
}

export default {
  async scheduled(_event, env) { await runReconciliation(env); },
};
