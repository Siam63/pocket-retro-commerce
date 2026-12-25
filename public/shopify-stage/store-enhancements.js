/* Pocket Retro storefront announcements, shipping, and policies. */
(()=>{
 'use strict';
 const $=s=>document.querySelector(s);
 const E=(tag,cls,txt)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(txt!==undefined)node.textContent=txt;return node};
 function installInfo(){
   if($('#shipping'))return;
   const reference=$('#reviews')||$('footer');if(!reference)return;
   const wrap=E('section','pr-info-sections');wrap.id='shipping';
   wrap.innerHTML=`
     <div class="pr-policy-heading"><span>DELIVERY & PEACE OF MIND</span><h2>Shipping, returns & support</h2><p>Clear pricing, tracked shipping and straightforward hardware coverage.</p></div>
     <div class="pr-shipping-grid">
       <article data-free-shipping><span>CANADA STANDARD</span><strong>$12 CAD</strong><p>Tracked Standard below $150 CAD</p></article>
       <article><span>CANADA EXPRESS</span><strong>$20 CAD</strong><p>Tracked Express</p></article>
       <article><span>OUTSIDE CANADA</span><strong>Not yet</strong><p>Online orders ship within Canada only</p></article>
     </div>
     <p class="pr-free-ship" data-free-shipping>Canadian orders usually arrive in about 2 weeks (9 to 10 business days). Canadian standard shipping is free at $150 CAD or more. We do not ship online orders outside Canada right now. Shopify confirms tracked shipping methods, rates and discounts at checkout.</p>
     <p>Accessories ship free within Canada, directly from our fulfilment partner. Allow 1 to 3 weeks. They arrive separately from consoles.</p>
     <div class="pr-policy-grid"><article id="returns"></article>
     <article id="warranty"><h3>1-year hardware guarantee</h3><p>Every device includes a one-year guarantee against manufacturing-related hardware defects, including faulty buttons and display defects such as dead pixels. SD card and SD card-related issues are excluded.</p><p>Accidental damage, drops, liquid damage, and modified or altered devices are not covered by this voluntary hardware guarantee. This does not limit rights provided by applicable law.</p></article></div>
     <div class="pr-referrals" id="referrals"><div><h3>Existing referrals and vouchers</h3><p>Contact us about an existing referral or a $5 voucher issued before the move to Shopify.</p></div><a href="/contact">Contact Pocket Retro</a></div>`;
   reference.before(wrap);
   const nav=$('header nav');if(nav&&!nav.querySelector('a[href="#shipping"]')){
      const link=E('a','','Shipping & Returns');link.href='#shipping';nav.append(link);
   }
 }
 function init(){installInfo();}
 if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init,{once:true});
 else init();
})();
