import {capiPreviewOrigin,inspectCapiPreviewShop,isCheckoutReviewPreview} from "../../_meta-shopify-preview.js";
import {now, requireAdmin} from "../../_lib.js";
import {drainMeta, metaDeliveryStatus, metaRequestConfig, metaResponse, probeMetaConnection, smallJSON} from "../../_meta.js";

const periods={daily:1,weekly:7,monthly:30,yearly:365};

export async function onRequestGet({request,env}) {
  try { await requireAdmin(request,env); } catch { return metaResponse({},401); }
  const period = new URL(request.url).searchParams.get("period");
  const since=now()-(Object.hasOwn(periods,period) ? periods[period] : 7)*86400;
  try {
    const config=metaRequestConfig(env,request);
    const [metrics,traffic] = await env.DB.batch([
      env.DB.prepare(`SELECT name,currency,COUNT(*) AS events,COUNT(DISTINCT visit_id) AS sessions,
        SUM(CASE WHEN source IS NOT NULL OR campaign IS NOT NULL THEN cents ELSE 0 END) AS attributed_cents
        FROM meta_events WHERE occurred>=? AND test=0 GROUP BY name,currency`).bind(since),
      env.DB.prepare(`SELECT source,campaign,COUNT(*) AS views FROM meta_events WHERE occurred>=? AND name='PageView'
        AND test=0 AND (source IS NOT NULL OR campaign IS NOT NULL) GROUP BY source,campaign ORDER BY views DESC LIMIT 100`).bind(since),
    ]);
    return metaResponse({enabled:Boolean(config),metrics:metrics.results,traffic:traffic.results,...await metaDeliveryStatus(env,config,since)});
  } catch { return metaResponse({enabled:false,error:"Tracking storage is unavailable."},503); }
}

export async function onRequestPost({request,env}) {
  const input=await smallJSON(request);
  if (!input || (input.limit!==undefined && (!Number.isInteger(input.limit) || input.limit<1 || input.limit>8))) return metaResponse({error:"Invalid retry request."},400);
  try { await requireAdmin(request,env); } catch { return metaResponse({},401); }
  if (input.action==="shopify-preview") {
    if (new URL(request.url).origin!==capiPreviewOrigin && !isCheckoutReviewPreview(request,env)) return metaResponse({},404);
    return metaResponse(await inspectCapiPreviewShop(request,env));
  }
  const config=metaRequestConfig(env,request);
  if (!config) return metaResponse({error:"Tracking is disabled for this environment."},409);
  if (input.action==="probe") {
    if (!config.test) return metaResponse({error:"The connectivity probe is available in Test Events mode only."},409);
    const result=await probeMetaConnection(config);
    console.info("meta tracking: connectivity",result);
    return metaResponse(result);
  }
  try {
    return metaResponse(await drainMeta(env,{limit:input.limit}));
  } catch { return metaResponse({error:"The delivery queue could not be processed."},503); }
}
