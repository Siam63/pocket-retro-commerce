/* Holiday 2026: one card per colour, per-card edition toggle, clear price markdowns.
 * The existing store.js cart and server-side D1 checkout are retained.
 */
(() => {
  'use strict';
  const COLOURS = [
    ['blue','Sapphire Blue'],['green','Emerald Green'],['white','Frost White'],
    ['purple','Amethyst Purple'],['black','Vanta Black'],['red','Volcanic Red'],['orange','Solar Orange'],
    ['lake-blue','Lake Blue']
  ];
  const PRICES = {
    blue:[5499,6499],green:[5499,6499],white:[5499,6499],purple:[5999,6999],
    black:[5999,6999],tblack:[5999,6999],red:[6499,7499],orange:[5999,6999],
    'blue-dual':[6499,7999],'green-dual':[6499,7999],'white-dual':[6499,7999],
    'purple-dual':[6999,8499],'black-dual':[6999,8499],'lake-blue-dual':[6999,8499],
    'red-dual':[7499,8999]
  };
  const END = Date.parse('2027-01-01T05:00:00Z');
  const money = cents => '$'+(Math.round(Number(cents||0))/100).toFixed(2);
  const byId = (p) => String(p?.id||'').toLowerCase();
  const safe = str => String(str??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const safeImage = str => typeof str === 'string' && /^\/(?!\/)[\w./%-]+$/.test(str) && !str.includes('..') ? str : '';
  const colour = p => {
    const id=byId(p);if(id==='tblack')return 'black';
    return COLOURS.find(([c])=>id===c||id===c+'-dual')?.[0] || null;
  };
  const isConsole = p => Boolean(colour(p));
  const edition = p => byId(p).endsWith('-dual')?'dual':'standard';
  // pocket-retro-catalogue-ratings-v1: same figures for every colour of an edition.
  function catalogueRating(dual){
    const score=dual?'5.0':'4.8', count=dual?'104':'47';
    const a11y=dual?'5 out of 5 stars based on 104 ratings':'4.8 out of 5 stars based on 47 ratings';
    return `<div class="pr-catalogue-rating" role="img" aria-label="${a11y}"><span class="pr-catalogue-rating-stars${dual?'':' pr-catalogue-rating-stars-standard'}" aria-hidden="true">★★★★★</span><strong>${score}</strong><span>(${count})</span></div>`;
  }
  const holidayActive = () => Date.now()<END;
  const selectedEdition = new Map();
  function info(p,extra=0) {
    const pair=PRICES[byId(p)];
    const sale=holidayActive() && pair && Number(p?.price_cents)===pair[0];
    const original=p.original_price_cents ?? (sale && p.list_cents==null ? pair[1] : null);
    const noBox=Boolean(p?.no_box===true||Number(p?.no_box)===1);
    const noBoxCents=noBox ? Math.round(Number(p.price_cents)*0.1) : 0;
    const price=Number(p?.price_cents||0)+extra-noBoxCents;
    const percent=original?Math.round((Number(original)-Number(p.price_cents))*100/Number(original)):0;
    return {price,original:original?Number(original)+extra:null,percent,noBox,noBoxCents};
  }
  function priceHTML(p,extra=0) {
    const v=info(p,extra);
    return `<span class="pr-holiday-price">${v.original?`<s aria-label="Original price ${money(v.original)}">${money(v.original)}</s>`:''}<strong>${money(v.price)} CAD</strong>${v.percent?`<span class="pr-holiday-discount">${v.percent}% OFF</span>`:''}${v.noBox?'<span class="pr-no-box-tag">NO BOX · EXTRA 10% OFF</span>':''}</span>`;
  }
  function productCard(p,c,hasStandard,hasDual) {
    const stock=Number(p.stock)||0, sold=stock<=0;
    const best=['purple','black'].includes(c);
    const toggles=hasStandard&&hasDual?
      `<div class="pr-card-editions" role="group" aria-label="Select RAM edition for ${safe(c)}"><button type="button" data-colour="${c}" data-card-edition="standard" aria-pressed="${edition(p)==='standard'}">Single RAM</button><button type="button" data-colour="${c}" data-card-edition="dual" aria-pressed="${edition(p)==='dual'}">Dual RAM</button></div>`:
      `<div class="pr-card-editions pr-single-choice" role="group" aria-label="RAM edition"><span>${edition(p)==='dual'?'Dual RAM only':'Single RAM'}</span></div>`;
    return `<article class="product pr-holiday-card" data-variant="${safe(p.id)}">${best?'<span class="pr-best-seller">Best Seller!</span>':''}${info(p).noBox?'<span class="pr-condition-badge">No Box</span>':''}<img src="${safe(safeImage(p.image))}" alt="${safe(p.name)}" loading="lazy"><h3>${safe(COLOURS.find(x=>x[0]===c)?.[1]||p.name)}</h3>${catalogueRating(edition(p)==='dual')}<p class="pr-card-desc">${edition(p)==='dual'?'Dual RAM · ArkOS 2.0 · 64GB':'Single RAM · 15,000+ games · 16GB'}</p><div class="price">${priceHTML(p)}</div><span class="stock ${sold?'sold':''}">${sold?'SOLD OUT':stock+' AVAILABLE'}</span>${toggles}<button class="primary" type="button" data-add="${safe(p.id)}" ${sold?'disabled':''}>${sold?'SOLD OUT':'Add to Cart'}</button></article>`;
  }
  function accessoryCard(p){
    const stock=Number(p.stock)||0,sold=stock<=0;
    return `<article class="product pr-holiday-card pr-accessory-card"><img src="${safe(safeImage(p.image))}" alt="${safe(p.name)}" loading="lazy"><h3>${safe(p.name)}</h3><p>${safe(p.description)}</p><div class="price">${priceHTML(p)}</div><span class="stock ${sold?'sold':''}">${sold?'SOLD OUT':stock+' AVAILABLE'}</span><button type="button" class="primary" data-add="${safe(p.id)}" ${sold?'disabled':''}>${sold?'SOLD OUT':'Add to Cart'}</button></article>`;
  }
  function renderGroupedShop(){
    if(typeof products==='undefined'||!Array.isArray(products)||!document.getElementById('products'))return;
    const byColour=new Map();
    for(const p of products){
      const c=colour(p);if(!c)continue;
      if(!byColour.has(c))byColour.set(c,{});
      byColour.get(c)[edition(p)]=p;
    }
    const cards=[];
    for(const [c] of COLOURS){
      const variant=byColour.get(c);if(!variant)continue;
      const selected=selectedEdition.get(c)||(variant.standard?'standard':'dual');
      if(!variant[selected])selectedEdition.set(c,variant.standard?'standard':'dual');
      const current=variant[selectedEdition.get(c)||selected] || variant.standard || variant.dual;
      cards.push(productCard(current,c,Boolean(variant.standard),Boolean(variant.dual)));
    }
    for(const p of products)if(!isConsole(p))cards.push(accessoryCard(p));
    const grid=document.getElementById('products');grid.innerHTML=cards.join('');
    grid.querySelectorAll('[data-card-edition]').forEach(b=>b.addEventListener('click',()=>{
      selectedEdition.set(b.dataset.colour,b.dataset.cardEdition);renderGroupedShop();
    }));
    grid.querySelectorAll('[data-add]').forEach(button=>button.addEventListener('click',()=>{
      const p=products.find(x=>x.id===button.dataset.add);
      if(!p||typeof cart==='undefined'||typeof renderCart!=='function')return;
      if(Number(cart[p.id]||0)<Number(p.stock||0))cart[p.id]=Number(cart[p.id]||0)+1;
      renderCart();
    }));
    if(typeof renderCart==='function')renderCart();
  }
  function decorateEdition(node,p,extra){
    if(!node||!p)return;
    let wrapper=node.closest('.pr-ed-price-stack');
    if(!wrapper){wrapper=document.createElement('div');wrapper.className='pr-ed-price-stack';node.before(wrapper);wrapper.append(node);}
    let side=wrapper.querySelector('.pr-ed-holiday-original');
    if(!side){side=document.createElement('div');side.className='pr-ed-holiday-original';wrapper.prepend(side);}
    const v=info(p,extra);
    side.innerHTML=v.original?`<s>${money(v.original)}</s> <span>${v.percent}% OFF · Holiday Sale</span>`:'';
    if(v.noBox)side.innerHTML+=' <span class="pr-no-box-tag">NO BOX · EXTRA 10% OFF</span>';
    node.textContent=money(v.price)+' CAD';
  }
  function decorateGallery(node,p){
    if(!node||!p)return;
    node.innerHTML=priceHTML(p);
  }
  function installBanner(){
    if(document.getElementById('pr-holiday-banner'))return;
    const banner=document.createElement('div');banner.id='pr-holiday-banner';
    banner.innerHTML='<a href="#shipping" class="pr-highlight-free-ship">FREE TRACKED SHIPPING ON ORDERS $100+ CAD</a><div class="pr-sale-timer" id="pr-sale-timer"><span>HOLIDAY SALE ENDS JAN 1</span><strong id="pr-timer-digits" aria-live="off">--d --h --m --s</strong></div>';
    const announcements=document.getElementById('pr-announcements');
    if(announcements)announcements.after(banner);else document.querySelector('header')?.before(banner);
    const update=()=>{
      const timer=document.getElementById('pr-sale-timer'),digits=document.getElementById('pr-timer-digits');
      if(!timer||!digits)return;
      let n=Math.max(0,END-Date.now());if(!n){timer.hidden=true;return;}
      const days=Math.floor(n/86400000);n%=86400000;
      const hours=Math.floor(n/3600000);n%=3600000;
      const minutes=Math.floor(n/60000);n%=60000;
      digits.textContent=`${days}d ${String(hours).padStart(2,'0')}h ${String(minutes).padStart(2,'0')}m ${String(Math.floor(n/1000)).padStart(2,'0')}s`;
    };
    update();window.setInterval(update,1000);
  }
  function init(){
    window.PRHoliday={decorateEdition,decorateGallery,info,priceHTML};
    // Reuse the original cart and lifecycle rather than replacing checkout logic.
    if(typeof render==='function')render=renderGroupedShop;
    installBanner();
    if(typeof products!=='undefined'&&products.length)renderGroupedShop();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
