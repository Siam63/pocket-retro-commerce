import { readRestockBody, restockError, restockJSON } from "../../_restock.js";
import { verifyInventoryEvent } from "../../_restock-engine.js";

export async function onRequestPost({ request, env }) {
  const body = await readRestockBody(request, 32768);
  const event = await verifyInventoryEvent(request, env, body);
  if (!event) return restockError("Unauthorized", 401);
  try {
    let details;
    try { details = JSON.parse(body); } catch { return restockError("Invalid inventory event."); }
    const numericId = value => /^\d{1,20}$/.test(String(value ?? "")) && (typeof value !== "number" || Number.isSafeInteger(value))
      ? String(value) : null;
    const now = Math.floor(Date.now() / 1000);
    await env.DB.prepare("INSERT INTO restock_inventory_events(id,received_at,inventory_item_id,location_id) VALUES (?,?,?,?) ON CONFLICT DO NOTHING")
      .bind(event, now, numericId(details?.inventory_item_id), numericId(details?.location_id)).run();
    return restockJSON({ ok: true }, 202);
  } catch {
    return restockError("Inventory event unavailable.", 503);
  }
}
