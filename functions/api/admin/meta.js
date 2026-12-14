import {now, requireAdmin} from "../../_lib.js";
import {drainMeta, metaRequestConfig, metaResponse, safeAction} from "../../_meta.js";

const periods={daily:1,weekly:7,monthly:30,yearly:365};

export async function onRequestGet({request,env}) {
  try { await requireAdmin(request,env); } catch { return metaResponse({},401); }
  const period = new URL(request.url).searchParams.get("period");
  const since=now()-(Object.hasOwn(periods,period) ? periods[period] : 7)*86400;
  try {
    const [metrics,traffic,delivery] = await env.DB.batch([
      env.DB.prepare(`SELECT name,currency,COUNT(*) AS events,COUNT(DISTINCT visit_id) AS sessions,
        SUM(CASE WHEN source IS NOT NULL OR campaign IS NOT NULL THEN cents ELSE 0 END) AS attributed_cents
        FROM meta_events WHERE occurred>=? AND test=0 GROUP BY name,currency`).bind(since),
      env.DB.prepare(`SELECT source,campaign,COUNT(*) AS views FROM meta_events WHERE occurred>=? AND name='PageView'
        AND test=0 AND (source IS NOT NULL OR campaign IS NOT NULL) GROUP BY source,campaign ORDER BY views DESC LIMIT 100`).bind(since),
      env.DB.prepare("SELECT state,test,COUNT(*) AS events FROM meta_events WHERE occurred>=? GROUP BY state,test").bind(since),
    ]);
    return metaResponse({enabled:Boolean(metaRequestConfig(env,request)),metrics:metrics.results,traffic:traffic.results,delivery:delivery.results});
  } catch { return metaResponse({enabled:false,error:"Tracking storage is unavailable."},503); }
}

export async function onRequestPost({request,env}) {
  if (!safeAction(request)) return metaResponse({},403);
  try { await requireAdmin(request,env); } catch { return metaResponse({},401); }
  const config=metaRequestConfig(env,request);
  if (!config) return metaResponse({},409);
  try {
    return metaResponse({processed:await drainMeta(env)});
  } catch { return metaResponse({},503); }
}
