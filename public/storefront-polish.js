/* Pocket Retro storefront polish · progressive, checkout-safe enhancements.
 * Reads existing /api/products and current cart object. Does not invent prices.
 */
(() => {
  'use strict';
  const $ = (q, root = document) => root.querySelector(q);
  const $$ = (q, root = document) => Array.from(root.querySelectorAll(q));
  const make = (tag, cls, txt) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (txt !== undefined) node.textContent = txt;
    return node;
  };
  const money = c => '$' + (Math.round(Number(c) || 0) / 100).toFixed(2) + ' CAD';
  const safe = str => String(str ?? '').replace(/[&<>"']/g, c =>
    ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const imagePath = str => typeof str === 'string' && /^\/(?!\/)[\w./%-]+$/.test(str) && !str.includes('..') ? str : '';
  const device = p => p && /\bR36S\b/i.test(p.name || '') && !/(silicone|case|screen protector|card reader)/i.test(p.name || '');
  const st = {filter:'consoles', search:'', drawer:false, lastCart:{}, actionUntil:0, lastAction:'', estimateSeq:0, timer:0, toastTimer:0, quote:null};
  const currentProducts = () => (typeof products !== 'undefined' && Array.isArray(products)) ? products : [];
  const currentCart = () => (typeof cart !== 'undefined' && cart) ? cart : {};
  const lines = () => Object.entries(currentCart()).filter(([id, qty]) => Number(qty) > 0)
    .map(([id, qty]) => ({p:currentProducts().find(x => x.id === id), qty:Number(qty)})).filter(x => x.p);

  function initialiseShell() {
    const header = $('body > header');
    if (header && !$('#pr-cart-open')) {
      const button = make('button','pr-cart-open');button.id='pr-cart-open';button.type='button';
      button.setAttribute('aria-label','Open shopping cart');button.setAttribute('aria-haspopup','dialog');
      button.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.4 12.4a2 2 0 0 0 2 1.6h9.8a2 2 0 0 0 2-1.6L23 6H6"/></svg><span id="pr-cart-count" aria-hidden="true">0</span>';
      header.append(button);button.addEventListener('click',() => toggleDrawer(true));
    }
    if (!$('#pr-cart-drawer')) {
      const layer=make('div','pr-cart-layer');layer.id='pr-cart-layer';layer.hidden=true;
      const backdrop=make('div','pr-cart-backdrop');backdrop.addEventListener('click',()=>toggleDrawer(false));
      const drawer=make('section','pr-cart-drawer');drawer.id='pr-cart-drawer';drawer.setAttribute('role','dialog');drawer.setAttribute('aria-modal','true');drawer.setAttribute('aria-label','Shopping cart');drawer.tabIndex=-1;
      drawer.innerHTML=`<div class="pr-drawer-header"><div><span>POCKET RETRO</span><h2>Your cart <small id="pr-drawer-count"></small></h2></div><button type="button" class="pr-drawer-close" aria-label="Close shopping cart">×</button></div>
      <div class="pr-drawer-content"><div id="pr-drawer-items" class="pr-drawer-items"></div>
      <div class="pr-drawer-voucher"><label for="pr-drawer-code">Have a voucher?</label><div class="pr-drawer-code-row"><input id="pr-drawer-code" type="text" autocomplete="off" maxlength="32" placeholder="Enter your code"><button type="button" id="pr-drawer-apply">Apply</button></div><p id="pr-drawer-code-feedback" role="status"></p></div></div>
      <div class="pr-drawer-bottom"><div id="pr-drawer-totals"></div><button type="button" class="pr-drawer-checkout">Continue to Checkout</button><p>Shipping and vouchers are verified at checkout.</p></div>`;
      layer.append(backdrop,drawer);document.body.append(layer);
      $('.pr-drawer-close',drawer).addEventListener('click',()=>toggleDrawer(false));
      $('.pr-drawer-checkout',drawer).addEventListener('click',()=>{
        toggleDrawer(false);
        if (typeof window.prNavigate==='function') window.prNavigate('/checkout');
        else location.href='/checkout';
        syncRoute();
      });
      $('#pr-drawer-items').addEventListener('click',changeQuantity);
      $('#pr-drawer-code').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();applyVoucher();}});
      $('#pr-drawer-apply').addEventListener('click',applyVoucher);
      document.addEventListener('keydown',e=>{if(e.key==='Escape' && st.drawer)toggleDrawer(false)});
    }
    if (!$('#pr-cart-toast')) {
      const toast=make('div','pr-cart-toast');toast.id='pr-cart-toast';toast.setAttribute('role','status');toast.setAttribute('aria-live','polite');document.body.append(toast);
    }
    installFilters();
    const voucher=$('#pr-voucher-code');
    if(voucher){voucher.addEventListener('input',()=>{
      const other=$('#pr-drawer-code');if(other && other!==document.activeElement)other.value=voucher.value;
      scheduleQuote();
    });}
  }
  function toggleDrawer(open) {
    const layer=$('#pr-cart-layer');if(!layer)return;
    st.drawer=Boolean(open);layer.hidden=!st.drawer;
    document.body.classList.toggle('pr-cart-opened',st.drawer);
    const trigger=$('#pr-cart-open');if(trigger)trigger.setAttribute('aria-expanded',String(st.drawer));
    if(st.drawer){renderDrawer();$('#pr-cart-drawer')?.focus();}
    else trigger?.focus();
  }
  function installFilters() {
    const section=$('#shop');if(!section||$('#pr-shop-filters'))return;
    const tabs=make('div','pr-shop-filters');tabs.id='pr-shop-filters';tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Filter products');
    tabs.innerHTML='<button type="button" data-pr-filter="consoles" aria-pressed="true">Consoles</button><button type="button" data-pr-filter="accessories" aria-pressed="false">Accessories</button>';
    const grid=$('#products');
    if(grid) {
      const label=make('label','pr-product-search','Search the catalogue');
      const search=make('input');
      search.type='search';
      search.placeholder='Product name or colour';
      search.value=st.search;
      let searchTimer;
      search.addEventListener('input',()=>{
        st.search=search.value;
        applyFilters();
        clearTimeout(searchTimer);
        if (st.search.trim()) searchTimer=setTimeout(()=>window.dispatchEvent(new Event("pr:meta-search")),700);
      });
      label.append(search);
      const status=make('p','pr-search-status');
      status.id='pr-search-status';
      status.setAttribute('role','status');
      const editions=$('#pr-catalogue-editions');
      editions.before(tabs);
      grid.before(label,status);
    }
    $('#pr-catalogue-editions').addEventListener('click',applyFilters);
    tabs.addEventListener('click',e=>{
      const button=e.target.closest('[data-pr-filter]');if(!button)return;
      st.filter=button.dataset.prFilter;applyFilters();
    });
  }
  function applyFilters() {
    $('#shop').dataset.catalogueCategory=st.filter;
    $$('#pr-shop-filters [data-pr-filter]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.prFilter===st.filter)));
    const words=st.search.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const cards=$$('#products .product');
    let visible=0;
    cards.forEach(card=>{
      const id=card.dataset.variant||$('[data-add]',card)?.dataset.add;
      const p=currentProducts().find(x=>x.id===id);
      const searchable=String(card.querySelector('h3')?.textContent||p?.name||'').toLowerCase()+' '+String(p?.description||'').toLowerCase();
      card.hidden=Boolean((card.dataset.consoleColour ? 'consoles' : p && device(p) ? 'consoles' : 'accessories')!==st.filter) || words.some(word=>!searchable.includes(word));
      if(!card.hidden && getComputedStyle(card).display!=='none')visible++;
    });
    const status=$('#pr-search-status');
    if(status)status.textContent=words.length && !visible && cards.length?'No products match your search in this category.':'';
    const desc=$('#shop .sectionhead p');
    if(desc)desc.textContent=st.filter==='accessories'
      ?'Explore our accessories and see live availability.'
      :'Find your favourite console and check current availability.';
  }
  function decorateProducts() {
    installFilters();
    $$('#products .product').forEach(card=>{
      const btn=$('[data-add]',card);if(!btn)return;
      const p=currentProducts().find(x=>x.id===btn.dataset.add);if(!p)return;
      const label=$('.stock',card);
      if(label){label.textContent=Number(p.stock)>0?Number(p.stock)+' IN STOCK':'Checking availability…';label.classList.toggle('sold',Number(p.stock)<=0)}
      btn.disabled=true;
      card.setAttribute('data-product-kind',device(p)?'consoles':'accessories');
    });
    applyFilters();
  }
  function syncRoute() {
    const pathname=location.pathname.replace(/\/$/,'')||'/';
    document.documentElement.dataset.prActiveRoute=pathname==='/checkout'?'checkout':pathname==='/accessories'?'accessories':'other';
    if(pathname==='/accessories')st.filter='accessories';
    if(pathname==='/consoles')st.filter='consoles';
    applyFilters();
  }
  function setIntent(e) {
    if(e.target.closest('#pr-cart-drawer'))return;
    const button=e.target.closest('[data-add],#pr-ed-add,#pr-bundle-add,#pr-config-add');
    if(button){st.actionUntil=Date.now()+6000;st.lastAction=button.id||'product';}
  }
  function toast(text) {
    const node=$('#pr-cart-toast');if(!node)return;
    node.textContent=text;node.classList.add('pr-visible');
    clearTimeout(st.toastTimer);st.toastTimer=setTimeout(()=>node.classList.remove('pr-visible'),3200);
  }
  function changedCart() {
    const now=currentCart(), added=Object.keys(now).filter(id=>Number(now[id]||0)>Number(st.lastCart[id]||0));
    const altered=Object.keys({...st.lastCart,...now}).some(id=>Number(st.lastCart[id]||0)!==Number(now[id]||0));
    if(altered)st.quote=null;
    st.lastCart={...now};
    if(added.length && Date.now()<st.actionUntil){
      const main=added.find(id=>id!=='bundle')||added[0];
      const p=currentProducts().find(x=>x.id===main);
      if(p)toast(p.name+' was added to your cart.');
      st.actionUntil=0;
    }
  }
  function getLocalTotals() {
    const items=lines();let gross=0,noBox=0,deviceUnits=0,caseQty=0;
    for(const {p,qty} of items){
      gross+=Number(p.price_cents)*qty;
      if(device(p)){
        deviceUnits+=qty;
        if(Number(p.no_box)===1)noBox+=Math.round(Number(p.price_cents)*qty*.10);
      }
      if(p.id==='bundle')caseQty+=qty;
    }
    const bundlePrice=items.find(x=>x.p.id==='bundle')?.p.price_cents;
    const bundle=Number(bundlePrice)===1500?Math.min(deviceUnits,caseQty)*500:0;
    const subtotal=Math.max(0,gross-bundle-noBox);
    const form=$('#orderForm'),country=form?.elements.country?.value||'CA';
    const selectedCountry=country==='OTHER'?form?.elements.other_country?.value?.toUpperCase()||'INT':country;
    const shipping=subtotal>=10000?0:selectedCountry==='CA'?1000:selectedCountry==='US'?1500:2200;
    return {gross,bundle,noBox,subtotal,shipping,total:subtotal+shipping};
  }
  function renderDrawer() {
    const items=lines(),container=$('#pr-drawer-items');if(!container)return;
    const count=items.reduce((n,x)=>n+x.qty,0);
    const badge=$('#pr-cart-count');if(badge){badge.textContent=String(count);badge.hidden=!count;}
    const drawerCount=$('#pr-drawer-count');if(drawerCount)drawerCount.textContent=count?'('+count+')':'';
    container.replaceChildren();
    if(!items.length){container.append(make('p','pr-drawer-empty','Your cart is empty. Browse our consoles and accessories to get started.'));}
    for(const {p,qty} of items){
      const line=make('article','pr-drawer-item');line.dataset.id=p.id;
      const image=make('img');image.src=imagePath(p.image);image.alt=p.name;image.loading='lazy';
      const body=make('div','pr-drawer-item-body');
      const title=make('strong','pr-drawer-item-name',p.name);
      const pricing=make('div','pr-drawer-item-price');
      const original=Number(p.original_price_cents||0);
      if(original>Number(p.price_cents))pricing.append(make('s','',money(original)));
      pricing.append(make('span','',money(p.price_cents)));
      const adjust=make('div','pr-drawer-quantity');
      const less=make('button','', '−');less.type='button';less.dataset.prMinus=p.id;less.setAttribute('aria-label','Remove one '+p.name);
      const quantity=make('span','',String(qty));
      const more=make('button','', '+');more.type='button';more.dataset.prPlus=p.id;more.setAttribute('aria-label','Add one '+p.name);more.disabled=qty>=Number(p.stock);
      adjust.append(less,quantity,more);body.append(title,pricing,adjust);line.append(image,body);container.append(line);
    }
    const sum=getLocalTotals(),holder=$('#pr-drawer-totals');if(!holder)return;
    const coupon=$('#pr-voucher-code')?.value.trim().toUpperCase()||'';
    const applied=st.quote && st.quote.code===coupon?st.quote:null;
    const subtotal=applied?applied.subtotal:sum.subtotal;
    const shipping=applied?applied.shipping:sum.shipping;
    const discount=applied?applied.voucher:0;
    const total=subtotal+shipping;
    holder.replaceChildren();
    const row=(a,b,cls='')=>{const r=make('div','pr-drawer-summary-line '+cls);r.append(make('span','',a),make('strong','',b));holder.append(r);};
    row('Items',money(sum.gross));
    if(sum.bundle)row('Bundle savings','−'+money(sum.bundle),'pr-discount-line');
    if(sum.noBox)row('No Box discount','−'+money(sum.noBox),'pr-discount-line');
    if(discount)row('Voucher applied','−'+money(discount),'pr-discount-line');
    row('Subtotal',money(subtotal),'pr-subtotal-line');
    row('Shipping',shipping===0?'FREE':money(shipping));
    row('Estimated total',money(total),'pr-total-line');
    const checkoutButton=$('.pr-drawer-checkout');if(checkoutButton)checkoutButton.disabled=!items.length;
    const codeInput=$('#pr-drawer-code');if(codeInput && document.activeElement!==codeInput)codeInput.value=$('#pr-voucher-code')?.value||'';
    if(items.length)scheduleQuote();
  }
  function changeQuantity(e) {
    const btn=e.target.closest('[data-pr-minus],[data-pr-plus]');if(!btn)return;
    const id=btn.dataset.prMinus||btn.dataset.prPlus;
    const p=currentProducts().find(x=>x.id===id);if(!p||typeof renderCart!=='function')return;
    const c=currentCart();if(btn.hasAttribute('data-pr-plus')){
      if(Number(c[id]||0)>=Number(p.stock))return;
      c[id]=Number(c[id]||0)+1;
    }else{
      c[id]=Math.max(0,Number(c[id]||0)-1);
      if(!c[id])delete c[id];
    }
    st.actionUntil=0;renderCart();
  }
  function applyVoucher() {
    const input=$('#pr-drawer-code'),original=$('#pr-voucher-code');if(!input)return;
    if(!original){$('#pr-drawer-code-feedback').textContent='Enter your voucher on the Checkout page.';return;}
    original.value=input.value.trim().toUpperCase();
    original.dispatchEvent(new Event('input',{bubbles:true}));
    $('#pr-drawer-code-feedback').textContent=original.value?'Checking your code…':'Voucher cleared.';
    scheduleQuote(true);
  }
  function scheduleQuote(force=false) {
    clearTimeout(st.timer);
    if(!lines().length){st.quote=null;return;}
    const coupon=$('#pr-voucher-code')?.value.trim().toUpperCase()||'';
    if(!coupon){st.quote=null;return;}
    if(!force && st.quote?.code===coupon)return;
    const my=++st.estimateSeq;
    st.timer=setTimeout(async()=>{
      try{
        const f=$('#orderForm'),pick=f?.elements.country?.value||'CA';
        const country=pick==='OTHER'?f?.elements.other_country?.value?.toUpperCase()||'XX':pick;
        const response=await fetch('/api/checkout-estimate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({country,items:lines().map(({p,qty})=>({id:p.id,qty})),voucher_code:coupon})});
        if(!response.ok)throw Error('Unable to verify code');
        const data=await response.json();if(my!==st.estimateSeq)return;
        if(data.voucher_error)throw Error(data.voucher_error);
        st.quote={code:coupon,subtotal:Number(data.subtotal_cents),shipping:Number(data.shipping_cents),voucher:Number(data.voucher_cents)||0};
        const feedback=$('#pr-drawer-code-feedback');if(feedback)feedback.textContent=coupon?'Voucher verified.':'';
      }catch(e){if(my!==st.estimateSeq)return;st.quote=null;
        const feedback=$('#pr-drawer-code-feedback');if(feedback&&coupon)feedback.textContent='Code will be confirmed at checkout.';
      }
      // The cart itself did not change, so update only the totals to avoid scheduling another quote.
      paintTotalsOnly();
    },300);
  }
  function paintTotalsOnly() {
    const holder=$('#pr-drawer-totals');if(!holder)return;
    const sum=getLocalTotals(),code=$('#pr-voucher-code')?.value.trim().toUpperCase()||'';
    const valid=st.quote&&st.quote.code===code;
    const subtotal=valid?st.quote.subtotal:sum.subtotal;
    const shipping=valid?st.quote.shipping:sum.shipping;
    const voucher=valid?st.quote.voucher:0;
    holder.replaceChildren();
    const row=(name,price,cls='')=>{const r=make('div','pr-drawer-summary-line '+cls);r.append(make('span','',name),make('strong','',price));holder.append(r)};
    row('Items',money(sum.gross));
    if(sum.bundle)row('Bundle savings','−'+money(sum.bundle),'pr-discount-line');
    if(sum.noBox)row('No Box discount','−'+money(sum.noBox),'pr-discount-line');
    if(voucher)row('Voucher applied','−'+money(voucher),'pr-discount-line');
    row('Subtotal',money(subtotal),'pr-subtotal-line');
    row('Shipping',shipping===0?'FREE':money(shipping));
    row('Estimated total',money(subtotal+shipping),'pr-total-line');
  }
  function patchLegacyCart() {
    if(typeof renderCart!=='function')return;
    const previous=renderCart;
    renderCart=function(...args){const result=previous.apply(this,args);changedCart();renderDrawer();return result;};
    st.lastCart={...currentCart()};renderDrawer();
  }
  function patchProducts() {
    if(typeof render!=='function')return;
    const previous=render;
    render=function(...args){const result=previous.apply(this,args);decorateProducts();return result;};
    decorateProducts();
  }
  function init() {
    initialiseShell();patchLegacyCart();patchProducts();syncRoute();
    document.addEventListener('click',setIntent,true);
    document.addEventListener('click',e=>{if(e.target.closest('header nav a'))setTimeout(syncRoute,0)},true);
    window.addEventListener('popstate',()=>setTimeout(syncRoute,0));
    if(typeof window.prNavigate==='function'){
      const original=window.prNavigate;
      window.prNavigate=(path,...rest)=>{const result=original(path,...rest);syncRoute();return result;};
    }
    // Native add buttons are invoked by older modules; observe cart changes, not text alone.
    window.addEventListener('focus',()=>{if(typeof load==='function')load();});
    // Keep the original checkout cart summary on the Checkout page only.
    const form=$('#orderForm');form?.elements.country?.addEventListener('change',()=>{st.quote=null;paintTotalsOnly();scheduleQuote(true)});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
