/* Pocket Retro storefront announcements, shipping, and policies. */
(()=>{
 'use strict';
 const $=s=>document.querySelector(s);
 const E=(tag,cls,txt)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(txt!==undefined)node.textContent=txt;return node};
 function installBar(){
   if($('#pr-announcements'))return;
   const bar=E('aside','pr-announcements');bar.id='pr-announcements';
   bar.setAttribute('aria-label','Pocket Retro offers and updates');
   const items=[
     ['Compare Lite, Standard and Dual RAM','#pr-edition-shop'],
     ['See the R36S in our gallery','#pr-gallery'],
     ['Shipping and returns','#shipping']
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
       <article><span>CANADA</span><strong>$12 CAD</strong><p>Flat Rate - Tracked Shipping</p></article>
       <article><span>UNITED STATES</span><strong>$15 CAD</strong><p>Flat Rate - Tracked Shipping</p></article>
       <article><span>INTERNATIONAL</span><strong>$24 CAD</strong><p>Flat Rate - Tracked Shipping</p></article>
     </div>
     <p class="pr-free-ship">The planned Canadian free-shipping threshold is $100 CAD. International availability is subject to confirmation. Shopify confirms available tracked shipping methods, rates and discounts for your destination at checkout.</p>
     <div class="pr-policy-grid"><article id="returns"><h3>Damaged or defective on arrival?</h3><p>If your item arrives damaged or defective, you are entitled to a 100% refund upon providing video evidence of the issue. Please contact us so we can review the issue and arrange the refund. Your statutory consumer rights are not affected.</p></article>
     <article id="warranty"><h3>1-year hardware guarantee</h3><p>Every device includes a one-year guarantee against manufacturing-related hardware defects, including faulty buttons and display defects such as dead pixels. SD card and SD card-related issues are excluded.</p><p>Accidental damage, drops, liquid damage, and modified or altered devices are not covered by this voluntary hardware guarantee. This does not limit rights provided by applicable law.</p></article></div>
     <div class="pr-referrals" id="referrals"><div><h3>Existing referrals and vouchers</h3><p>Contact us about an existing referral or a $5 voucher issued before the move to Shopify.</p></div><a href="/contact">Contact Pocket Retro</a></div>`;
   reference.before(wrap);
   const nav=$('header nav');if(nav&&!nav.querySelector('a[href="#shipping"]')){
      const link=E('a','','Shipping & Returns');link.href='#shipping';nav.append(link);
   }
 }
 function init(){installBar();installInfo();}
 if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init,{once:true});
 else init();
})();
