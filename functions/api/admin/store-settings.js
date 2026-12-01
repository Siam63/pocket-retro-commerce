import {json,fail,requireAdmin} from '../../_lib.js';
import {ensureStore2026,isStorePaused} from '../../_store2026.js';
export async function onRequestGet({request,env}) {
  try{await requireAdmin(request,env);await ensureStore2026(env.DB);
    return json({paused:await isStorePaused(env.DB)});
  }catch{return fail('Unauthorized',401);}
}
export async function onRequestPatch({request,env}) {
  try{await requireAdmin(request,env);await ensureStore2026(env.DB);
    const data=await request.json();
    if(typeof data.paused!=='boolean')return fail('Invalid setting');
    await env.DB.prepare("UPDATE pr_store_settings SET value=? WHERE key='store_paused'").bind(data.paused?'1':'0').run();
    return json({paused:data.paused});
  }catch{return fail('Unauthorized or invalid update',401);}
}
