import { readRestockBody, restockError, restockJSON } from "../../_restock.js";
import { verifyInventoryEvent } from "../../_restock-engine.js";

export async function onRequestPost({ request, env }) {
  const body = await readRestockBody(request, 32768);
  const event = await verifyInventoryEvent(request, env, body);
  if (!event) return restockError("Unauthorized", 401);
  try {
    const now = Math.floor(Date.now() / 1000);
    await env.DB.prepare("INSERT INTO restock_inventory_events(id,received_at) VALUES (?,?) ON CONFLICT DO NOTHING").bind(event, now).run();
    return restockJSON({ ok: true }, 202);
  } catch {
    return restockError("Inventory event unavailable.", 503);
  }
}
