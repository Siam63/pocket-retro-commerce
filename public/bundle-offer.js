/* Pocket Retro bundle offer — progressive enhancement of the existing cart.
   Uses live D1 products and the original store.js cart. Server calculates savings.
*/
(()=>{
  'use strict';
  const COLORS=[['purple','#906ac0'],['white','#f4f5f3'],['blue','#3b84dd'],['green','#3b9c70'],['black','#272d38'],['red','#d54c55'],['orange','#f38a32'],['yellow','#e9c84c']];
  const IDS=new Set(['purple','white','blue','green','red','tblack','black','orange','yellow']);
  const colourRegex=/\b(purple|white|blue|green|black|red|orange|yellow)\b/i;
  const undesired=/\b(case|accessories|accessory|protector|screen guard|charger)\b/i;
  const money=n=>new Intl.NumberFormat('en-CA',{style:'currency',currency:'CAD'}).format(Number(n)/100);
  const $=(q,from=document)=>from.querySelector(q);
  const element=(tag,cls,content)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(content!==undefined)e.textContent=content;return e;};
  const safeImage=s=>typeof s==='string'&&s.startsWith('/')&&!s.startsWith('//')&&!s.includes('..')&&/^\/[\w./%-]+$/.test(s)?s:'';
  const isDevice=p=>IDS.has(String(p?.id||'').toLowerCase())||(/\bR36S\b/i.test(String(p?.name||''))&&colourRegex.test(String(p?.name||''))&&!undesired.test(String(p?.name||'')));
  const colourOf=p=>{
    const source=`${p?.id||''} ${p?.name||''}`.toLowerCase();
    const found=COLORS.find(([c])=>new RegExp(`\\b${c}\\b`).test(source));
    return found||[String(p?.name||'Console'),'#3079d5'];
  };
  const labelFor=p=>{const name=colourOf(p)[0];return name==='white'?'Solid White':name.charAt(0).toUpperCase()+name.slice(1);};
  const state={data:[],selected:null,updated:0};
  function bundleCounts(items,counts){
    const accessory=items.find(p=>p.id==='bundle');
    if(!accessory||Number(accessory.price_cents)!==1499)return 0;
    const total=items.filter(isDevice).reduce((n,p)=>n+Number(counts[p.id]||0),0);
    return Math.min(total,Number(counts.bundle||0));
  }
  // Keeps the existing cart and checkout in place, while showing the same
  // offer the server will validate. This script never supplies a client price.
  function decorateCart(){
    if(typeof cart==='undefined'||!Array.isArray(products))return;
    const count=bundleCounts(products,cart);
    const list=$('#cart'),total=$('#total');if(!list||!total||count<=0)return;
    const discount=count*499;
    const raw=Object.entries(cart).reduce((sum,[id,q])=>{
      const p=products.find(v=>v.id===id);
      return sum+(p?Number(p.price_cents)*Number(q):0);
    },0);
    const line=element('div','pr-bundle-cart-savings');
    line.append(element('span','','Bundle discount'+(count>1?` × ${count}`:'')),element('strong','',`−${money(discount)}`));
    list.append(line);total.textContent='Subtotal after bundle savings: '+money(Math.max(0,raw-discount))+' CAD';
  }
  function wrapCart(){
    if(typeof renderCart!=='function')return;
    const base=renderCart;
    renderCart=function(...args){const value=base(...args);decorateCart();return value;};
    decorateCart();
  }
  function install(){
    if($('#pr-bundle-offer'))return;
    const collection=$('#shop');if(!collection)return;
    const section=element('section','pr-bundle-offer');section.id='pr-bundle-offer';
    const heading=element('div','pr-bundle-head');
    heading.append(element('span','pr-bundle-eyebrow','THE POCKET RETRO VALUE PACK'));
    heading.append(element('h2','','Build your bundle. Save $4.99.'));
    heading.append(element('p','','Choose your R36S colour and add a carrying case plus two screen protectors for just $10 extra.'));
    const layout=element('div','pr-bundle-layout');
    const visual=element('div','pr-bundle-visual');
    const device=element('img','pr-bundle-device');device.id='pr-bundle-device';device.alt='Selected R36S console';device.decoding='async';
    const accessory=element('img','pr-bundle-case');accessory.id='pr-bundle-case';accessory.alt='Carrying case and screen protectors';accessory.decoding='async';
    const fallback=element('p','pr-bundle-image-fallback','Product images are temporarily unavailable');fallback.hidden=true;
    const badge=element('span','pr-bundle-badge','SAVE $4.99');
    visual.append(badge,device,accessory,fallback);
    const panel=element('div','pr-bundle-panel');
    panel.append(element('span','pr-bundle-mini-title','Choose your console colour'));
    const chips=element('div','pr-bundle-swatches');chips.id='pr-bundle-swatches';chips.setAttribute('role','group');chips.setAttribute('aria-label','Bundle console colour');panel.append(chips);
    const current=element('div','pr-bundle-current');current.id='pr-bundle-current';current.setAttribute('aria-live','polite');panel.append(current);
    const includes=element('div','pr-bundle-includes');
    for(const text of ['R36S handheld console (16GB Standard / 64GB Dual)','Protective carrying case','2 × screen protectors']){
      const line=element('div','pr-bundle-included');line.append(element('span','pr-bundle-check','✓'),element('span','',text));includes.append(line);
    }
    panel.append(includes);
    const pricing=element('div','pr-bundle-pricing');
    const regular=element('span','pr-bundle-regular');regular.id='pr-bundle-regular';
    const sale=element('strong','pr-bundle-sale');sale.id='pr-bundle-sale';
    pricing.append(regular,sale,element('span','pr-bundle-saved','Save $4.99 with the bundle'));panel.append(pricing);
    const add=element('button','pr-bundle-add','Add bundle to cart');add.type='button';add.id='pr-bundle-add';add.disabled=true;panel.append(add);
    const status=element('p','pr-bundle-stock','Checking live stock…');status.id='pr-bundle-stock';status.setAttribute('role','status');panel.append(status);
    const foot=element('p','pr-bundle-fineprint','Accessories are also available separately for $14.99. Bundle savings are confirmed at checkout.');panel.append(foot);
    layout.append(visual,panel);section.append(heading,layout);
    const colourSection=$('#colours');
    if(colourSection)colourSection.insertAdjacentElement('afterend',section);
    else collection.insertAdjacentElement('beforebegin',section);
    const nav=$('header nav');
    if(nav&&!$('a[href="#pr-bundle-offer"]',nav)){
      const a=element('a','','Bundles');a.href='#pr-bundle-offer';
      const checkout=$('a[href="#checkout"]',nav);checkout?checkout.before(a):nav.append(a);
    }
    add.addEventListener('click',addBundle);
  }
  function render(){
    const chips=$('#pr-bundle-swatches');if(!chips)return;
    const items=state.data.filter(isDevice);
    const accessory=state.data.find(p=>p.id==='bundle');
    if(!items.length){$('#pr-bundle-current').textContent='No consoles available to bundle yet.';$('#pr-bundle-add').disabled=true;return;}
    if(!state.selected||!items.some(p=>p.id===state.selected))state.selected=(items.find(x=>Number(x.stock)>0)||items[0]).id;
    chips.replaceChildren();
    for(const p of items){
      const [colour,hex]=colourOf(p),b=element('button','pr-bundle-chip');b.type='button';
      b.style.setProperty('--pr-bundle-swatch',hex);b.dataset.selected=String(state.selected===p.id);
      b.setAttribute('aria-pressed',String(state.selected===p.id));
      b.setAttribute('aria-label',`${labelFor(p)}, ${Number(p.stock)>0?`${p.stock} in stock`:'sold out'}`);
      b.append(element('span','pr-bundle-dot'),element('span','',labelFor(p)));
      if(Number(p.stock)<=0)b.classList.add('is-sold');
      b.addEventListener('click',()=>{state.selected=p.id;render();});chips.append(b);
    }
    const p=items.find(x=>x.id===state.selected);
    const eligible=Boolean(accessory&&Number(accessory.price_cents)===1499);
    const available=eligible&&Number(p.stock)>0&&Number(accessory.stock)>0;
    const price=Number(p.price_cents)+(accessory?Number(accessory.price_cents):1499);
    $('#pr-bundle-current').textContent=`${labelFor(p)} · ${money(p.price_cents)} console`;
    $('#pr-bundle-regular').textContent=money(price);
    $('#pr-bundle-sale').textContent=eligible?money(price-499):'Not available';
    $('#pr-bundle-stock').textContent=!eligible?'Bundle offer unavailable. Accessories must be listed at $14.99.':Number(p.stock)<=0?`${labelFor(p)} is sold out`:Number(accessory.stock)<=0?'Carrying case bundle is sold out':`${Math.min(Number(p.stock),Number(accessory.stock))} bundles available`;
    $('#pr-bundle-add').disabled=!available;
    $('#pr-bundle-add').textContent=available?`Add bundle · ${money(price-499)}`:'Currently unavailable';
    const device=$('#pr-bundle-device'),caseImg=$('#pr-bundle-case'),fallback=$('.pr-bundle-image-fallback');
    const path=safeImage(p.image),casePath=safeImage(accessory?.image);
    device.hidden=!path;caseImg.hidden=!casePath;fallback.hidden=Boolean(path||casePath);
    if(path){device.src=path;device.alt=`${labelFor(p)} R36S handheld console`}
    if(casePath)caseImg.src=casePath;
  }
  async function update(){
    try{
      const response=await fetch('/api/products',{cache:'no-store'});
      if(!response.ok)throw Error('Inventory unavailable');
      const body=await response.json();if(!Array.isArray(body.products))throw Error('Unexpected inventory response');
      state.data=body.products;state.updated=Date.now();render();
    }catch{
      const status=$('#pr-bundle-stock');if(status)status.textContent='Unable to check stock. Please try again.';
      const button=$('#pr-bundle-add');if(button)button.disabled=true;
    }
  }
  async function addBundle(){
    const btn=$('#pr-bundle-add'),id=state.selected;
    if(!id||btn.disabled)return;
    btn.disabled=true;btn.textContent='Checking live stock…';
    let issue='';
    try{
      // Sync the established store.js cart from the backend before adding both SKUs.
      if(typeof load!=='function'||typeof renderCart!=='function'||typeof cart==='undefined')throw Error('Storefront cart is unavailable');
      await load();await update();
      const device=products.find(p=>p.id===id),accessory=products.find(p=>p.id==='bundle');
      if(!device||!accessory||Number(accessory.price_cents)!==1499)throw Error('Bundle offer is temporarily unavailable');
      if(!isDevice(device))throw Error('Invalid device selection');
      if(Number(cart[id]||0)>=Number(device.stock)||Number(cart.bundle||0)>=Number(accessory.stock))throw Error('Insufficient stock. Update your cart or choose a different colour.');
      cart[id]=Number(cart[id]||0)+1;
      cart.bundle=Number(cart.bundle||0)+1;
      renderCart();
      const checkout=$('#checkout');if(window.prNavigate)window.prNavigate('/checkout');else if(checkout)checkout.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
    }catch(e){issue=e.message||'Unable to add bundle.';}
    finally{
      render();
      if(issue){
        const status=$('#pr-bundle-stock');
        if(status)status.textContent=issue;
      }
    }
  }
  function init(){install();wrapCart();update();
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-state.updated>40000)update()});
    window.setInterval(()=>{if(!document.hidden)update()},90000);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
