import { layouts, readCsv } from "../public/csv.js";
import { InputError, jsonInput, parseEntry, torontoDay } from "./finance.js";

export function referenceKey(value) {
  return String(value ?? "").trim().toUpperCase().replace(/^#+/, "").replace(/^GID:\/\/SHOPIFY\/ORDER\//, "");
}

export async function importApi(req, db, actor, path, shopifyReferences, reply) {
  if (!db) return reply({ error:"Finance database unavailable." },503);
  try {
    if (req.method === "GET" && path === "/api/imports") {
      const before = new URL(req.url).searchParams.get("before");
      if (before !== null && (!/^\d{1,15}$/.test(before) || Number(before) < 1)) throw new InputError("Invalid import audit cursor.");
      const items = db.prepare(`SELECT rowid AS cursor,id,kind,row_count,recorded_at FROM import_batches
        ${before === null ? "" : "WHERE rowid < ?"} ORDER BY rowid DESC LIMIT 51`);
      const { results } = await (before === null ? items : items.bind(Number(before))).all();
      const rows = results.slice(0,50);
      return reply({ rows, next:results.length > 50 ? rows.at(-1).cursor : null });
    }
    if (req.method !== "POST" || path === "/api/imports") return reply({ error:"Method not allowed." },405);
    const { kind, csv, mapping, preview } = await jsonInput(req, 160_000) || {};
    if (!Object.hasOwn(layouts,kind) || typeof csv !== "string") throw new InputError("Choose an import type and CSV file.");
    let parsed;
    try { parsed = readCsv(csv); } catch (error) { throw new InputError(error.message); }
    const keys = layouts[kind];
    const selected = keys.map(key => parsed.headers.indexOf(mapping?.[key]));
    if (selected.includes(-1) || new Set(selected).size !== selected.length) throw new InputError("Map each required field to a distinct CSV column.");
    const issues = [];
    const today = torontoDay(Date.now());
    const seen = new Set();
    const records = [];
    for (const [index, values] of parsed.records.entries()) {
      const row = index + 1;
      try {
        const data = Object.fromEntries(keys.map((key,i) => [key,values[selected[i]]]));
        const items = kind === "sale" ? [{ sku:data.sku, quantity:data.quantity, amount:data.amount }] : undefined;
        const [, scope, reference, day, cents, payload] = parseEntry({ ...data,kind,items },today);
        const key = scope + "\0" + (kind === "sale" ? referenceKey(reference) : reference.toUpperCase());
        if (seen.has(key)) throw new InputError("Duplicate reference within this file.");
        seen.add(key);
        records.push({ row,scope,reference,day,cents,payload });
      } catch (error) {
        if (!(error instanceof InputError)) throw error;
        issues.push({ row, error:error.message });
      }
    }
    if (records.length) {
      const existing = await db.prepare(`SELECT l.scope,l.reference FROM ledger l
        WHERE kind=? AND reversal_of IS NULL AND (kind!='cost' OR
        NOT EXISTS (SELECT 1 FROM ledger r WHERE r.reversal_of=l.id))`).bind(kind).all();
      const prior = new Set(existing.results.map(r => r.scope + "\0" + (kind === "sale" ? referenceKey(r.reference) : r.reference.toUpperCase())));
      const shopify = kind === "sale" ? await shopifyReferences() : new Set();
      for (const entry of records) {
        const reference = kind === "sale" ? referenceKey(entry.reference) : entry.reference.toUpperCase();
        if (prior.has(entry.scope + "\0" + reference)) issues.push({ row:entry.row,error:"Reference already exists in the ledger." });
        if (shopify.has(reference)) issues.push({ row:entry.row,error:"Reference matches an existing Shopify order." });
      }
    }
    const hash = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify([kind,records])));
    const digest = Array.from(new Uint8Array(hash),byte => byte.toString(16).padStart(2,"0")).join("");
    if (path === "/api/imports/preview") return reply({ issues, preview:digest, records });
    if (issues.length) return reply({ error:"Import contains invalid or duplicate rows.",issues },409);
    if (preview !== digest) throw new InputError("Preview this exact mapping before importing.");
    try {
      await db.batch([
        db.prepare("INSERT INTO import_batches(id,actor,kind,row_count) VALUES(?,?,?,?)").bind(digest,actor,kind,records.length),
        db.prepare(`INSERT INTO ledger(kind,scope,reference,day,cents,payload,actor,import_id)
          SELECT ?,json_extract(value,'$.scope'),json_extract(value,'$.reference'),json_extract(value,'$.day'),
            json_extract(value,'$.cents'),json_extract(value,'$.payload'),?,? FROM json_each(?)`)
          .bind(kind,actor,digest,JSON.stringify(records)),
        db.prepare("INSERT INTO import_checks(id) VALUES(?)").bind(digest)
      ]);
    } catch (error) {
      if (/constraint|Import row conflict/i.test(error?.message)) return reply({ error:"Reference conflict. Preview the import again." },409);
      throw error;
    }
    return reply({ id:digest,count:records.length },201);
  } catch (error) {
    if (error instanceof InputError) return reply({ error:error.message },error.cause || 400);
    console.warn("IMPORT_UNAVAILABLE","verification_or_storage");
    return reply({ error:"Import verification or storage unavailable. No rows were accepted." },503);
  }
}
