import { trackLegacyPayment } from "../../_meta.js";
import { json, fail, requireAdmin, now, cleanExpired } from "../../_lib.js";
import { ensureStore2026 } from "../../_store2026.js";
export async function onRequestGet({ request, env }) {
  try {
    await requireAdmin(request, env);
    await ensureStore2026(env.DB);
    await cleanExpired(env.DB);
    const orders = (
      await env.DB.prepare(
        "SELECT orders.*,EXISTS(SELECT 1 FROM order_items WHERE order_items.order_id=orders.id AND product_id='promo:no-box') AS no_box FROM orders ORDER BY created_at DESC LIMIT 200",
      ).all()
    ).results;
    return json({ orders });
  } catch {
    return fail("Unauthorized", 401);
  }
}
export async function onRequestPatch({ request, env, waitUntil }) {
  try {
    await requireAdmin(request, env);
    await ensureStore2026(env.DB);
    const { id, status, tracking = "" } = await request.json();
    if (
      !["paid", "shipped", "completed", "cancelled"].includes(status) ||
      typeof id !== "string" ||
      typeof tracking !== "string" ||
      tracking.length > 200
    )
      return fail("Invalid update");
    const o = await env.DB.prepare("SELECT * FROM orders WHERE id=?")
      .bind(id)
      .first();
    if (!o) return fail("Order not found", 404);
    if (
      status === "paid" &&
      (o.method !== "etransfer" || o.status !== "pending")
    )
      return fail("Only pending Interac orders can be manually marked paid");
    if (
      (status === "shipped" && o.status !== "paid") ||
      (status === "completed" && o.status !== "shipped") ||
      (status === "cancelled" && o.status !== "pending")
    )
      return fail("Invalid status transition");
    if (status === "cancelled") {
      const items = (
        await env.DB.prepare("SELECT * FROM order_items WHERE order_id=?")
          .bind(id)
          .all()
      ).results;
      const reset = await env.DB.prepare("SELECT value FROM pr_store_settings WHERE key='inventory_reset_at'")
        .first().catch(()=>null);
      const eligibleRestore = !reset || o.created_at>Number(reset.value);
      await env.DB.batch([
        ...(eligibleRestore ? items : []).map((x) =>
          env.DB.prepare(
            "UPDATE products SET stock=stock+? WHERE id=? AND EXISTS (SELECT 1 FROM orders WHERE id=? AND status='pending')",
          ).bind(x.qty, x.product_id, id),
        ),
        env.DB.prepare(
          "UPDATE referral_vouchers SET redeemed_order_id=NULL WHERE redeemed_order_id=? AND EXISTS (SELECT 1 FROM orders WHERE id=? AND status='pending')",
        ).bind(id,id),
        env.DB.prepare(
          "UPDATE orders SET status='cancelled' WHERE id=? AND status='pending'",
        ).bind(id),
      ]);
    } else
      await env.DB.prepare(
        "UPDATE orders SET status=?,tracking=?,paid_at=CASE WHEN ?='paid' THEN ? ELSE paid_at END WHERE id=?",
      )
        .bind(status, tracking, status, now(), id)
        .run();
    if (status === "paid") trackLegacyPayment(env,id,waitUntil);
    return json({ ok: true });
  } catch {
    return fail("Unauthorized or invalid update", 401);
  }
}
