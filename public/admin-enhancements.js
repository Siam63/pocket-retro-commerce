/* Uses the existing Cloudflare Access protected /api/admin routes. */
(()=>{
'use strict';
async function request(path,method='GET',body){
  const r=await fetch(path,{method,headers:{'content-type':'application/json'},body:body?JSON.stringify(body):undefined});
  const j=await r.json();if(!r.ok)throw Error(j.error||'Request failed');return j;
}
function init(){
 if(document.getElementById('pr-admin-extras'))return;
 const panel=document.createElement('section');panel.className='panel';panel.id='pr-admin-extras';
 panel.innerHTML=`<h2>Store availability & referral rewards</h2>
   <p id="pr-store-lock-status">Checking store status…</p>
   <button class="primary" id="pr-pause-store" type="button">Change store availability</button>
   <p>Keep orders paused until you receive and verify your incoming stock. Set the real stock quantities in your product dashboard before reopening.</p>
   <hr><h3>Issue a $5 referral voucher</h3>
   <p>Only issue a voucher after confirming the referred customer completed their purchase.</p>
   <label>Internal reference or note<input id="pr-referral-note" maxlength="120" placeholder="Referred purchase/order number"></label>
   <label><input id="pr-verified-sale" type="checkbox" style="width:auto"> I verified the referral sale was completed</label>
   <button class="primary" type="button" id="pr-create-voucher">Create one-use $5 voucher</button>
   <p id="pr-referral-result" role="status"></p>`;
 document.body.append(panel);
 const status=panel.querySelector('#pr-store-lock-status');let paused=true;
 async function refresh(){try{const d=await request('/api/admin/store-settings');paused=d.paused;
   status.textContent=paused?'STORE PAUSED: All products currently unavailable for checkout.':'STORE OPEN: Available stock can be purchased.';
   panel.querySelector('#pr-pause-store').textContent=paused?'Reopen store':'Pause store';}
   catch(e){status.textContent='Admin login or authorization required: '+e.message;}}
 panel.querySelector('#pr-pause-store').onclick=async()=>{
   if(paused && !confirm('Before reopening, have you entered VERIFIED stock quantities for products actually on hand?'))return;
   if(!paused && !confirm('Pause all checkouts now?'))return;
   try{await request('/api/admin/store-settings','PATCH',{paused:!paused});await refresh();}
   catch(e){status.textContent=e.message;}
 };
 panel.querySelector('#pr-create-voucher').onclick=async()=>{
   const note=panel.querySelector('#pr-referral-note').value;
   const verified_sale=panel.querySelector('#pr-verified-sale').checked;
   const out=panel.querySelector('#pr-referral-result');
   try{const data=await request('/api/admin/referrals','POST',{note,verified_sale});
     out.textContent='Voucher created: '+data.code+' ($5 off one order). Share this code with the referrer.';
     panel.querySelector('#pr-verified-sale').checked=false;
   }catch(e){out.textContent=e.message;}
 };
 refresh();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
;document.addEventListener('DOMContentLoaded',async()=>{const section=document.createElement('section');section.className='panel';const h=document.createElement('h2');h.textContent='Customer messages';section.append(h);document.querySelector('main').append(section);try{const r=await fetch('/api/admin/messages');if(!r.ok)throw Error('Login required');const d=await r.json();for(const m of d.messages){const p=document.createElement('p');p.style.whiteSpace='pre-wrap';p.textContent=`${m.subject}\n${m.first_name} ${m.last_name} · ${m.email}\n${m.description}`;section.append(p);}if(!d.messages.length)section.append('No messages yet.');}catch(e){section.append(e.message);}});
