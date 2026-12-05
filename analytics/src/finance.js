const channels = new Set(["facebook", "ebay", "direct"]);
const kinds = new Set(["sale", "expense", "cost", "target", "tax"]);
const threshold = 3_000_000;

export function torontoDay(time) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(new Date(time));
}

export function cadCents(value) {
  const match = /^(\d{1,8})(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) throw new InputError("Enter a CAD amount with up to two decimal places.");
  return Number(match[1]) * 100 + Number((match[2] || "").padEnd(2, "0"));
}

export class InputError extends Error {}

export function field(value, label, max = 100) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    throw new InputError("Enter a valid " + label + ".");
  }
  return value.trim();
}

export function dayField(value) {
  if (typeof value !== "string" || !/^20\d\d-\d\d-\d\d$/.test(value) ||
      new Date(value).toJSON()?.slice(0, 10) !== value) {
    throw new InputError("Enter a valid date.");
  }
  return value;
}

export function quarterStart(day, offset = 0) {
  const [year, month] = day.split("-").map(Number);
  return new Date(Date.UTC(year, Math.floor((month - 1) / 3) * 3 + offset * 3, 1)).toISOString().slice(0, 10);
}

export function monthStart(day, offset = 0) {
  const [year, month] = day.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + offset, 1)).toISOString().slice(0, 10);
}

export function parseEntry(body, today) {
  if (!body || !kinds.has(body.kind)) throw new InputError("Choose an entry type.");
  const { kind } = body;
  const day = dayField(body.day);
  if (day > today && kind !== "target") throw new InputError("Use today or an earlier date.");
  const cents = cadCents(field(body.amount, "CAD amount"));
  if (kind === "sale") {
    if (!channels.has(body.channel)) throw new InputError("Choose a sales channel.");
    if (!Array.isArray(body.items) || !body.items.length || body.items.length > 30) {
      throw new InputError("Add one to thirty product lines.");
    }
    const items = body.items.map(item => {
      const quantity = /^\d{1,4}$/.test(item?.quantity) ? Number(item.quantity) : NaN;
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1000) throw new InputError("Use a quantity between 1 and 1000.");
      return { sku: field(item.sku, "SKU").toUpperCase(), quantity, cents: cadCents(field(item.amount, "line total")) };
    });
    if (items.reduce((sum, item) => sum + item.cents, 0) !== cents) throw new InputError("Line totals must equal the merchandise amount.");
    const tax = cadCents(field(body.tax, "tax"));
    const directCosts = cadCents(field(body.directCosts, "fees and shipping"));
    return [kind, body.channel, referenceField(body.reference), day, cents, { items, tax, directCosts }];
  }
  if (kind === "expense") {
    return [kind, "operating", referenceField(body.reference), day, cents, { category: field(body.category, "category") }];
  }
  if (kind === "cost") {
    const sku = field(body.sku, "SKU").toUpperCase();
    return [kind, sku, day, day, cents, {}];
  }
  if (kind === "target") {
    if (day !== monthStart(day)) throw new InputError("Use the first day of the target month.");
    return [kind, "monthly", day, day, cents, {}];
  }
  return [kind, quarterStart(day), day, day, cents, {}];
}

export function referenceField(value) {
  const reference = field(value, "transaction reference");
  if (reference.toLowerCase().startsWith("@")) throw new InputError("References beginning with @ are reserved.");
  if (!reference.replace(/^#+/,"")) throw new InputError("Enter a stable transaction reference.");
  return reference;
}

export async function jsonInput(req, limit = 16_384) {
  if (req.headers.get("Origin") !== new URL(req.url).origin ||
      !/^application\/json(?:\s*;|$)/i.test(req.headers.get("Content-Type") || "")) {
    throw new InputError("Same-origin JSON required.", { cause: 403 });
  }
  const reader = req.body?.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let raw = "";
  try {
    while (reader) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new InputError("Entry is too large.", { cause: 413 });
      }
      raw += decoder.decode(value, { stream: true });
    }
    return JSON.parse(raw + decoder.decode());
  } catch (error) {
    if (error instanceof InputError) throw error;
    throw new InputError("Invalid JSON entry.");
  }
}

const readLedger = `SELECT id, kind, scope, reference, day, cents, payload, recorded_at, reversal_of,
  EXISTS (SELECT 1 FROM ledger v WHERE v.reversal_of = ledger.id) AS reversed FROM ledger`;

