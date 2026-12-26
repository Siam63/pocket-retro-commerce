import { decodeImage, validId } from "../_playmat-designs.js";

const missing = () => new Response("Not found",{ status:404,headers:{ "Cache-Control":"no-store" } });

export async function onRequestGet({ request,env }) {
  const query = new URL(request.url).searchParams, id = query.get("id"), size = query.get("size") === "small" ? "small" : "large";
  if (!validId(id)) return missing();
  try {
    const row = await env.DB.prepare("SELECT i.data FROM playmat_images i JOIN playmat_designs d ON d.id=i.design_id WHERE d.id=? AND i.size=? AND d.status='live'").bind(id,size).first();
    if (!row) return missing();
    // Short enough that an unpublished design disappears within the hour.
    return new Response(decodeImage(row.data),{ headers:{ "Content-Type":"image/jpeg","Cache-Control":"public, max-age=3600","X-Content-Type-Options":"nosniff" } });
  } catch { return missing(); }
}
