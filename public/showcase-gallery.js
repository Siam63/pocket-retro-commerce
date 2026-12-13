import { isBestSeller, legacyConsoleVariant, localConsoleImage } from './catalogue.js?v=two-editions-1';

/* Pocket Retro: storefront carousel (no frameworks, no extra API or DB schema).
 * Console images, price, stock and availability come from /api/products.
 * Lifestyle images are optional, illustrative static media, not product variants.
 */
(() => {
  'use strict';
  if (window.__pocketRetroShowcaseInstalled) return;
  window.__pocketRetroShowcaseInstalled = true;

  const $ = (selector, root = document) => root.querySelector(selector);
  const COLOURS = ['purple','white','blue','green','black','red','lake-blue','orange','yellow','pure-white'];
  const EXCLUDE = /\b(case|accessor(?:y|ies)|protector|charger|screen guard|bundle|pouch)\b/i;
  const LIVE_IMAGES = [
    {colour:'black',src:'/images/gallery/black-in-hand-v2.webp',label:'Black in Hand',detail:'See the Vanta Black console in hand.',alt:'Vanta Black R36S handheld in an adult’s hands'},
    {colour:'red',src:'/images/gallery/red-in-hand-v2.webp',label:'Red in Hand',detail:'See the Volcanic Red console in hand.',alt:'Volcanic Red R36S handheld in an adult’s hands'},
    {colour:'lake-blue',src:'/images/gallery/lake-blue-in-hand.webp',label:'Lake Blue in Hand',detail:'Lake Blue is offered only for the Dual RAM Edition.',alt:'Lake Blue R36S handheld in an adult’s hand'},
    {colour:'white',src:'/images/gallery/white-in-hand.webp',label:'White in Hand',detail:'See the Frost White handheld up close.',alt:'Frost White R36S handheld in an adult’s hand'},
    {colour:'purple',src:'/images/gallery/purple-in-hand-v2.webp',label:'Purple in Hand',detail:'See the Amethyst Purple console in hand.',alt:'Amethyst Purple R36S handheld in an adult’s hand'},

  ];
  const $el = (tag,className,text) => { const e=document.createElement(tag); if(className)e.className=className; if(text!==undefined)e.textContent=text; return e; };
  const safePath = value => typeof value === 'string' && /^\/(?!\/)[\w./%-]+$/.test(value) && !value.includes('..') ? value : '';
  const money = cents => new Intl.NumberFormat('en-CA',{style:'currency',currency:'CAD'}).format(cents/100);
  function getColour(p) {
    const variant = legacyConsoleVariant(p.id);
    if (variant?.colour === 'pure-white') return variant.edition === 'dual' ? 'pure-white' : null;
    const s = `${p.id||''} ${p.name||''}`.toLowerCase();
    if(String(p.id||'').toLowerCase()==='lake-blue-dual')return 'lake-blue';
    return COLOURS.find(c=>new RegExp(`\\b${c}\\b`).test(s)) || null;
  }
  function isConsole(p) {
    if(!p || EXCLUDE.test(String(p.name||'')))return false;
    return Boolean(getColour(p)) && ( /\bR36S\b/i.test(String(p.name||'')) || ['purple','white','blue','green','black','tblack','red','orange','yellow'].includes(String(p.id||'').toLowerCase()) || /\bsolid white\b/i.test(String(p.name||'')) );
  }
  const colourLabel = colour => ({purple:'Amethyst Purple',white:'Frost White','pure-white':'Pure White',blue:'Sapphire Blue',green:'Emerald Green',black:'Vanta Black',red:'Volcanic Red',orange:'Solar Orange','lake-blue':'Lake Blue'})[colour] || (colour||'Console');
  let slides=[], current=0, interval=null, lastFetch=0, gallery=null;
  const mq = matchMedia('(prefers-reduced-motion: reduce)');
  let manualPause=false;

  function setSlide(i, user=false) {
    if(!slides.length||!gallery)return;
    current=(i+slides.length)%slides.length;
    const item=slides[current];
    const visual=$('.pr-gallery-stage',gallery), photo=$('.pr-gallery-photo',gallery);
    const previousSource=photo.getAttribute('src');
    const path=safePath(item.src);
    photo.classList.remove('pr-photo-arrive');
    photo.alt=item.alt || item.label;
    $('.pr-gallery-layout',gallery).dataset.photoOnly=String(item.kind==='lifestyle'&&!item.label);
    visual.dataset.kind=item.kind;
    if(path && path!==previousSource){photo.src=path;void photo.offsetWidth;photo.classList.add('pr-photo-arrive');}
    photo.hidden=!path;
    $('.pr-gallery-title',gallery).textContent=item.label;
    $('.pr-gallery-description',gallery).textContent=item.detail;
    $('.pr-gallery-count',gallery).textContent=`${current+1} / ${slides.length}`;
    const badge=$('.pr-gallery-badge',gallery);
    badge.hidden=item.kind==='lifestyle';
    const bestseller=item.kind==='console'&&isBestSeller(String(item.product.id).endsWith('-dual')?'dual':'standard',item.colour);
    badge.classList.toggle('pr-bestseller',bestseller);
    badge.textContent=bestseller?'Best Seller':item.kind==='console'?'COLOUR PREVIEW':item.kind==='accessory'?'THE EXTRAS':'';
    const price=$('.pr-gallery-price',gallery);
    const stock=$('.pr-gallery-stock',gallery);
    if(item.product){
      price.textContent=money(Number(item.product.price_cents));
      window.PRHoliday?.decorateGallery(price,item.product);
      stock.textContent=Number(item.product.stock)>0?`${item.product.stock} IN STOCK`:'Notify Me When Available';
      stock.dataset.sold=String(Number(item.product.stock)<=0);
    } else {price.textContent='';stock.textContent='';stock.dataset.sold='false';}
    const link=$('.pr-gallery-cta',gallery);
    if(item.kind==='console'){
      link.textContent=Number(item.product.stock)>0?'Choose this colour':'See all consoles';
      link.href='#pr-edition-shop';
      link.dataset.colour=item.colour;
    } else if(item.kind==='accessory') {
      link.textContent='Build a bundle'; link.href='#pr-edition-shop';link.dataset.colour='';
    } else {link.textContent='Browse editions'; link.href='#pr-edition-shop';link.dataset.colour=item.colour||'';}
    gallery.querySelectorAll('.pr-gallery-thumb').forEach((button,index)=>{
      const selected=index===current;
      button.setAttribute('aria-current',String(selected));
      button.setAttribute('aria-label',`${selected?'Currently showing: ':''}${slides[index].alt || slides[index].label}`);
      if(selected && user)button.scrollIntoView({behavior:mq.matches?'auto':'smooth',block:'nearest',inline:'nearest'});
    });
    if(user)restartTimer();
  }

  function updateThumbs(){
    const strip=$('.pr-gallery-thumbs',gallery);strip.replaceChildren();
    for(let i=0;i<slides.length;i++){
      const item=slides[i];const btn=$el('button','pr-gallery-thumb');btn.type='button';btn.dataset.index=i;
      const image=$el('img','','');image.loading='lazy';image.decoding='async';image.src=safePath(item.src);image.alt='';
      btn.append(image);if(item.shortLabel)btn.append($el('span','',item.shortLabel));
      btn.addEventListener('click',()=>setSlide(i,true));strip.append(btn);
    }
  }
  function restartTimer(){
    window.clearInterval(interval);
    if(mq.matches || manualPause || slides.length<2 || document.hidden)return;
    interval=window.setInterval(()=>{if(!gallery?.matches(':hover')&&!gallery?.contains(document.activeElement)&&!document.hidden)setSlide(current+1);},6800);
  }
  function buildSlides(products) {
    const devices=products.filter(isConsole).filter(p=>safePath(p.image));
    const byColour=new Map();for(const p of devices)if(!byColour.has(getColour(p)))byColour.set(getColour(p),p);
    const next=[];
    for(const colour of COLOURS){
      const p=byColour.get(colour);if(!p)continue;
      next.push({kind:'console',colour,product:p,src:colour==='pure-white'?localConsoleImage('dual',colour):p.image,shortLabel:colourLabel(colour),label:`${colourLabel(colour)} R36S`,detail:`${p.description||'R36S handheld · 64GB · retro gaming'}. Pick a colour, check live availability, and add it to your cart.`});
    }
    for(const photo of LIVE_IMAGES){
      if(photo.colour && !byColour.has(photo.colour))continue;
      next.push({kind:'lifestyle',colour:photo.colour,src:photo.src,label:photo.label,shortLabel:photo.label,detail:photo.detail,alt:photo.alt});
    }
    return next;
  }

  async function refresh(force=false){
    if(!gallery)return;
    if(!force&&Date.now()-lastFetch<60000)return;
    try {
      const r=await fetch('/api/products',{cache:'no-store',headers:{Accept:'application/json'}});
      if(!r.ok)throw new Error('Unable to fetch products');
      const data=await r.json();if(!Array.isArray(data.products))throw new Error('Invalid products response');
      const selected=slides[current]||null;
      const next=buildSlides(data.products);
      if(!next.length)throw new Error('No product images available');
      slides=next;
      // Keep the selected slide when live inventory updates.
      current=Math.max(0,slides.findIndex(s=>s.kind===selected?.kind && s.colour===selected?.colour && s.label===selected?.label));
      updateThumbs();setSlide(current);
      lastFetch=Date.now();restartTimer();
      $('.pr-gallery-error',gallery).hidden=true;
      $('.pr-gallery-content',gallery).hidden=false;
    } catch(error) {
      if(!slides.length){$('.pr-gallery-error',gallery).hidden=false;$('.pr-gallery-content',gallery).hidden=true;}
    }
  }

  function install(){
    if($('#pr-gallery') || !$('#shop'))return;
    const section=$el('section','pr-gallery');section.id='pr-gallery';
    const head=$el('div','pr-gallery-heading');
    head.append($el('span','pr-gallery-eyebrow','THE POCKET RETRO SHOWCASE'));
    head.append($el('h2','','See the colours. Get the feel.'));
    head.append($el('p','','Browse every listed colour, see how the handheld looks in hand, and check out the accessories.'));
    const content=$el('div','pr-gallery-content');content.hidden=true;
    const layout=$el('div','pr-gallery-layout');
    const stage=$el('div','pr-gallery-stage');
    const image=$el('img','pr-gallery-photo');image.decoding='async';image.alt='R36S handheld';
    stage.append(image,$el('span','pr-gallery-badge','COLOUR PREVIEW'));
    const buttonGroup=$el('div','pr-gallery-controls');
    const prev=$el('button','pr-gallery-arrow','‹');prev.type='button';prev.setAttribute('aria-label','Previous photo');
    const next=$el('button','pr-gallery-arrow','›');next.type='button';next.setAttribute('aria-label','Next photo');
    buttonGroup.append(prev,next);stage.append(buttonGroup);
    const info=$el('div','pr-gallery-info');
    info.append($el('span','pr-gallery-count','1 / 1'));
    info.append($el('h3','pr-gallery-title','Explore the collection'));
    info.append($el('p','pr-gallery-description','Real colours. Live availability.'));
    const meta=$el('div','pr-gallery-meta');
    meta.append($el('strong','pr-gallery-price',''),$el('span','pr-gallery-stock',''));info.append(meta);
    const cta=$el('a','pr-gallery-cta','Explore the colours');cta.href='#colours';
    info.append(cta,$el('p','pr-gallery-footnote','Live stock and prices are read from Pocket Retro inventory.'));
    layout.append(stage,info);
    const thumbs=$el('div','pr-gallery-thumbs');thumbs.setAttribute('aria-label','Carousel thumbnails');
    const thumbsWrap=$el('div','pr-gallery-thumbs-wrap');thumbsWrap.append(thumbs);
    content.append(layout,thumbsWrap);
    const fail=$el('p','pr-gallery-error','The gallery is temporarily unavailable. You can still browse the consoles below.');fail.hidden=true;fail.setAttribute('role','status');
    section.append(head,content,fail);
    const highlight=$('.pr-highlights');
    if(highlight)highlight.insertAdjacentElement('afterend',section);
    else ($('#colours')||$('#shop')).insertAdjacentElement('beforebegin',section);
    gallery=section;
    const nav=$('header nav');if(nav&&!$('a[href="#pr-gallery"]',nav)){
      const anchor=$el('a','','Gallery');anchor.href='#pr-gallery';const shopLink=$('a[href="#shop"]',nav);
      shopLink?shopLink.insertAdjacentElement('afterend',anchor):nav.prepend(anchor);
    }
    prev.addEventListener('click',()=>setSlide(current-1,true));next.addEventListener('click',()=>setSlide(current+1,true));
    section.addEventListener('keydown',event=>{
      if(!['ArrowLeft','ArrowRight'].includes(event.key)||event.target.matches('input,textarea'))return;
      event.preventDefault();setSlide(current+(event.key==='ArrowRight'?1:-1),true);
    });
    let x=0, y=0;
    stage.addEventListener('touchstart',ev=>{x=ev.touches[0].clientX;y=ev.touches[0].clientY;},{passive:true});
    stage.addEventListener('touchend',ev=>{const dx=ev.changedTouches[0].clientX-x,dy=ev.changedTouches[0].clientY-y;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.25)setSlide(current+(dx<0?1:-1),true);},{passive:true});
    cta.addEventListener('click',()=>{
      const name=cta.dataset.colour;if(!name)return;
      // Link gallery slide to existing interactive colour picker if available.
      const selected=Array.from(document.querySelectorAll('#pr-variant-list button')).find(b=>{
        const label=(b.getAttribute('aria-label')||'').toLowerCase();return label.startsWith(colourLabel(name).toLowerCase()+',');
      });
      window.dispatchEvent(new CustomEvent('pr:select-colour',{detail:{colour:name}}));
      if(selected)selected.click();
    });
    document.addEventListener('visibilitychange',()=>{if(!document.hidden){refresh(true);restartTimer();}else window.clearInterval(interval);});
    mq.addEventListener?.('change',restartTimer);
    window.setInterval(()=>{if(!document.hidden)refresh(true);},90000);
    refresh(true);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
})();
