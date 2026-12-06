/* Pocket Retro • progressive storefront upgrade v1
 * Works alongside existing store.js. Does not replace checkout/cart or write to D1.
 */
(() => {
  'use strict';
  const ROOT = document.documentElement;
  const $ = (selector, base = document) => base.querySelector(selector);
  const make = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const cash = (cents) => new Intl.NumberFormat('en-CA', {style:'currency',currency:'CAD'}).format((Number(cents) || 0) / 100);
  const prefersLessMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const COLORS = [
    ['purple', '#8e65ba', '#ffffff'], ['white', '#f5f5f2', '#15233d'],
    ['blue', '#3278c5', '#ffffff'], ['green', '#2f956f', '#ffffff'],
    ['red', '#d7424d', '#ffffff'], ['black', '#27303b', '#ffffff'],
    ['orange', '#f28c3d', '#15233d'], ['yellow', '#f2c84f', '#15233d']
  ];
  const state = {products:[], selected:null, lastFetch:0, loading:false};
  let toastTimer;
  const safeImageUrl = (value) => {
    if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return '';
    if (!/^\/[\w./%-]+$/.test(value) || value.includes('..')) return '';
    return value;
  };
  function notify(message) {
    let el = $('#pr-toast');
    if (!el) {el = make('div','pr-toast');el.id='pr-toast';el.setAttribute('role','status');document.body.append(el);}
    el.textContent=message;el.classList.add('is-visible');
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('is-visible'),3200);
  }
  function installMenu() {
    const header = $('body > header') || $('header');
    const nav = $('nav', header || document);
    if (!header || !nav || $('.pr-menu-toggle', header)) return;
    nav.id ||= 'pr-main-nav';
    const button=make('button','pr-menu-toggle');button.type='button';button.setAttribute('aria-label','Open navigation menu');
    button.setAttribute('aria-controls',nav.id);button.setAttribute('aria-expanded','false');
    button.innerHTML='<span></span><span></span><span></span>';
    header.insertBefore(button,nav);
    const close=()=>{nav.classList.remove('pr-nav-open');button.setAttribute('aria-expanded','false');button.setAttribute('aria-label','Open navigation menu');document.body.classList.remove('pr-menu-open')};
    button.addEventListener('click',()=>{const open=!nav.classList.contains('pr-nav-open');nav.classList.toggle('pr-nav-open',open);button.setAttribute('aria-expanded',String(open));button.setAttribute('aria-label',open?'Close navigation menu':'Open navigation menu');document.body.classList.toggle('pr-menu-open',open)});
    nav.addEventListener('click',e=>{if(e.target.closest('a'))close()});
    document.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
    document.addEventListener('click',e=>{if(!header.contains(e.target))close()});
    window.matchMedia('(min-width: 761px)').addEventListener('change',event=>{if(event.matches)close()});
  }
  function installHero(){
    const hero=$('main .hero');if(!hero || $('.pr-hero-copy',hero))return;
    const copy=make('div','pr-hero-copy');
    while(hero.firstChild)copy.append(hero.firstChild);
    hero.append(copy);
    const trust=make('div','pr-hero-trust');
    for(const t of ['16GB / 64GB storage options','3.5-inch IPS display','Ships every Friday']) trust.append(make('span','',t));
    copy.append(trust);
    const primary=$('a.primary',copy);
    if(primary && primary.getAttribute('href')==='#shop'){primary.setAttribute('href','#colours');primary.textContent='Explore the colours →';}
    const visual=make('div','pr-hero-visual');visual.setAttribute('aria-label','Featured R36S handheld console');
    const pic=make('img','pr-hero-main');pic.alt='R36S retro gaming console';pic.decoding='async';
    const label=make('div','pr-hero-label');label.textContent='Pick your favourite colour';
    label.append(make('small','','Explore the R36S collection'));
    visual.append(pic,label);hero.append(visual);
  }
  function installHighlights(){
    const hero=$('main .hero');if(!hero || $('#pr-highlights'))return;
    const section=make('section','pr-highlights');section.id='pr-highlights';
    const items=[
      ['◈','Ready for nostalgia','Classic handheld gaming in a portable format.'],
      ['▣','3.5-inch IPS screen','A sharp display in a compact console.'],
      ['✦','Shipping questions','Contact us about delivery or tracking for an existing order.'],
      ['⌖','Local pickup','Pickup is available in Ajax, Ontario.']
    ];
    for(const [icon,head,desc] of items){
      const item=make('div','pr-highlight');item.append(make('span','pr-highlight-icon',icon));
      item.append(make('strong','',head),make('p','',desc));section.append(item);
    }
    hero.insertAdjacentElement('afterend',section);
  }
  function installPicker() {
    if($('#colours'))return;
    const shop=$('#shop');if(!shop)return;
    const section=make('section','pr-colours');section.id='colours';
    const header=make('div','sectionhead');
    const heading=make('h2','', 'Find your colour.');
    const sub=make('p','', 'One classic handheld. A colour that feels like you.');
    header.append(heading,sub);
    const config=make('div','pr-configurator');
    const imageArea=make('div','pr-preview-visual');imageArea.id='pr-preview-visual';
    const image=make('img','pr-preview-image');image.id='pr-preview-image';image.alt='Selected R36S colour preview';
    image.decoding='async';image.addEventListener('error',()=>{image.hidden=true;const fallback=$('#pr-preview-fallback');fallback.hidden=false;});
    const fallback=make('div','pr-preview-fallback','Image unavailable for this colour');fallback.id='pr-preview-fallback';fallback.hidden=true;
    imageArea.append(image,fallback,make('span','pr-preview-watermark','R36S · POCKET RETRO'));
    const info=make('div','pr-config-info');
    info.append(make('div','pr-kicker','Meet your next favourite handheld'));
    info.append(make('h2','', 'Choose your perfect match.'));
    info.append(make('p','','Preview the console in each available colour. Price and live inventory update with your selection.'));
    const divider=make('div','pr-divider');info.append(divider);
    const label=make('div','pr-option-label');label.id='pr-swatch-label';label.append(document.createTextNode('Colour: '),make('span','', 'Loading…'));
    const swatches=make('div','pr-variant-list');swatches.id='pr-variant-list';swatches.setAttribute('role','group');swatches.setAttribute('aria-label','Choose console colour');
    const message=make('div','pr-swatch-name','Select a colour to view details');message.id='pr-colour-message';
    const summary=make('div','pr-config-summary');const price=make('div','pr-config-price','—');price.id='pr-config-price';
    const stock=make('span','pr-config-stock','Checking inventory…');stock.id='pr-config-stock';summary.append(price,stock);
    const actions=make('div','pr-config-actions');
    const add=make('button','primary','Add to cart');add.id='pr-config-add';add.type='button';add.disabled=true;
    const link=make('a','','View all consoles');link.href='#shop';actions.append(add,link);
    const help=make('div','pr-config-help','Availability comes directly from our live inventory. Orders are checked again during checkout.');
    info.append(label,swatches,message,summary,actions,help);
    config.append(imageArea,info);section.append(header,config);shop.insertAdjacentElement('beforebegin',section);
    add.addEventListener('click',async()=>{
      const id=state.selected;if(!id)return;
      add.disabled=true;add.textContent='Checking stock…';
      try{
        const latest=await getProducts(true);
        const p=latest.find(x=>x.id===id);
        if(!p || Number(p.stock)<=0){notify('This colour just sold out. Please choose another.');state.selected=id;renderVariants();return;}
        const existingButton=Array.from(document.querySelectorAll('#products [data-add]')).find(b=>b.dataset.add===id);
        if(!existingButton || existingButton.disabled){notify('Select this colour from the collection below.');scrollToId('shop');return;}
        existingButton.click();notify(`${p.name} added to your cart`);scrollToId('checkout');
      }catch{notify('Unable to confirm inventory. Please try again.');}
      finally{renderVariants();}
    });
  }
  function scrollToId(id){
    if(window.prNavigate && id==='checkout'){window.prNavigate('/checkout');return;}
    const el=document.getElementById(id);if(!el)return;
    el.scrollIntoView({behavior:prefersLessMotion()?'instant':'smooth',block:'start'});
  }
  function classify(product){
    const name=`${product.id||''} ${product.name||''}`.toLowerCase();
    if(/\b(bundle|accessor|case|protector|charger|screen guard|carry bag)\b/.test(name))return null;
    const color=COLORS.find(([c])=>new RegExp(`\\b${c}\\b`).test(name));
    return color || ['other','#2f75e9','#fff'];
  }
  function getLabel(product){
    const color=classify(product);
    if(!color || color[0]==='other')return String(product.name||'Console');
    return color[0]==='white'?'Solid White':color[0][0].toUpperCase()+color[0].slice(1);
  }
  async function getProducts(force=false){
    if(state.loading)return state.products;
    if(!force && Date.now()-state.lastFetch<40000 && state.products.length)return state.products;
    state.loading=true;
    try{
      const r=await fetch('/api/products',{cache:'no-store',headers:{Accept:'application/json'}});
      if(!r.ok)throw Error('Unable to load stock');
      const data=await r.json();
      if(!Array.isArray(data.products))throw Error('Invalid inventory response');
      state.products=data.products.filter(p=>p && typeof p.id==='string' && Number.isFinite(Number(p.price_cents)) && p.image!==undefined);
      state.lastFetch=Date.now();
      return state.products;
    }finally{state.loading=false}
  }
  function renderVariants(){
    const items=state.products.filter(p=>classify(p)!==null);
    const swatches=$('#pr-variant-list'),add=$('#pr-config-add'),img=$('#pr-preview-image');
    if(!swatches||!add)return;
    swatches.replaceChildren();
    if(!items.length){
      $('#pr-swatch-label span').textContent='Unavailable';
      $('#pr-colour-message').textContent='No listed consoles right now. Check back soon.';
      $('#pr-config-stock').textContent='No stock listed';add.disabled=true;
      return;
    }
    if(!state.selected || !items.some(p=>p.id===state.selected))state.selected=(items.find(p=>Number(p.stock)>0)||items[0]).id;
    for(const p of items){
      const [color,hex,tick]=classify(p);
      const button=make('button','pr-swatch');button.type='button';
      button.style.setProperty('--swatch',hex);button.style.setProperty('--tick',tick);
      button.setAttribute('aria-label',`${getLabel(p)}, ${Number(p.stock)>0?`${p.stock} available`:'sold out'}`);
      button.setAttribute('title',`${getLabel(p)} · ${cash(p.price_cents)}`);
      button.setAttribute('aria-pressed',String(state.selected===p.id));
      button.dataset.sold=String(Number(p.stock)<=0);
      button.addEventListener('click',()=>{state.selected=p.id;renderVariants();});swatches.append(button);
    }
    const p=items.find(p=>p.id===state.selected);
    $('#pr-swatch-label span').textContent=getLabel(p);
    $('#pr-colour-message').textContent=String(p.description||'R36S handheld • 64GB • retro gaming');
    $('#pr-config-price').textContent=cash(p.price_cents);
    const inStock=Number(p.stock)>0;
    const badge=$('#pr-config-stock');badge.dataset.sold=String(!inStock);badge.textContent=inStock?`${p.stock} available`:'Sold out';
    add.disabled=!inStock;add.textContent=inStock?'Add to cart':'Sold out';
    const url=safeImageUrl(p.image);
    const fallback=$('#pr-preview-fallback');
    if(url){img.hidden=false;fallback.hidden=true;img.src=url;img.alt=`${p.name} R36S handheld console`;
    }else{img.hidden=true;fallback.hidden=false;}
    const main=$('.pr-hero-main');
    if(main && url){main.src=url;main.alt=`Featured ${p.name} R36S retro console`;main.hidden=false}
    const heroLabel=$('.pr-hero-label');
    if(heroLabel && heroLabel.firstChild)heroLabel.firstChild.textContent=`${getLabel(p)} R36S`;
  }
  async function refresh(force=false){
    try{await getProducts(force);renderVariants();}
    catch(error){
      if(!state.products.length){
        const label=$('#pr-colour-message');if(label)label.textContent='Inventory is temporarily unavailable. Please refresh the page.';
        const a=$('#pr-config-add');if(a)a.disabled=true;
      }
    }
  }
  function init(){
    ROOT.classList.add('pr-experience-ready');
    installMenu();installHero();installHighlights();installPicker();refresh(true);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden && Date.now()-state.lastFetch>45000)refresh(true)});
    window.setInterval(()=>{if(!document.hidden)refresh(true)},90000);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
