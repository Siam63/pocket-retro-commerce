import { ensurePlaymatTables, isBuiltIn, readRow } from "../_playmat-designs.js";

// Public list of published designs. Rights notes stay private.
export async function onRequestGet({ env }) {
  try {
    await ensurePlaymatTables(env.DB);
    const { results } = await env.DB.prepare("SELECT id,name,line,tags,status,price_cad,price_usd,image_version FROM playmat_designs ORDER BY created_at DESC,id LIMIT 300").all();
    const rows = results.map(readRow);
    const amount = cents => cents === null ? undefined : { regular:cents/100,stitched:cents/100 };
    return Response.json({
      hidden: rows.filter(row=>row.status !== "live" && isBuiltIn(row.id)).map(row=>row.id),
      designs: rows.filter(row=>row.status === "live" && (row.image_version || isBuiltIn(row.id))).map(row=>({
        id:row.id,name:row.name,line:row.line,tags:row.tags,
        pricing:{ CAD:amount(row.price_cad),USD:amount(row.price_usd) },
        image:row.image_version ? `/api/playmat-image?id=${row.id}&v=${row.image_version}` : undefined,
      })),
    },{ headers:{ "Cache-Control":"public, max-age=30","X-Content-Type-Options":"nosniff" } });
  } catch { return Response.json({ error:"Designs are unavailable." },{ status:503,headers:{ "Cache-Control":"no-store" } }); }
}
