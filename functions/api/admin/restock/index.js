import { requireAdmin } from "../../../_lib.js";
import { restockError, restockJSON, restockProducts } from "../../../_restock.js";
import { restockAggregate } from "../../../_restock-report.js";

function csvCell(value) {
  const text = String(value ?? "");
  return '"' + (/^[=+@\-\t\r\n]/.test(text) ? "'" : "") + text.replaceAll('"', '""') + '"';
}

export async function onRequestGet({ request, env }) {
  try { await requireAdmin(request, env); } catch { return restockError("Unauthorized", 401); }
  const params = new URL(request.url).searchParams;
  const filters = [params.get("edition") || "", params.get("colour") || "", params.get("status") || ""];
  const format = params.get("format");
  const exportCSV = format === "csv";
  const limit = exportCSV ? 1000 : 100;
  const offset = Math.min(100000, Math.max(0, Number.parseInt(params.get("offset"), 10) || 0));
  try {
    const { results } = await env.DB.prepare(`
      SELECT s.id,s.email,s.edition,s.colour,s.sku,s.market,s.status,s.quantity,s.created_at,
        s.consent_at,s.last_notification_at,s.unsubscribed_at,o.status AS delivery_status,o.attempts,o.error_code,o.updated_at AS delivery_updated_at
      FROM restock_subscriptions s LEFT JOIN restock_outbox o ON o.subscription_id=s.id
      WHERE (?='' OR s.edition=?) AND (?='' OR s.colour=?) AND (?='' OR s.status=?)
      ORDER BY s.created_at DESC,s.id LIMIT ? OFFSET ?
    `).bind(...filters.flatMap(value => [value, value]), limit + 1, offset).all();
    const rows = results.slice(0, limit);
    if (exportCSV) {
      const columns = ["id","email","edition","colour","sku","market","status","quantity","created_at","consent_at",
        "last_notification_at","unsubscribed_at","delivery_status","attempts","error_code","delivery_updated_at"];
      return new Response([columns.join(","), ...rows.map(row => columns.map(column => csvCell(row[column])).join(","))].join("\r\n"), {
        headers: { "Content-Type": "text/csv; charset=utf-8", "Cache-Control": "no-store",
          "Content-Disposition": `attachment; filename="restock-subscriptions-${offset}.csv"`,
          "X-Restock-Has-More": String(results.length > limit) },
      });
    }
    return restockJSON({ rows, hasMore: results.length > limit, products: restockProducts, ...await restockAggregate(env.DB) });
  } catch {
    return restockError("Unable to load restock data.", 503);
  }
}
