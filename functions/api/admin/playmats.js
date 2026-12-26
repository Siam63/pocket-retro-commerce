import { fail, json, requireAdmin } from "../../_lib.js";
import { cleanDesign, cleanImages, decodeImage, ensurePlaymatTables, isBuiltIn, readRow, saveDesign, uniqueId, validId } from "../../_playmat-designs.js";

const maxBody = 2_200_000;

export async function managePlaymats({ request,env },{ authorize = requireAdmin } = {}) {
  try { await authorize(request,env); } catch { return fail("Unauthorized",401); }
  const url = new URL(request.url), id = url.searchParams.get("id"), db = env.DB;
  if (id !== null && !validId(id)) return fail("Unknown design.",404);
  try { await ensurePlaymatTables(db); } catch { return fail("Unable to load designs.",503); }

  if (request.method === "GET") {
    if (url.searchParams.has("image")) {
      const size = url.searchParams.get("image") === "large" ? "large" : "small";
      const row = await db.prepare("SELECT data FROM playmat_images WHERE design_id=? AND size=?").bind(id || "",size).first();
      return row ? new Response(decodeImage(row.data),{ headers:{ "Content-Type":"image/jpeg","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff" } }) : fail("Not found",404);
    }
    const { results } = await db.prepare("SELECT * FROM playmat_designs ORDER BY updated_at DESC,id LIMIT 500").all();
    return json({ designs:results.map(readRow) });
  }

  if (request.headers.get("Origin") !== url.origin) return fail("Use the Pocket Retro admin page.",403);
  const existing = id ? await db.prepare("SELECT * FROM playmat_designs WHERE id=?").bind(id).first() : null;

  if (request.method === "DELETE") {
    if (!existing) return fail("Unknown design.",404);
    await db.batch([
      db.prepare("DELETE FROM playmat_images WHERE design_id=?").bind(id),
      db.prepare("DELETE FROM playmat_designs WHERE id=?").bind(id),
    ]);
    return json({ ok:true });
  }

  if (request.method !== "POST") return fail("Method not allowed",405);
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("Content-Type") || "") || Number(request.headers.get("Content-Length")) > maxBody) return fail("That image is too large.",413);
  let design, images, target;
  try {
    const input = await request.json();
    design = cleanDesign(input);
    images = input.images ? cleanImages(input.images) : null;
    if (id && !existing && !isBuiltIn(id)) return fail("Unknown design.",404);
    if (!images && !existing?.image_version && !(id && isBuiltIn(id))) return fail("Add the artwork image.");
    target = id || await uniqueId(db,design.name);
  } catch (error) { return fail(error instanceof SyntaxError ? "Invalid request." : error.message); }
  try { await saveDesign(db,target,design,images,existing); } catch { return fail("Unable to save. Try again.",503); }
  return json({ ok:true,id:target });
}

export const onRequest = context => managePlaymats(context);
