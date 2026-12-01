/* Pocket Retro November storefront announcements, shipping, policies, checkout offers. */
(()=>{
 'use strict';
 const $=s=>document.querySelector(s);
 const E=(tag,cls,txt)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(txt!==undefined)node.textContent=txt;return node};
 let estimateKey, estimateTimer, estimateState;
 const dollars=c=>'$'+(Math.max(0,c)/100).toFixed(2)+' CAD';
 function installBar(){
   if($('#pr-announcements'))return;
   const bar=E('aside','pr-announcements');bar.id='pr-announcements';
   bar.setAttribute('aria-label','Pocket Retro offers and updates');
   const items=[
     ['Free tracked shipping on orders $100 CAD+','#shipping'],
     ['Case + 2 protectors for $10 with any device','#pr-edition-shop'],
     ['Dual RAM Edition · Now available in our catalogue · Stock currently sold out','#pr-edition-shop'],
     ['Selected No Box consoles · Extra 10% off','#shop'],
     ['Refer a friend: Earn a $5 store voucher','#referrals']
   ];
   const track=E('div','pr-announcement-track');
   const makeGroup=(clone)=>{
     const group=E('div','pr-announcement-group');
     if(clone){group.setAttribute('aria-hidden','true');group.inert=true;}
     for(const [name,href] of items){
       const a=E('a','pr-announcement',name);a.href=href;
       if(clone){a.tabIndex=-1;}
       group.append(a);
     }
     return group;
   };
   track.append(makeGroup(false),makeGroup(true));
   bar.append(track);document.body.prepend(bar);
 }

 function installInfo(){
   if($('#shipping'))return;
   const reference=$('#reviews')||$('footer');if(!reference)return;
   const wrap=E('section','pr-info-sections');wrap.id='shipping';
   wrap.innerHTML=`
     <div class="pr-policy-heading"><span>DELIVERY & PEACE OF MIND</span><h2>Shipping, returns & support</h2><p>Clear pricing, tracked shipping and straightforward hardware coverage.</p></div>
     <div class="pr-shipping-grid">
       <article><span>CANADA</span><strong>$10</strong><p>Flat tracked shipping</p></article>
       <article><span>UNITED STATES</span><strong>$15</strong><p>Flat tracked shipping</p></article>
       <article><span>INTERNATIONAL</span><strong>$22</strong><p>Flat tracked shipping</p></article>
     </div>
     <p class="pr-free-ship">Free tracked shipping when your order subtotal reaches $100 CAD, after product discounts, before RETRO5 (after other vouchers). Prices in CAD.</p>
     <div class="pr-policy-grid"><article id="returns"><h3>Damaged or defective on arrival?</h3><p>If your item arrives damaged or defective, you are entitled to a 100% refund upon providing video evidence of the issue. Please contact us so we can review the issue and arrange the refund. Your statutory consumer rights are not affected.</p></article>
     <article id="warranty"><h3>1-year hardware guarantee</h3><p>Every device includes a one-year guarantee against manufacturing-related hardware defects, including faulty buttons and display defects such as dead pixels. SD card and SD card-related issues are excluded.</p><p>Accidental damage, drops, liquid damage, and modified or altered devices are not covered by this voluntary hardware guarantee. This does not limit rights provided by applicable law.</p></article></div>
     <div class="pr-referrals" id="referrals"><div><span>SHARE THE NOSTALGIA</span><h3>Refer a friend. Get $5.</h3><p>Refer someone to Pocket Retro. Once their purchase is completed, claim a single-use $5 voucher for any product in our store. Vouchers are issued after we verify the referral sale, and may be entered at checkout.</p></div><a href="#checkout">Redeem at checkout</a></div>`;
   reference.before(wrap);
   const nav=$('header nav');if(nav&&!nav.querySelector('a[href="#shipping"]')){
      const link=E('a','','Shipping & Returns');link.href='#shipping';nav.append(link);
   }
 }
 function installCheckout(){
   const form=$('#orderForm');if(!form||$('#pr-checkout-options'))return;
   const submit=$('#submit');if(!submit)return;
   const opts=E('div','pr-checkout-options');opts.id='pr-checkout-options';
   opts.innerHTML=`<label class="pr-voucher-field">Coupon or Promo Code (optional)<input name="voucher_code" id="pr-voucher-code" maxlength="32" autocomplete="off" placeholder="RETRO5 or referral voucher" aria-describedby="pr-shipping-preview"><small>One code per order. RETRO5 stacks with sales and preserves qualifying free shipping.</small></label>
     <p class="pr-shipping-preview" id="pr-shipping-preview" role="status"></p>`;
   submit.before(opts);
   const country=form.elements.country;
   if(country && !form.querySelector('#pr-other-country')){
     const otherOption=Array.from(country.options).find(o=>o.value==='OTHER');
     if(otherOption)otherOption.textContent='Other country (enter country code)';
     const more=E('label','pr-other-country');more.textContent='Two-letter country code (international)';more.hidden=true;
     const input=E('input');input.id='pr-other-country';input.name='other_country';input.maxLength=2;input.placeholder='e.g. JP';input.setAttribute('pattern','[A-Za-z]{2}');
     more.append(input);country.closest('label')?.after(more);
     country.addEventListener('change',()=>{more.hidden=country.value!=='OTHER';input.required=!more.hidden;updateEstimate()});
   }
   opts.querySelector('#pr-voucher-code').addEventListener('input',()=>updateEstimate());
   form.querySelector('#pr-other-country')?.addEventListener('input',()=>updateEstimate());
   form.addEventListener('change',()=>updateEstimate());
   form.addEventListener('submit',event=>{
     if(!Object.values(cart).some(qty=>qty>0))return;
     updateEstimate();
     if(estimateState==='ready')return;
     event.preventDefault();
     event.stopImmediatePropagation();
     if(estimateState==='failed')updateEstimate(true);
   },true);
   const initial=window.renderCart;
   if(typeof initial==='function'){
     window.renderCart=function(...args){const result=initial.apply(this,args);updateEstimate();return result};
   }
   updateEstimate();
 }
 function updateEstimate(retry=false){
   const preview=$('#pr-shipping-preview');
   const form=$('#orderForm');
   const voucherCode=$('#pr-voucher-code').value.trim().toUpperCase();
   const selectedCountry=form.elements.country.value;
   const country=selectedCountry==='OTHER'
     ? form.elements.other_country.value.trim().toUpperCase() : selectedCountry;
   const items=Object.entries(cart).filter(([,qty])=>qty>0).map(([id,qty])=>({id,qty}));
   const body=JSON.stringify({country,items,voucher_code:voucherCode});
   if(!retry && estimateKey?.body===body)return;

   clearTimeout(estimateTimer);
   const key={body};
   estimateKey=key;
   estimateState='pending';
   if(!items.length){
     preview.textContent='';
     return;
   }
   if(!/^[A-Z]{2}$/.test(country)){
     preview.textContent='Enter a two-letter country code to estimate shipping.';
     return;
   }
   preview.textContent=voucherCode ? 'Checking referral voucher and shipping…' : 'Estimating shipping…';
   estimateTimer=setTimeout(async()=>{
     try{
       const response=await fetch('/api/checkout-estimate',{
         method:'POST',
         headers:{'Content-Type':'application/json'},
         body
       });
       const quote=await response.json();
       if(estimateKey!==key)return;
       if(!response.ok)throw new Error(quote.error);
       estimateState=quote.voucher_error ? 'invalid' : 'ready';
       const shipping=quote.shipping_cents===0 ? 'Free tracked shipping' : dollars(quote.shipping_cents);
       const voucher=quote.voucher_error
         ? quote.voucher_error+'. Remove or replace the code to continue. '
         : quote.voucher_cents ? (voucherCode==='RETRO5'?'Promo discount: ':'Referral discount: ')+dollars(quote.voucher_cents)+'. ' : '';
       preview.textContent=voucher+'Estimated subtotal: '+dollars(quote.subtotal_cents)
         +'. Estimated shipping'+(quote.voucher_error?' without voucher':'')+': '+shipping+'.';
     }catch{
       if(estimateKey!==key)return;
       estimateState='failed';
       preview.textContent='Shipping estimate unavailable. Select “Reserve items & continue” to retry the estimate.';
     }
   },250);
 }
 function init(){installBar();installInfo();installCheckout();}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
