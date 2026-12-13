import { isRetiredLiteProduct } from "../../../public/catalogue.js";
import { json, fail, requireAdmin } from "../../_lib.js";
import { ensureHoliday2026, holidayMeta } from "../../_holiday2026.js";
import { ensureEditionsV3 } from "../../_editions_v3.js";
export async function onRequestGet({ request, env }) {
  try {
    await requireAdmin(request, env);
    await ensureHoliday2026(env.DB);
    await ensureEditionsV3(env.DB);
    return json({
      products: (
        await env.DB.prepare("SELECT products.*,(SELECT list_cents FROM pr_manual_prices WHERE id=products.id) AS list_cents,(SELECT sale_cents FROM pr_manual_prices WHERE id=products.id) AS sale_cents FROM products ORDER BY sort_order").all()
      ).results.filter(p=>!isRetiredLiteProduct(p.id)).map(p=>({...p,list_cents:p.list_cents??holidayMeta(p).original_price_cents??p.price_cents,sale_cents:p.list_cents!=null?p.sale_cents:holidayMeta(p).original_price_cents!=null?p.price_cents:null})),
    });
  } catch {
    return fail("Unauthorized", 401);
  }
}
export async function onRequestPatch({ request, env }) {
  try {
    await requireAdmin(request, env);
    await ensureHoliday2026(env.DB);
    await ensureEditionsV3(env.DB);
    const p = await request.json();
    if (isRetiredLiteProduct(p?.id)) return fail("This product is retired.", 404);
    if (
      typeof p.id !== "string" ||
      !Number.isInteger(p.stock) ||
      p.stock < 0 ||
      p.stock > 100000 ||
      !Number.isInteger(p.price_cents) ||
      p.price_cents < 0 ||
      p.price_cents > 10000000 ||
      (typeof p.no_box !== "undefined" && typeof p.no_box !== "boolean") || typeof p.active !== "boolean"
    )
      return fail("Invalid product");
    if (!Number.isInteger(p.expected_stock) || p.expected_stock < 0) return fail("Refresh inventory before saving", 409);
    const list=p.list_cents, sale=p.sale_cents;
    if (!Number.isInteger(list)||list<0||list>10000000||(sale!==null&&(!Number.isInteger(sale)||sale<0||sale>list))) return fail('Invalid pricing');
    const results=await env.DB.batch([
      ...(p.pricing_changed ? [env.DB.prepare('INSERT INTO pr_manual_prices(id,list_cents,sale_cents) SELECT id,?,? FROM products WHERE id=? AND stock=? ON CONFLICT(id) DO UPDATE SET list_cents=excluded.list_cents,sale_cents=excluded.sale_cents').bind(list,sale,p.id,p.expected_stock)] : []),
      env.DB.prepare('UPDATE products SET stock=?,price_cents=CASE WHEN ? THEN ? ELSE price_cents END,active=?,no_box=COALESCE(?,no_box) WHERE id=? AND stock=?').bind(p.stock,Number(Boolean(p.pricing_changed)),sale??list,p.active?1:0,p.no_box===undefined?null:Number(p.no_box),p.id,p.expected_stock)
    ]);
    if (!results.at(-1).meta.changes) return fail('Stock changed since loading. Refresh before saving.',409);
    return json({ ok: true });
  } catch (e) {
    return fail("Unauthorized or invalid update", 401);
  }
}
