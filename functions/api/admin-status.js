import {json,requireAdmin} from '../_lib.js';
export async function onRequestGet({request,env}){
 try {await requireAdmin(request,env);return json({authenticated:true});}
 catch{return json({authenticated:false});}
}
