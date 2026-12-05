import { cadCents, dayField, field, InputError, jsonInput, referenceField, torontoDay } from "./finance.js";

export function purchase(body) {
  const supplier = field(body.supplier,"supplier");
  const sku = field(body.sku,"SKU").toUpperCase();
  const reference = referenceField(body.reference);
  const day = dayField(body.day);
  if (day > torontoDay(Date.now())) throw new InputError("Purchase date must be today or earlier.");
  const expected = body.expected ? dayField(body.expected) : null;
  if (expected && expected < day) throw new InputError("Expected arrival must follow the purchase date.");
  const quantity = Number(body.quantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100000) throw new InputError("Enter a valid quantity.");
  const { currency } = body;
  if (!["CAD","USD","EUR","GBP"].includes(currency)) throw new InputError("Choose the invoice currency.");
  const rate = /^(\d{1,3})(?:\.(\d{1,6}))?$/.exec(body.exchangeRate);
  if (!rate) throw new InputError("Enter CAD per invoice currency unit, with up to six decimals.");
  const exchangeRate = Number(rate[1]) * 1_000_000 + Number((rate[2] || "").padEnd(6,"0"));
  if (!exchangeRate || (currency === "CAD" && exchangeRate !== 1_000_000)) throw new InputError("CAD invoices require a rate of 1. Use a positive rate.");
  const invoice = cadCents(field(body.invoice,"invoice merchandise amount"));
  const shipping = cadCents(field(body.shipping,"shipping in CAD"));
  const duties = cadCents(field(body.duties,"duties in CAD"));
  const landed = Number((BigInt(invoice)*BigInt(exchangeRate)+500000n)/1000000n) + shipping + duties;
  return { sku,reference,day,payload:{ supplier,expected,quantity,currency,exchangeRate,invoice,shipping,duties,
    landed,unitCost:Math.floor((landed + Math.floor(quantity/2))/quantity) } };
}

export function inventoryValuation(rows, stock) {
  const lots = new Map();
  for (const row of rows) {
    if (row.reversed || row.reversal_of || row.receipt_of) continue;
    const lot = lots.get(row.sku) || { cost:0n, quantity:0, incoming:0 };
    if (row.received) {
      lot.cost += BigInt(row.payload.landed);
      lot.quantity += row.payload.quantity;
    } else lot.incoming += row.payload.quantity;
    lots.set(row.sku,lot);
  }
  const skuCounts = new Map();
  for (const item of stock) {
    const sku = item.sku?.trim().toUpperCase();
    skuCounts.set(sku,(skuCounts.get(sku) || 0) + 1);
  }
  return stock.map(item => {
    const sku = item.sku?.trim().toUpperCase();
    const lot = lots.get(sku);
    const covered = sku && skuCounts.get(sku) === 1 && Number.isInteger(item.local) && item.local >= 0;
    const valuation = covered && item.local === 0 ? 0 :
      covered && lot?.quantity >= item.local ? Number((lot.cost*BigInt(item.local)+BigInt(Math.floor(lot.quantity/2)))/BigInt(lot.quantity)) : null;
    return { ...item, valuation:Number.isSafeInteger(valuation) ? valuation : null, incoming:lot?.incoming ?? 0 };
  });
}

export async function procurementRows(db, all = false) {
  const { results } = await db.prepare(`SELECT p.id,p.reference,p.sku,p.purchase_day,p.payload,p.recorded_at,p.reversal_of,p.receipt_of,
    EXISTS(SELECT 1 FROM procurement r WHERE r.reversal_of=p.id) AS reversed,
    EXISTS(SELECT 1 FROM procurement r WHERE r.receipt_of=p.id AND
      NOT EXISTS(SELECT 1 FROM procurement v WHERE v.reversal_of=r.id)) AS received
    FROM procurement p ORDER BY p.id DESC LIMIT ?`).bind(all ? 10001 : 200).all();
  if (all && results.length > 10000) throw Error("Procurement reporting limit");
  return results.map(row => ({ ...row,payload:JSON.parse(row.payload) }));
}

export async function procurementApi(req, db, actor, path, reply) {
  if (!db) return reply({ error:"Finance database unavailable." },503);
  try {
    if (req.method === "GET" && path === "/api/procurement") return reply({ rows:await procurementRows(db) });
    if (req.method !== "POST") return reply({ error:"Method not allowed." },405);
    const body = await jsonInput(req);
    if (path === "/api/procurement") {
      const { sku,reference,day,payload } = purchase(body || {});
      const saved = await db.prepare(`INSERT INTO procurement(reference,sku,purchase_day,payload,actor)
        VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING`).bind(reference,sku,day,JSON.stringify(payload),actor).run();
      return saved.meta.changes ? reply({ ok:true },201) : reply({ error:"Purchase reference already exists." },409);
    }
    if (!Number.isSafeInteger(body?.id) || body.id <= 0) throw new InputError("Invalid purchase ID.");
    const received = path.endsWith("/receive");
    const reason = received ? null : field(body.reason,"correction reason",250);
    const day = received ? dayField(body.day) : torontoDay(Date.now());
    if (day > torontoDay(Date.now())) throw new InputError("Receipt date must be today or earlier.");
    const column = received ? "receipt_of" : "reversal_of";
    const prefix = received ? "@receipt:" : "@reverse:";
    const saved = await db.prepare(`INSERT INTO procurement(reference,sku,purchase_day,payload,actor,${column})
      SELECT ? || id,sku,?,?,?,id FROM procurement p
      WHERE id=? AND p.reversal_of IS NULL AND (?=0 OR (p.receipt_of IS NULL AND p.purchase_day<=?))
        AND NOT EXISTS(SELECT 1 FROM procurement v WHERE v.reversal_of=p.id)
      ON CONFLICT DO NOTHING`).bind(prefix,day,JSON.stringify({ reason }),actor,body.id,Number(received),day).run();
    return saved.meta.changes ? reply({ ok:true },201) : reply({ error:"Purchase or receipt is unavailable for this action." },409);
  } catch (error) {
    if (error instanceof InputError) return reply({ error:error.message },error.cause || 400);
    console.warn("PROCUREMENT_UNAVAILABLE","operation");
    return reply({ error:"Procurement data unavailable." },503);
  }
}
