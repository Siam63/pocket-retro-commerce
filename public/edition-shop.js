import { colours, editions, consoleImage, localConsoleSources, money } from "./catalogue.js";

(() => {
  'use strict';
  const $ = q => document.querySelector(q);
  const create = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const state = {edition:'standard',colour:'black',bundle:false,products:[],inventory:"loading"};
  // Explicit SKU mapping for the existing D1 catalogue. Draft Shopify products have no legacy ID.
  const stockIds = {
    standard: { black:"tblack",white:"white",purple:"purple" },
    dual: { black:"black-dual",white:"white-dual",purple:"purple-dual",blue:"blue-dual",
      green:"green-dual",red:"red-dual","lake-blue":"lake-blue-dual" }
  };
  function selected() {
    const id = stockIds[state.edition]?.[state.colour];
    return state.products.find(product => product.id === id) || null;
  }
  function choose(edition,colour) {
    state.edition = edition;
    const supported = editions[edition].colours;
    state.colour = supported.includes(colour) ? colour : supported[0];
    render();
  }
  function install() {
    if ($('#pr-edition-shop') || !$('#shop')) return;
    const section = create('section','pr-edition-shop');
    section.id = 'pr-edition-shop';
    section.innerHTML = `
      <div class="pr-ed-head"><span>CHOOSE YOUR R36S</span><h2>Three editions. Your favourite colour.</h2>
      <p>Compare our three announced editions and ask us about restock availability. Specifications are pending supplier confirmation.</p></div>
      <div class="pr-ed-tabs" role="group" aria-label="R36S edition">
        ${Object.entries(editions).map(([key,edition]) => `<button type="button" data-edition="${key}" aria-pressed="${key === state.edition}">
          <strong>${edition.name}</strong><span class="${key === "dual" ? "pr-ed-fan-favourite" : "pr-ed-position"}">${edition.position}</span><em>${money(edition.price)}</em>
        </button>`).join("")}
      </div>
      <div class="pr-ed-layout">
        <div class="pr-ed-photo"><span id="pr-ed-tag">STANDARD EDITION</span><img id="pr-ed-image" alt="" loading="lazy" decoding="async" hidden><p id="pr-ed-photo-empty" hidden>Variant photo pending</p></div>
        <div class="pr-ed-panel"><div id="pr-ed-kicker">STANDARD EDITION</div><h3 id="pr-ed-title">Choose your colour</h3>
        <div id="pr-ed-rating" class="pr-ed-rating" role="img" aria-label="4.8 out of 5 stars based on 47 ratings"><span class="pr-ed-rating-stars pr-ed-rating-stars-standard" aria-hidden="true">★★★★★</span><strong class="pr-ed-rating-score">4.8</strong><span class="pr-ed-rating-count">(47)</span></div>
        <p id="pr-ed-specs">Loading live inventory…</p><div class="pr-ed-select-label">Colour: <strong id="pr-ed-colour"></strong></div>
        <div id="pr-ed-swatches" class="pr-ed-swatches" role="group" aria-label="Console colour"></div>
        <p id="pr-ed-stock" role="status"></p>
        <label class="pr-ed-bundle"><input id="pr-ed-bundle" type="checkbox"><span><b>Carrying case + 2 screen protectors</b><small>Just $10 more · Save $4.99</small></span></label>
        <div class="pr-ed-buy"><strong id="pr-ed-price">—</strong><button class="primary" id="pr-ed-add" type="button" disabled>Add to cart</button></div>
        <a id="pr-ed-inquiry" class="primary" href="/contact?inquiry=restock">Ask about this configuration</a>
        <p id="pr-ed-message" role="status">Online ordering is temporarily paused.</p><a class="primary" href="/contact">Ask about this edition</a></div>
      </div>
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
    section.querySelectorAll('[data-edition]').forEach(button => {
      button.addEventListener('click', () => choose(button.dataset.edition,state.colour));
    });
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
    const p=selected(), a=state.products.find(x=>x.id==='bundle');
    const edition=editions[state.edition], dual=state.edition==='dual';
    document.querySelectorAll('#pr-edition-shop [data-edition]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.edition===state.edition)));
    const chips=$('#pr-ed-swatches');chips.replaceChildren();
    for (const key of edition.colours) {
      const [label,hex]=colours[key];
      const b=create('button','pr-ed-chip');b.type='button';b.style.setProperty('--dot',hex);
      b.setAttribute('aria-pressed',String(state.colour===key));b.setAttribute('aria-label',label);b.title=label;
      b.append(create('i'),create('span','',label));b.addEventListener('click',()=>choose(state.edition,key));chips.append(b);
    }
    const [label]=colours[state.colour];
    $('#pr-ed-colour').textContent=label;
    $('#pr-ed-inquiry').href='/contact?'+new URLSearchParams({inquiry:'restock',edition:state.edition,colour:state.colour});
    $('#pr-ed-kicker').textContent=edition.name.toUpperCase();
    $('#pr-ed-tag').textContent=edition.name.toUpperCase();
    $('#pr-ed-title').textContent=edition.name+' · '+label;
    const rating=$('#pr-ed-rating');
    rating.hidden=state.edition==='lite';
    rating.setAttribute('aria-label', dual?'5 out of 5 stars based on 104 ratings':'4.8 out of 5 stars based on 47 ratings');
    rating.querySelector('.pr-ed-rating-stars').classList.toggle('pr-ed-rating-stars-standard',!dual);
    rating.querySelector('.pr-ed-rating-score').textContent=dual?'5.0':'4.8';
    rating.querySelector('.pr-ed-rating-count').textContent=dual?'(104)':'(47)';
    if(state.edition!=='lite' && ['purple','blue'].includes(state.colour))$('#pr-ed-title').append(create('span','pr-best-seller','Best Seller!'));
    $('#pr-ed-specs').textContent=edition.features.join(' · ');
    const img=$('#pr-ed-image'),url=consoleImage(state.edition,state.colour);
    img.hidden=!url;
    $('#pr-ed-photo-empty').hidden=Boolean(url);
    if(url){
      img.srcset=localConsoleSources(url);
      img.sizes='(max-width: 700px) 92vw, 45vw';
      img.src=url;
      img.alt=label+' R36S colour reference';
    }else{
      img.removeAttribute('src');
      img.removeAttribute('srcset');
      img.alt='';
    }
    $('#pr-ed-dual-feature').hidden=!dual;
    const stock=state.inventory==='ready' ? Math.max(0,Number(p?.stock||0)) : 0;
    $('#pr-ed-stock').textContent=state.inventory==='loading'?'Checking current stock…':state.inventory==='unavailable'?'Unable to check live stock':
      stock?stock+' AVAILABLE':p?'Sold out':'Not yet available to order';
    $('#pr-ed-stock').dataset.available=String(Boolean(stock));
    const bundleOk=!state.bundle||!!(a&&Number(a.price_cents)===1499&&Number(a.stock)>0);
    $('#pr-ed-bundle').checked=state.bundle;
    $('#pr-ed-bundle').disabled=!stock;
    $('#pr-ed-price').textContent=stock?money(Number(p.price_cents)+(state.bundle?1000:0)):money(edition.price);
    if(stock)window.PRHoliday?.decorateEdition($('#pr-ed-price'),p,state.bundle?1000:0);
    const button=$('#pr-ed-add');button.disabled=!(p&&stock&&bundleOk);
    button.textContent=!stock?'Unavailable':!bundleOk?'Bundle unavailable':'Add to cart';
    $('#pr-ed-message').textContent=stock ? state.bundle&&!bundleOk?'The accessory bundle is currently out of stock.':
      'Current stock price. Final totals are verified at checkout.' : 'Edition list price. Online ordering is paused; contact us for restock updates.';
  }
  async function refresh() {
    try {
      const r=await fetch('/api/products',{cache:'no-store'});
      if(!r.ok)throw Error('Inventory unavailable');
      const data=await r.json();if(!Array.isArray(data.products))throw Error('Invalid products response');
      state.products=data.products;state.inventory='ready';render();
    }catch {state.inventory='unavailable';render();}
  }
  async function add() {
    const p=selected();if(!p||$('#pr-ed-add').disabled)return;
    $('#pr-ed-add').disabled=true;
    let issue='';
    try {
      if(typeof load!=='function'||typeof renderCart!=='function'||typeof cart==='undefined')throw Error('Cart unavailable');
      await load();await refresh();
      const device=products.find(x=>x.id===p.id),accessory=products.find(x=>x.id==='bundle');
      if(state.inventory!=='ready'||!device||Number(cart[p.id]||0)>=Number(device.stock))throw Error('Selected console is sold out');
      if(state.bundle&&(!accessory||Number(accessory.price_cents)!==1499||Number(cart.bundle||0)>=Number(accessory.stock)))throw Error('Accessory bundle is sold out');
      cart[p.id]=Number(cart[p.id]||0)+1;
      if(state.bundle)cart.bundle=Number(cart.bundle||0)+1;
      renderCart();window.prNavigate ? window.prNavigate('/checkout') : $('#checkout')?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
    }catch(e){issue=e.message||'Unable to add item';}
    finally{render();if(issue)$('#pr-ed-message').textContent=issue;}
  }
  function init() {
    install();render();refresh();
    window.addEventListener('pr:select-colour',event=>{
      const colour=event.detail?.colour;
      if (!Object.hasOwn(colours,colour||'')) return;
      choose(editions[state.edition].colours.includes(colour)?state.edition:'dual',colour);
    });
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
    window.setInterval(()=>{if(!document.hidden)refresh();},90000);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
