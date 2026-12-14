import {now} from "../../_lib.js";
import {allowMetaRequest, changeConsent, clientIP, consentSession, deliverMeta, eventPayload, metaRequestConfig,
  metaData, metaResponse, saveMetaEvent, sanitizeAttribution, smallJSON, sourceURL, validReference} from "../../_meta.js";

const events = new Set(["PageView","ViewContent","AddToCart","RemoveFromCart","InitiateCheckout","Search"]);

export function onRequestGet({env,request}) {
  return metaResponse({enabled:Boolean(metaRequestConfig(env,request))});
}

export async function onRequestPost({request,env,waitUntil}) {
  const input = await smallJSON(request);
  if (!input || typeof input !== "object") return metaResponse({},400);
  try {
    const config = metaRequestConfig(env,request);
    if (input.action === "consent" && input.accept === false) return await changeConsent(request,env,input);
    if (!config) return metaResponse({active:false});
    if (!await allowMetaRequest(env,request,"browser",120)) return metaResponse({},429);
    if (input.action === "consent") return await changeConsent(request,env,input);
    const url = sourceURL(request,input.path);
    if (!events.has(input.name) || !validReference(input.id) || !url) return metaResponse({},400);
    const session = await consentSession(request,env);
    const agent = request.headers.get("user-agent")?.slice(0,512);
    if (!session || !agent) return metaResponse({},403);
    const ids = sanitizeAttribution({fbp:input.fbp,fbc:input.fbc});
    if (Object.keys(ids).length) {
      await env.DB.prepare("UPDATE meta_sessions SET attribution=json_patch(attribution,?) WHERE id=? AND expires>?")
        .bind(JSON.stringify(ids),session.id,now()).run();
      session.attribution=JSON.stringify({...JSON.parse(session.attribution),...ids});
    }
    const payload = eventPayload({name:input.name,id:input.id,time:now(),url,agent,ip:clientIP(request),session,data:metaData(input.data)});
    await saveMetaEvent(env,session,payload,validReference(input.visit) ? input.visit : null);
    waitUntil(deliverMeta(env,input.id).catch(()=>console.warn("meta tracking: queue unavailable")));
    return metaResponse({},202);
  } catch { return metaResponse({},503); }
}
