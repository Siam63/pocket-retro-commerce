import {json,fail,requireAdmin} from '../../_lib.js';
export async function onRequestGet({request,env}){
 try{await requireAdmin(request,env);}catch{return fail('Unauthorized',401);}
 try{await env.DB.prepare('CREATE TABLE IF NOT EXISTS contact_messages(id TEXT PRIMARY KEY, first_name TEXT,last_name TEXT,email TEXT,subject TEXT,description TEXT,created_at INTEGER)').run();return json({messages:(await env.DB.prepare('SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT 100').all()).results});}catch{return fail('Unable to load messages',503);}
}
