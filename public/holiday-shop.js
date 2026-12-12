import { colours, editions, isBestSeller, legacyConsoleVariant, localConsoleImage, supportsConsoleColour } from './catalogue.js?v=three-editions-1';

/* Keep each supported edition and colour distinct when displaying legacy products. */
(() => {
  'use strict';
  const money = cents => '$'+(Math.round(Number(cents||0))/100).toFixed(2);
  const safe = str => String(str??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const safeImage = str => typeof str === 'string' && /^\/(?!\/)[\w./%-]+$/.test(str) && !str.includes('..') ? str : '';
  function catalogueRating({score, count, unit = 'ratings'}) {
    return `<div class="pr-catalogue-rating" role="img" aria-label="${score} out of 5 stars based on ${count} ${unit}"><span class="pr-catalogue-rating-stars" aria-hidden="true">★★★★★</span><strong>${score}</strong><span>(${count})</span></div>`;
  }
  function info(p,extra=0) {
    const original=p.original_price_cents;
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
  function productCard(key, colour, product) {
    const edition = editions[key];
    const name = edition.name + ' · ' + colours[colour][0];
    const stock = Number(product?.stock) || 0;
    const image = localConsoleImage(key, colour);
    const badge = colour === 'orange' ? '<span class="pr-best-seller pr-dual-only">Dual RAM only</span>' :
      isBestSeller(key, colour) ? '<span class="pr-best-seller">Best Seller</span>' : '';
    return `<article class="product pr-holiday-card" data-console-colour="${colour}" data-console-edition="${key}" data-variant="${safe(product?.id)}">
      ${badge}${product && info(product).noBox ? '<span class="pr-condition-badge">No Box</span>' : ''}
      <img src="${image}" alt="${safe(name)}" loading="lazy"><h3>${safe(name)}</h3>${catalogueRating(edition.rating)}
      <p class="pr-card-desc">${edition.specs.ram}</p><div class="price">${priceHTML(product || {price_cents: edition.price})}</div>
      <span class="stock ${stock ? '' : 'sold'}">${stock ? stock + ' AVAILABLE' : 'Restock in progress'}</span>
      <a href="/consoles?edition=${key}&amp;colour=${colour}#pr-edition-shop">View options</a>
      ${stock ? `<button class="primary" type="button" data-add="${safe(product.id)}">Add to Cart</button>` : ''}
    </article>`;
  }
  function accessoryCard(p){
    const stock=Number(p.stock)||0,sold=stock<=0;
    return `<article class="product pr-holiday-card pr-accessory-card"><img src="${safe(safeImage(p.image))}" alt="${safe(p.name)}" loading="lazy"><h3>${safe(p.name)}</h3><p>${safe(p.description)}</p><div class="price">${priceHTML(p)}</div><span class="stock ${sold?'sold':''}">${sold?'SOLD OUT':stock+' AVAILABLE'}</span><button type="button" class="primary" data-add="${safe(p.id)}" ${sold?'disabled':''}>${sold?'SOLD OUT':'Add to Cart'}</button></article>`;
  }
  function renderGroupedShop(){
    if(typeof products==='undefined'||!Array.isArray(products)||!document.getElementById('products'))return;
    const byCombination = new Map();
    for (const product of products) {
      const variant = legacyConsoleVariant(product.id);
      if (variant && supportsConsoleColour(variant.edition, variant.colour)) {
        byCombination.set(variant.edition + ':' + variant.colour, product);
      }
    }
    const cards = Object.entries(editions).flatMap(([key, edition]) =>
      edition.colours.map(colour => productCard(key, colour, byCombination.get(key + ':' + colour))));
    for (const product of products) if (!legacyConsoleVariant(product.id)) cards.push(accessoryCard(product));
    const grid = document.getElementById('products');
    grid.innerHTML = cards.join('');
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
    banner.innerHTML='<a href="#shipping" class="pr-highlight-free-ship">CANADIAN FREE-SHIPPING THRESHOLD: $100 CAD</a>';
    const announcements=document.getElementById('pr-announcements');
    if(announcements)announcements.after(banner);else document.querySelector('header')?.before(banner);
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
