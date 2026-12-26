import { designs as builtIn } from "../public/playmat-studio/catalogue.js";
import { now } from "./_lib.js";

export const rightsOptions = ["own","licensed","public_domain"];
export const maxTags = 6;
const builtInIds = new Set(builtIn.map(design=>design.id));
const imageLimit = { large:1_500_000,small:400_000 };
export const isBuiltIn = id => builtInIds.has(id);
export const validId = id => typeof id === "string" && /^[a-z\d][a-z\d-]{0,59}$/.test(id);

export async function ensurePlaymatTables(db) {
  await db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS playmat_designs(id TEXT PRIMARY KEY,name TEXT NOT NULL,line TEXT NOT NULL,tags TEXT NOT NULL,status TEXT NOT NULL,rights TEXT NOT NULL,rights_note TEXT NOT NULL,price_cad INTEGER,price_usd INTEGER,image_version INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL)"),
    db.prepare("CREATE TABLE IF NOT EXISTS playmat_images(design_id TEXT NOT NULL,size TEXT NOT NULL,data TEXT NOT NULL,PRIMARY KEY(design_id,size))"),
  ]);
}

const text = (value,max) => typeof value === "string" && value.trim().length <= max ? value.trim().replace(/\s+/g," ") : null;

function price(value) {
  if (value === null || value === undefined || value === "") return null;
  const cents = Math.round(Number(value)*100);
  if (!Number.isFinite(cents) || cents < 100 || cents > 100_000) throw Error("Prices must be between $1 and $1,000.");
  return cents;
}

// Returns clean values or throws an Error whose message is safe to show in the admin page.
export function cleanDesign(input) {
  const name = text(input?.name,60), line = text(input.line ?? "",120), note = text(input.rights_note ?? "",300);
  if (!name) throw Error("Add a name of up to 60 characters.");
  if (line === null) throw Error("Keep the description to 120 characters.");
  if (note === null) throw Error("Keep the rights details to 300 characters.");
  if (!Array.isArray(input.tags) || input.tags.length > maxTags) throw Error(`Use up to ${maxTags} tags.`);
  const tags = [];
  for (const value of input.tags) {
    const tag = text(value,24);
    if (!tag) throw Error("Each tag needs 1 to 24 characters.");
    if (!tags.some(known=>known.toLowerCase() === tag.toLowerCase())) tags.push(tag);
  }
  if (!["draft","live"].includes(input.status)) throw Error("Choose draft or live.");
  const rights = input.rights || "";
  if (rights && !rightsOptions.includes(rights)) throw Error("Choose who owns the artwork.");
  if (input.status === "live") {
    if (!rights) throw Error("Choose who owns the artwork before publishing.");
    if (rights === "licensed" && note.length < 10) throw Error("Add the licence holder and agreement or reference number before publishing.");
  }
  return { name,line,tags,status:input.status,rights,rights_note:note,price_cad:price(input.price_cad),price_usd:price(input.price_usd) };
}

export function cleanImages(images) {
  const result = {};
  for (const size of ["large","small"]) {
    const data = images?.[size];
    if (typeof data !== "string" || !data.startsWith("/9j/") || data.length > imageLimit[size] || !/^[A-Za-z\d+/]+={0,2}$/.test(data)) {
      throw Error("That image couldn’t be used. Choose it again.");
    }
    result[size] = data;
  }
  return result;
}

export function decodeImage(data) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(data);
  return Uint8Array.from(atob(data),c=>c.charCodeAt(0));
}

export const readRow = row => ({ ...row,tags:JSON.parse(row.tags) });

export async function uniqueId(db,name) {
  const base = name.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z\d]+/g,"-").replace(/^-+|-+$/g,"").slice(0,40) || "design";
  for (let n = 1; n < 50; n++) {
    const id = n === 1 ? base : `${base}-${n}`;
    if (!isBuiltIn(id) && !await db.prepare("SELECT 1 AS found FROM playmat_designs WHERE id=?").bind(id).first()) return id;
  }
  throw Error("Choose a different name.");
}

export async function saveDesign(db,id,design,images,existing) {
  const time = now(), version = images ? (existing?.image_version || 0)+1 : existing?.image_version || 0;
  await db.batch([
    db.prepare(`INSERT INTO playmat_designs(id,name,line,tags,status,rights,rights_note,price_cad,price_usd,image_version,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,line=excluded.line,tags=excluded.tags,status=excluded.status,
      rights=excluded.rights,rights_note=excluded.rights_note,price_cad=excluded.price_cad,price_usd=excluded.price_usd,image_version=excluded.image_version,updated_at=excluded.updated_at`)
      .bind(id,design.name,design.line,JSON.stringify(design.tags),design.status,design.rights,design.rights_note,design.price_cad,design.price_usd,version,time,time),
    ...Object.entries(images || {}).map(([size,data])=>
      db.prepare("INSERT INTO playmat_images(design_id,size,data) VALUES (?,?,?) ON CONFLICT(design_id,size) DO UPDATE SET data=excluded.data").bind(id,size,data)),
  ]);
}
