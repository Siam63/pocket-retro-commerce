import {json,fail,now} from '../_lib.js';
export async function onRequestPost({request,env}){
 const d=await request.json().catch(()=>null);if(!d||d.website)return fail('Invalid message');
 for(const [k,max] of Object.entries({first_name:80,last_name:80,email:180,subject:120,description:3000}))if(typeof d[k]!=='string'||!d[k].trim()||d[k].length>max)return fail('Complete all fields');
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email))return fail('Invalid email');
 try{await env.DB.prepare('CREATE TABLE IF NOT EXISTS contact_messages(id TEXT PRIMARY KEY, first_name TEXT,last_name TEXT,email TEXT,subject TEXT,description TEXT,created_at INTEGER)').run();await env.DB.prepare('INSERT INTO contact_messages VALUES(?,?,?,?,?,?,?)').bind(crypto.randomUUID(),d.first_name.trim(),d.last_name.trim(),d.email.trim(),d.subject.trim(),d.description.trim(),now()).run();return json({ok:true});}catch{return fail('Unable to save message',503);}
}