export async function financeApi(req, db, actor, path) {
  const reply = (body, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
  if (!db) return reply({ error: "Finance database unavailable." }, 503);
  try {
    if (req.method === "GET" && path === "/api/ledger") {
      const before = new URL(req.url).searchParams.get("before");
      if (before && (!/^\d{1,15}$/.test(before) || Number(before) < 1)) throw new InputError("Invalid audit cursor.");
      const query = before ? readLedger + " WHERE id < ? ORDER BY id DESC LIMIT 51" : readLedger + " ORDER BY id DESC LIMIT 51";
      const statement = db.prepare(query);
      const { results } = await (before ? statement.bind(Number(before)) : statement).all();
      const rows = results.slice(0, 50);
      return reply({ rows: rows.map(row => ({ ...row, payload: JSON.parse(row.payload) })), next: results.length > 50 ? rows.at(-1).id : null });
    }
    if (req.method !== "POST") return reply({ error: "Method not allowed." }, 405);
    const body = await jsonInput(req);
    if (path === "/api/ledger/reverse") {
      if (!Number.isSafeInteger(body?.id) || body.id < 1) throw new InputError("Invalid entry ID.");
      const reason = field(body.reason, "correction reason", 250);
      const result = await db.prepare(`INSERT INTO ledger (kind,scope,reference,day,cents,payload,actor,reversal_of)
        SELECT kind,scope,'@reversal:' || id,day,0,?,?,id FROM ledger WHERE id=? AND reversal_of IS NULL
        ON CONFLICT DO NOTHING`)
        .bind(JSON.stringify({ reason }), actor, body.id).run();
      if (!result.meta.changes) return reply({ error: "Entry was already reversed or does not exist." }, 409);
      return reply({ ok: true }, 201);
    }
    const [kind, scope, reference, day, cents, payload] = parseEntry(body, torontoDay(Date.now()));
    if (reference.toLowerCase().startsWith("@reversal:")) throw new InputError("Enter a different reference.");
    const result = await db.prepare(`INSERT INTO ledger (kind,scope,reference,day,cents,payload,actor)
      VALUES (?,?,?,?,?,?,?) ON CONFLICT DO NOTHING`)
      .bind(kind, scope, reference, day, cents, JSON.stringify(payload), actor).run();
    if (!result.meta.changes) return reply({ error: "That reference or effective date already exists." }, 409);
    return reply({ ok: true }, 201);
  } catch (error) {
    if (error instanceof InputError) return reply({ error: error.message }, error.cause || 400);
    console.warn("FINANCE_UNAVAILABLE", "ledger_operation");
    return reply({ error: "Finance database unavailable." }, 503);
  }
}

export async function activeLedger(db, start, end) {
  if (!db) throw Error("Finance unavailable");
  const { results } = await db.prepare(`SELECT kind,scope,reference,day,cents,payload FROM ledger l
    WHERE reversal_of IS NULL AND NOT EXISTS (SELECT 1 FROM ledger r WHERE r.reversal_of=l.id)
    AND (kind='cost' OR day BETWEEN ? AND ?) ORDER BY day,id LIMIT 25001`).bind(start, end).all();
  if (results.length > 25000) throw Error("Finance reporting limit");
  return results.map(row => ({ ...row, payload: JSON.parse(row.payload) }));
}

export function financialReport(rows, shopifyLines, start, end) {
  const products = new Map();
  const channelGroups = new Map();
  const costs = new Map();
  const channels = { facebook: 0, ebay: 0, direct: 0 };
  let manualRevenue = 0, shopifyRevenue = 0, expenses = 0, directCosts = 0, cogs = 0, unknownCostUnits = 0;
  let manualOrders = 0;
  for (const row of rows) {
    if (row.kind !== "cost") continue;
    const versions = costs.get(row.scope) || [];
    versions.push(row);
    costs.set(row.scope, versions);
  }
  function add(item, day, channel, fees = 0) {
    const sku = item.sku || "";
    const key = sku || item.name;
    const product = products.get(key) || { sku, name: item.name || sku, units: 0, cents: 0, missingCostUnits: 0, cogs: 0, fees:0 };
    const channelGroup = channelGroups.get(channel) || { channel,units:0,cents:0,missingCostUnits:0,cogs:0,fees:0 };
    const unitCost = costs.get(sku)?.findLast(row => row.day <= day)?.cents;
    if (item.name) product.name = item.name;
    product.units += item.quantity;
    product.cents += item.cents;
    product.fees += fees;
    channelGroup.units += item.quantity;
    channelGroup.cents += item.cents;
    channelGroup.fees += fees;
    if (unitCost === undefined) {
      unknownCostUnits += item.quantity;
      product.missingCostUnits += item.quantity;
      channelGroup.missingCostUnits += item.quantity;
    } else {
      const extendedCost = unitCost * item.quantity;
      cogs += extendedCost;
      product.cogs += extendedCost;
      channelGroup.cogs += extendedCost;
      if (!Number.isSafeInteger(cogs)) throw Error("Cost total out of range");
    }
    products.set(key, product);
    channelGroups.set(channel,channelGroup);
  }
  for (const row of rows) {
    if (row.day < start || row.day > end) continue;
    if (row.kind === "expense") expenses += row.cents;
    if (row.kind !== "sale") continue;
    manualOrders++;
    channels[row.scope] += row.cents;
    manualRevenue += row.cents;
    directCosts += row.payload.directCosts;
    let remainingFees = row.payload.directCosts;
    const { items } = row.payload;
    for (const [index,item] of items.entries()) {
      const fees = index === items.length-1 ? remainingFees : row.cents ?
        Number(BigInt(row.payload.directCosts)*BigInt(item.cents)/BigInt(row.cents)) : 0;
      remainingFees -= fees;
      add(item,row.day,row.scope,fees);
    }
  }
  for (const item of shopifyLines || []) {
    if (item.day < start || item.day > end) continue;
    shopifyRevenue += item.cents;
    add(item,item.day,"shopify");
  }
  const revenue = shopifyLines ? manualRevenue + shopifyRevenue : null;
  const grossProfit = revenue === null || unknownCostUnits ? null : revenue - cogs;
  const contributionProfit = grossProfit === null ? null : grossProfit - directCosts;
  const breakdown = group => ({
    ...group, cogs:group.missingCostUnits ? null : group.cogs,
    grossProfit:group.missingCostUnits ? null : group.cents-group.cogs,
    contributionProfit:group.missingCostUnits ? null : group.cents-group.cogs-group.fees
  });
  return {
    manualRevenue, manualOrders, channels, revenue, expenses, directCosts, unknownCostUnits,
    cogs: revenue === null || unknownCostUnits ? null : cogs, grossProfit,
    margin: grossProfit === null || revenue <= 0 ? null : grossProfit / revenue,
    contributionProfit,
    recordedProfit: contributionProfit === null ? null : contributionProfit - expenses,
    products: [...products.values()].map(breakdown).sort((a,b) => b.cents - a.cents),
    channelBreakdown: [...channelGroups.values()].map(breakdown).sort((a,b) => b.cents-a.cents)
  };
}

export function taxReport(rows, today) {
  const quarters = Array.from({ length: 5 }, (_, index) => {
    const start = quarterStart(today, index - 4);
    const next = quarterStart(start, 1);
    const last = new Date(Date.parse(next) - 86400000).toISOString().slice(0, 10);
    const through = last < today ? last : today;
    const snapshot = rows.findLast(row => row.kind === "tax" && row.scope === start && row.day <= through);
    return { start, through, recordedThrough: snapshot?.day ?? null, cents: snapshot?.cents ?? null, complete: snapshot?.day === through };
  });
  const completed = quarters.slice(0, 4);
  const priorFour = completed.every(q => q.complete) ? completed.reduce((sum,q) => sum + q.cents, 0) : null;
  const current = quarters[4];
  const rolling = quarters.slice(1);
  const includingCurrent = rolling.every(q => q.complete) ? rolling.reduce((sum,q) => sum + q.cents, 0) : null;
  const exceeded = quarters.some(q => q.cents > threshold) || priorFour > threshold || includingCurrent > threshold;
  return { threshold, quarters, current, priorFour, includingCurrent, status: exceeded ? "Threshold exceeded in recorded data" :
    priorFour === null || !current.complete ? "Coverage incomplete" : "Within threshold in recorded periods" };
}
