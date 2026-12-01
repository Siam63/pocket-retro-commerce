import { fail, json } from "../_lib.js";
import { groupItems, loadItems, priceCart, validateVoucher } from "../_checkout-pricing.js";

export async function onRequestPost({ request, env }) {
  if (!env.DB) return fail("Database not configured", 503);
  const data = await request.json().catch(() => null);
  if (!data || typeof data.country !== "string" || !/^[A-Z]{2}$/.test(data.country))
    return fail("Use a two-letter country code");
  const { country, items, voucher_code = "" } = data;
  if (typeof voucher_code !== "string" || voucher_code.length > 32)
    return fail("Invalid referral voucher");

  const grouped = groupItems(items);
  if (grouped.error) return fail(grouped.error);

  try {
    // An estimate only reads inventory and voucher availability.
    const { chosen, error } = await loadItems(env.DB, grouped);
    if (error) return fail(error, 409);
    const voucher = await validateVoucher(env.DB, voucher_code);
    const { promo, ship } = priceCart(chosen, country, env, voucher);
    return json({
      subtotal_cents: promo.subtotal,
      shipping_cents: ship,
      voucher_cents: promo.voucherCents,
      voucher_error: voucher.error,
    });
  } catch {
    return fail("Could not estimate shipping. Please retry.", 503);
  }
}
