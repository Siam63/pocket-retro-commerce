import { json,fail,requireAdmin } from '../../_lib.js';
import { ensureStore2026 } from '../../_store2026.js';
export async function onRequestGet({request,env}) {
  try {
    await requireAdmin(request,env);await ensureStore2026(env.DB);
    const list=await env.DB.prepare('SELECT code,created_at,redeemed_order_id,note FROM referral_vouchers ORDER BY created_at DESC LIMIT 100').all();
    return json({vouchers:list.results});
  } catch { return fail('Unauthorized',401); }
}
export async function onRequestPost({request,env}) {
  try {
    await requireAdmin(request,env);await ensureStore2026(env.DB);
    const data=await request.json();
    if(typeof data.note!=='string'||data.note.length>120||!data.verified_sale)
      return fail('Confirm the completed referral sale first',400);
    const code='PR5-'+crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase();
    await env.DB.prepare('INSERT INTO referral_vouchers(code,created_at,note) VALUES(?,?,?)')
      .bind(code,Math.floor(Date.now()/1000),data.note.trim()).run();
    return json({code,value_cents:500});
  }catch(err){return fail(err.message==='Unauthorized'?'Unauthorized':'Could not issue voucher',err.message==='Unauthorized'?401:400);}
}
