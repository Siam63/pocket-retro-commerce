import { json, fail, now } from "../_lib.js";
import { isPlaymatRequest, sendPlaymatAlert } from "../_playmat-alert.js";
import { colours, editions } from "../../public/catalogue.js";

const limits = { first_name:80,last_name:80,email:180,subject:120,description:3000 };
const maxBody = 16_384;
const hour = 3600;
const day = 24 * hour;

async function readMessage(request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder("utf-8", { fatal:true });
  let size = 0;
  let text = "";
  try {
    while (true) {
      const { value,done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBody) { await reader.cancel(); return null; }
      text += decoder.decode(value,{ stream:true });
    }
    return JSON.parse(text+decoder.decode());
  } catch { return null; }
}

async function fingerprint(parts) {
  const result = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(parts)));
  return Array.from(new Uint8Array(result),byte=>byte.toString(16).padStart(2,"0")).join("");
}

export async function onRequestPost({ request,env,waitUntil }) {
  if (request.headers.get("Origin") !== new URL(request.url).origin ||
      !/^application\/json(?:\s*;|$)/i.test(request.headers.get("Content-Type") || "")) {
    return fail("Submit the form from the Pocket Retro site.",403);
  }

  const input = await readMessage(request);
  if (!input || typeof input !== "object" || Array.isArray(input) || input.website) return fail("Invalid message");
  if (input.kind != null && !["general","restock"].includes(input.kind)) return fail("Invalid inquiry type");
  const message = {};
  for (const [key,max] of Object.entries(limits)) {
    const optional = input.kind === "restock" && ["subject","description"].includes(key);
    const value = typeof input[key] === "string" ? input[key].trim() : "";
    if ((!value && !optional) || value.length > max) return fail("Complete all required fields");
    message[key] = value;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(message.email)) return fail("Invalid email");
  if (input.kind === "restock") {
    const { edition,colour } = input;
    const quantity = Number(input.quantity);
    if (!Object.hasOwn(editions,edition) || !editions[edition].colours.includes(colour) ||
        !/^\d{1,2}$/.test(input.quantity) || !Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
      return fail("Select an approved edition and colour, and a quantity between 1 and 20.");
    }
    message.subject = "Restock inquiry · " + editions[edition].name;
    message.description = "Colour: " + colours[colour][0] + "\nQuantity: " + quantity +
      (message.description ? "\n\n" + message.description : "");
  }

  try {
    const db = env.DB;
    const time = now(), id = crypto.randomUUID();
    const sender = await fingerprint([message.email.toLowerCase()]);
    const key = await fingerprint([sender,message.subject,message.description].map(value=>value.toLowerCase().replace(/\s+/g," ")));
    await db.batch([
      db.prepare("CREATE TABLE IF NOT EXISTS contact_messages(id TEXT PRIMARY KEY, first_name TEXT,last_name TEXT,email TEXT,subject TEXT,description TEXT,created_at INTEGER)"),
      db.prepare("CREATE TABLE IF NOT EXISTS contact_submission_guard(id TEXT PRIMARY KEY,sender TEXT NOT NULL,fingerprint TEXT NOT NULL,created_at INTEGER NOT NULL)"),
      db.prepare("CREATE INDEX IF NOT EXISTS contact_submission_guard_time ON contact_submission_guard(created_at)"),
    ]);
    const [,saved] = await db.batch([
      db.prepare("DELETE FROM contact_submission_guard WHERE created_at <= ?").bind(time-day),
      db.prepare(`INSERT INTO contact_messages (id,first_name,last_name,email,subject,description,created_at)
        SELECT ?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM contact_submission_guard WHERE fingerprint=?)
        AND (SELECT count(*) FROM contact_submission_guard WHERE sender=? AND created_at>?)<4
        AND (SELECT count(*) FROM contact_submission_guard WHERE created_at>?)<100`)
        .bind(id,message.first_name,message.last_name,message.email,message.subject,message.description,time,key,sender,time-hour,time-hour),
      db.prepare(`INSERT INTO contact_submission_guard (id,sender,fingerprint,created_at)
        SELECT ?,?,?,? WHERE EXISTS (SELECT 1 FROM contact_messages WHERE id=?)`).bind(id,sender,key,time,id),
    ]);
    if (!saved.meta.changes) {
      return new Response(JSON.stringify({ error:"This inquiry may already have been sent, or the message limit was reached. Please wait before trying again." }), {
        status:429,headers:{ "Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","Retry-After":"3600" }
      });
    }
    if (input.kind !== "restock" && isPlaymatRequest(message)) {
      const alert = sendPlaymatAlert(env,id,message).catch(()=>console.error("Playmat alert failed"));
      if (waitUntil) waitUntil(alert); else await alert;
      return json({ ok:true,id });
    }
    return json({ ok:true });
  } catch { return fail("Unable to save message",503); }
}
