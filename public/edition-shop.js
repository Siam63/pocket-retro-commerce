/* Two-edition, colour-aware Pocket Retro configurator.
   Uses /api/products and the existing store.js cart; server calculates all discounts. */
(() => {
  'use strict';
  const COLOURS = [
    ['blue','#327fcf','Sapphire Blue'],['green','#309269','Emerald Green'],
    ['white','#f2f3f2','Frost White'],['purple','#9466bd','Amethyst Purple'],
    ['black','#29313e','Vanta Black'],['red','#d84b57','Volcanic Red'],
    ['orange','#ef8122','Solar Orange'],
    ['lake-blue','#20bce3','Lake Blue']
  ];
  const $ = q => document.querySelector(q);
  const create = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const money = cents => '$' + (Number(cents)/100).toFixed(2) + ' CAD';
  const safeImage = str => typeof str === 'string' && /^\/(?!\/)[\w./%-]+$/.test(str) && !str.includes('..') ? str : '';
  const state = {edition:'standard',colour:'blue',bundle:false,products:[]};
  const arrival = new Date('2026-12-17T00:00:00-05:00').getTime();
  function colourOf(p) {
    const value = String(p.id || '') + ' ' + String(p.name || '');
    if (String(p.id).toLowerCase()==='lake-blue-dual') return 'lake-blue';
    return COLOURS.find(([c])=>new RegExp('\\b'+c+'\\b','i').test(value))?.[0] || null;
  }
  function selected() {
    const found = state.products.filter(p => p.id !== 'bundle' && colourOf(p) === state.colour &&
      (String(p.id).endsWith('-dual') ? 'dual' : 'standard') === state.edition);
    return found.find(p => Number(p.stock)>0) || found[0] || null;
  }
  function install() {
    if ($('#pr-edition-shop') || !$('#shop')) return;
    const section = create('section','pr-edition-shop');
    section.id = 'pr-edition-shop';
    section.innerHTML = `
      <div class="pr-ed-head"><span>CHOOSE YOUR R36S</span><h2>Two editions. Your favourite colour.</h2>
      <p>Enjoy classic handheld gaming your way. Choose an edition, explore the colours and build your perfect bundle.</p></div>
      <div class="pr-ed-tabs" role="group" aria-label="R36S edition">
        <button type="button" data-edition="standard" aria-pressed="true"><strong>Standard Edition</strong><small>Single RAM-chip layout · 15,000+ games</small><em>From $55 CAD</em></button>
        <button type="button" data-edition="dual" aria-pressed="false"><strong>Dual RAM Edition</strong><span class="pr-ed-fan-favourite">Fan Favourite!</span><small>Dual RAM-chip layout · ArkOS 2.0</small><em>From $65 CAD</em></button>
      </div>
      <div class="pr-ed-layout">
        <div class="pr-ed-photo"><span id="pr-ed-tag">STANDARD EDITION</span><img id="pr-ed-image" alt="Selected R36S console" loading="lazy"></div>
        <div class="pr-ed-panel"><div id="pr-ed-kicker">STANDARD EDITION</div><h3 id="pr-ed-title">Choose your colour</h3>
        <div id="pr-ed-rating" class="pr-ed-rating" role="img" aria-label="4.8 out of 5 stars based on 47 ratings"><span class="pr-ed-rating-stars pr-ed-rating-stars-standard" aria-hidden="true">★★★★★</span><strong class="pr-ed-rating-score">4.8</strong><span class="pr-ed-rating-count">(47)</span></div>
        <p id="pr-ed-specs">Loading live inventory…</p><div class="pr-ed-select-label">Colour: <strong id="pr-ed-colour"></strong></div>
        <div id="pr-ed-swatches" class="pr-ed-swatches" role="group" aria-label="Console colour"></div>
        <p id="pr-ed-stock" role="status"></p>
        <label class="pr-ed-bundle"><input id="pr-ed-bundle" type="checkbox"><span><b>Carrying case + 2 screen protectors</b><small>Just $10 more · Save $4.99</small></span></label>
        <div class="pr-ed-buy"><strong id="pr-ed-price">—</strong><button class="primary" id="pr-ed-add" type="button" disabled>Add to cart</button></div>
        <p id="pr-ed-message" role="status">Live stock and final prices are verified at checkout.</p></div>
      </div>
      <div class="pr-ed-comparison"><div><strong>Standard Edition</strong><span>Single RAM-chip layout · 16GB · 15,000+ games</span></div>
      <div><strong>Dual RAM Edition</strong><span>Dual RAM-chip layout · ArkOS 2.0 · 64GB</span></div></div>
      <div class="pr-ed-feature pr-dual-explainer" id="pr-ed-dual-feature" hidden>
        <div class="pr-dual-explainer__head"><span>UNDER THE SHELL</span><h3>What does Dual RAM mean?</h3><p>This edition uses two RAM chips on its circuit board. Here is the board layout shown in your hardware reference.</p></div>
        <div class="pr-dual-explainer__grid">
          <figure><img src="/images/dual-ram-board-reference.webp" alt="R36S circuit board with two RAM chips stacked on the left side of the processor" loading="lazy"><figcaption><strong>Two RAM chips</strong><span>Visible together in the upper-left area of the motherboard.</span></figcaption></figure>
          <figure><img src="/images/dual-ram-chip-promo.webp" alt="Dual RAM Edition R36S promotional illustration showing its dual-chip board design" loading="lazy"><figcaption><strong>ArkOS 2.0 · Dual RAM Edition</strong><span>Illustrative promotional image; internal components are shown for explanation.</span></figcaption></figure>
        </div>
        <p class="pr-dual-explainer__note">Dual RAM describes the two RAM chips fitted to the motherboard, not two removable memory-card slots. Confirm the exact supplied hardware on arrival.</p>
      </div>
      <p class="pr-ed-disclaimer">Product photos illustrate the console colours. Internal RAM-chip configuration depends on the edition you select. Game libraries can vary by supplied card.</p>`;
    ($('#colours') || $('#shop')).before(section);
    section.querySelectorAll('[data-edition]').forEach(b => b.addEventListener('click', () => {state.edition=b.dataset.edition;if((state.edition==='standard'&&state.colour==='lake-blue')||(state.edition==='dual'&&state.colour==='orange'))state.colour='blue';render();}));
    $('#pr-ed-bundle').addEventListener('change', e => {state.bundle=e.target.checked;render();});
    $('#pr-ed-add').addEventListener('click',add);
    document.querySelectorAll('a[href="#colours"],a[href="#pr-bundle-offer"]').forEach(a => a.href='#pr-edition-shop');
    const nav = $('header nav');
    if (nav && !nav.querySelector('a[href="#pr-edition-shop"]')) {
      const a=create('a','','Editions');a.href='#pr-edition-shop';nav.prepend(a);
    }
  }
  function render() {
    if (!$('#pr-edition-shop')) return;
    const p=selected(), a=state.products.find(x=>x.id==='bundle'), dual=state.edition==='dual';
    document.querySelectorAll('#pr-edition-shop [data-edition]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.edition===state.edition)));
    const chips=$('#pr-ed-swatches');chips.replaceChildren();
    for (const [c,hex,label] of COLOURS) {
      if((c==='lake-blue'&&!dual)||(c==='orange'&&dual))continue;
      const b=create('button','pr-ed-chip');b.type='button';b.style.setProperty('--dot',hex);
      b.setAttribute('aria-pressed',String(state.colour===c));b.setAttribute('aria-label',label);b.title=label;
      b.append(create('i'),create('span','',label));b.addEventListener('click',()=>{state.colour=c;render();});chips.append(b);
    }
    const label=COLOURS.find(c=>c[0]===state.colour)?.[2]||'Console';
    $('#pr-ed-colour').textContent=label;
    $('#pr-ed-kicker').textContent=dual?'DUAL RAM · ARKOS 2.0':'STANDARD EDITION';
    $('#pr-ed-tag').textContent=dual?'DUAL RAM-CHIP DESIGN':'STANDARD EDITION';
    $('#pr-ed-title').textContent=(dual?'Dual RAM Edition · ':'Standard Edition · ')+label;
    // Ratings are edition-wide, so the displayed numbers stay the same for every colour.
    const rating=$('#pr-ed-rating');
    rating.setAttribute('aria-label', dual?'5 out of 5 stars based on 104 ratings':'4.8 out of 5 stars based on 47 ratings');
    rating.querySelector('.pr-ed-rating-stars').classList.toggle('pr-ed-rating-stars-standard',!dual);
    rating.querySelector('.pr-ed-rating-score').textContent=dual?'5.0':'4.8';
    rating.querySelector('.pr-ed-rating-count').textContent=dual?'(104)':'(47)';
    if(['purple','black'].includes(state.colour))$('#pr-ed-title').append(create('span','pr-best-seller','Best Seller!'));
    $('#pr-ed-specs').textContent=dual?'Dual RAM-chip layout · ArkOS 2.0 · 64GB':'Single RAM-chip layout · 15,000+ games · 16GB';
    const img=$('#pr-ed-image'),url=safeImage(p?.image);
    img.hidden=!url;if(url){img.src=url;img.alt=label+' '+(dual?'Dual RAM':'Standard')+' R36S';}
    $('#pr-ed-dual-feature').hidden=!dual;
    const stock=Math.max(0,Number(p?.stock||0));
    $('#pr-ed-stock').textContent=stock?stock+' AVAILABLE':dual&&Date.now()<arrival?'Expected Dec 16 · Not yet available':'SOLD OUT';
    $('#pr-ed-stock').dataset.available=String(Boolean(stock));
    const bundleOk=!state.bundle||!!(a&&Number(a.price_cents)===1499&&Number(a.stock)>0);
    $('#pr-ed-bundle').checked=state.bundle;
    $('#pr-ed-price').textContent=p?money(Number(p.price_cents)+(state.bundle?1000:0)):'—';
    if(p)window.PRHoliday?.decorateEdition($('#pr-ed-price'),p,state.bundle?1000:0);
    const button=$('#pr-ed-add');button.disabled=!(p&&stock&&bundleOk);button.textContent=!stock?'SOLD OUT':!bundleOk?'Bundle Unavailable':'Add to Cart';
    $('#pr-ed-message').textContent=state.bundle&&!bundleOk?'The accessory bundle is currently out of stock.':'Live stock and final prices are verified at checkout.';
  }
  async function refresh() {
    try {
      const r=await fetch('/api/products',{cache:'no-store'});
      if(!r.ok)throw Error('Inventory unavailable');
      const data=await r.json();if(!Array.isArray(data.products))throw Error('Invalid products response');
      state.products=data.products;render();
    }catch {$('#pr-ed-stock').textContent='Unable to check live stock';$('#pr-ed-add').disabled=true;}
  }
  async function add() {
    const p=selected();if(!p||$('#pr-ed-add').disabled)return;
    $('#pr-ed-add').disabled=true;
    let issue='';
    try {
      if(typeof load!=='function'||typeof renderCart!=='function'||typeof cart==='undefined')throw Error('Cart unavailable');
      await load();await refresh();
      const device=products.find(x=>x.id===p.id),accessory=products.find(x=>x.id==='bundle');
      if(!device||Number(cart[p.id]||0)>=Number(device.stock))throw Error('Selected console is sold out');
      if(state.bundle&&(!accessory||Number(accessory.price_cents)!==1499||Number(cart.bundle||0)>=Number(accessory.stock)))throw Error('Accessory bundle is sold out');
      cart[p.id]=Number(cart[p.id]||0)+1;
      if(state.bundle)cart.bundle=Number(cart.bundle||0)+1;
      renderCart();window.prNavigate ? window.prNavigate('/checkout') : $('#checkout')?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
    }catch(e){issue=e.message||'Unable to add item';}
    finally{render();if(issue)$('#pr-ed-message').textContent=issue;}
  }
  function init() {
    install();refresh();
    window.addEventListener('pr:select-colour',e=>{if(COLOURS.some(c=>c[0]===e.detail?.colour)){if(e.detail.colour==='lake-blue')state.edition='dual';if(e.detail.colour==='orange')state.edition='standard';state.colour=e.detail.colour;render();}});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
    window.setInterval(()=>{if(!document.hidden)refresh();},90000);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
