import { json, fail, now } from "../_lib.js";
import { isPlaymatRequest, sendPlaymatArtwork } from "../_playmat-alert.js";
import { maxArtworkBytes } from "../../public/playmat-studio/catalogue.js";

const signature = [0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a];
const uploadWindow = 1800;

export function pngSize(bytes) {
  if (bytes.length < 57 || signature.some((value,i)=>bytes[i] !== value)) return null;
  if (String.fromCharCode(...bytes.subarray(12,16)) !== "IHDR") return null;
  const view = new DataView(bytes.buffer,bytes.byteOffset,24);
  const width = view.getUint32(16), height = view.getUint32(20);
  return width && height ? { width,height } : null;
}

// Emails one PNG for a playmat request saved moments earlier. The request ID is unguessable
// and only returned to the browser that created it. The image itself is not stored.
export async function onRequestPost({ request,env }) {
  if (request.headers.get("Origin") !== new URL(request.url).origin) return fail("Send artwork from the Pocket Retro site.",403);
  if (request.headers.get("Content-Type") !== "image/png") return fail("Choose a PNG image.",415);
  const id = new URL(request.url).searchParams.get("request") || "";
  if (!/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/.test(id)) return fail("Send your request again.");
  const length = Number(request.headers.get("Content-Length"));
  if (!(length > 0)) return fail("Choose a PNG image.",411);
  if (length > maxArtworkBytes) return fail("That image is over 15 MB. Send a link instead.",413);

  let claimed = false;
  try {
    const message = await env.DB.prepare("SELECT first_name,last_name,email,subject FROM contact_messages WHERE id=? AND created_at>?")
      .bind(id,now()-uploadWindow).first();
    if (!message || !isPlaymatRequest(message)) return fail("This upload has expired. Send your request again.",404);
    const bytes = new Uint8Array(await request.arrayBuffer());
    const size = bytes.length <= maxArtworkBytes && pngSize(bytes);
    if (!size) return fail("That file isn’t a readable PNG.",415);
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS playmat_artwork(id TEXT PRIMARY KEY,width INTEGER,height INTEGER,bytes INTEGER,created_at INTEGER)").run();
    const saved = await env.DB.prepare("INSERT INTO playmat_artwork(id,width,height,bytes,created_at) VALUES (?,?,?,?,?) ON CONFLICT(id) DO NOTHING")
      .bind(id,size.width,size.height,bytes.length,now()).run();
    if (!saved.meta.changes) return json({ ok:true });
    claimed = true;
    if (await sendPlaymatArtwork(env,id,message,bytes,size)) return json({ ok:true });
  } catch { console.error("Playmat artwork failed"); }
  // Release the claim so the customer can retry.
  if (claimed) await env.DB.prepare("DELETE FROM playmat_artwork WHERE id=?").bind(id).run().catch(()=>{});
  return fail("Your image didn’t send.",503);
}
