import { shipping } from "./_lib.js";
import { calculatePromotions } from "./_offers2026.js";

export function groupItems(items) {
  if (!Array.isArray(items) || items.length < 1 || items.length > 10)
    return { error: "Invalid order" };
  const grouped = new Map();
  for (const item of items) {
    if (typeof item?.id !== "string" || !Number.isInteger(item.qty) || item.qty < 1 || item.qty > 10)
      return { error: "Invalid quantity" };
    grouped.set(item.id, (grouped.get(item.id) || 0) + item.qty);
  }
  if ([...grouped.values()].some(qty => qty > 10)) return { error: "Too many items" };
  return grouped;
}

export async function loadItems(db, grouped) {
  const chosen = [];
  for (const [id, qty] of grouped) {
    const product = await db.prepare(
      "SELECT id,name,price_cents,stock,no_box FROM products WHERE id=? AND active=1",
    ).bind(id).first();
    if (!product || product.stock < qty) return { error: "Insufficient stock for " + id };
    chosen.push({ ...product, qty });
  }
  return { chosen };
}

export async function validateVoucher(db, rawCode) {
  const code = rawCode.trim().toUpperCase();
  if (!code || code === "RETRO5") return { code };
  if (!/^PR5-[A-Z0-9]{12}$/.test(code))
    return { error: "Invalid referral voucher", status: 400 };
  const available = await db.prepare(
    "SELECT code FROM referral_vouchers WHERE code=? AND redeemed_order_id IS NULL",
  ).bind(code).first();
  if (!available)
    return { error: "This referral voucher is unavailable or already redeemed", status: 409 };
  return { code };
}

export function priceCart(items, country, env, voucher) {
  const promo = calculatePromotions(items, { voucher: Boolean(voucher.code) });
  return { promo, ship: shipping(country, env, promo.subtotal + (voucher.code === "RETRO5" ? promo.voucherCents : 0)) };
}
