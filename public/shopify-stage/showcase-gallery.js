import { showProductPhoto } from '../product-photo.js?v=shared-console-1';
import { colours, consoleImage, imageURL, isBestSeller, isConsolePhotoPending, money } from "../catalogue.js?v=edition-details-1";

const $ = (selector, root = document) => root.querySelector(selector);
const LIVE_IMAGES = [
  {colour:'black',src:'/images/gallery/black-in-hand-v2.webp',label:'Black in Hand',detail:'See the Vanta Black console in hand.',alt:'Vanta Black R36S handheld in an adult’s hands'},
  {colour:'red',src:'/images/gallery/red-in-hand-v2.webp',label:'Red in Hand',detail:'See the Volcanic Red console in hand.',alt:'Volcanic Red R36S handheld in an adult’s hands'},
  {colour:'lake-blue',src:'/images/gallery/lake-blue-in-hand.webp',label:'Lake Blue in Hand',detail:'Lake Blue is offered only for the Dual RAM Edition.',alt:'Lake Blue R36S handheld in an adult’s hand'},
  {colour:'white',src:'/images/gallery/white-in-hand.webp',label:'White in Hand',detail:'See the Frost White handheld up close.',alt:'Frost White R36S handheld in an adult’s hand'},
  {colour:'purple',src:'/images/gallery/purple-in-hand-v2.webp',label:'Purple in Hand',detail:'See the Amethyst Purple console in hand.',alt:'Amethyst Purple R36S handheld in an adult’s hand'},

];
const $el = (tag,className,text) => { const e=document.createElement(tag); if(className)e.className=className; if(text!==undefined)e.textContent=text; return e; };
const colourLabel = key => colours[key]?.[0] || 'Console';
let slides=[], current=0, interval=null, gallery=null;
const mq = matchMedia('(prefers-reduced-motion: reduce)');

function setSlide(i, user=false) {
  if(!slides.length||!gallery)return;
  current=(i+slides.length)%slides.length;
  const item=slides[current];
  const visual=$('.pr-gallery-stage',gallery), photo=$('.pr-gallery-photo',gallery);
  const path=imageURL(item.src);
  $('.pr-gallery-layout',gallery).dataset.photoOnly=String(item.kind==='lifestyle'&&!item.label);
  visual.dataset.kind=item.kind;
  const caption=$('.pr-gallery-image-caption',gallery);
  if(item.kind==='console'){
    showProductPhoto(photo,{edition:item.edition,colour:item.colour,image:path,sizes:'(max-width: 760px) 90vw, 50vw',caption});
  }else{
    photo.onerror=null;
    photo.removeAttribute('sizes');
    photo.removeAttribute('srcset');
    photo.src=path;
    photo.alt=item.alt || item.label;
    photo.hidden=!path;
    caption.hidden=true;
  }
  $('.pr-gallery-title',gallery).textContent=item.label;
  $('.pr-gallery-description',gallery).textContent=item.detail;
  $('.pr-gallery-count',gallery).textContent=`${current+1} / ${slides.length}`;
  const badge=$('.pr-gallery-badge',gallery);
  badge.hidden=item.kind==='lifestyle';
  const bestseller=item.kind==='console'&&isBestSeller(item.edition,item.colour);
  badge.classList.toggle('pr-bestseller',bestseller);
  badge.textContent=bestseller?'Best Seller':item.kind==='console'?'COLOUR PREVIEW':item.kind==='accessory'?'THE EXTRAS':'';
  const price=$('.pr-gallery-price',gallery);
  const stock=$('.pr-gallery-stock',gallery);
  if(item.product){
    price.textContent=money(item.product.price_cents);
    stock.textContent=item.product.available?'Available':'Sold out';
    stock.dataset.sold=String(!item.product.available);
  } else {price.textContent='';stock.textContent='';stock.dataset.sold='false';}
  const link=$('.pr-gallery-cta',gallery);
  if(item.kind==='console'){
    link.textContent='Choose this colour';
    link.href='#pr-edition-shop';
    link.dataset.colour=item.colour;
    link.dataset.edition=item.edition;
  } else {link.textContent='Browse editions'; link.href='#pr-edition-shop';link.dataset.colour=item.colour||'';link.dataset.edition='';}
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
    const image=$el('img','','');image.loading='lazy';image.decoding='async';if(item.kind==='console')showProductPhoto(image,{edition:item.edition,colour:item.colour,image:item.src,sizes:'90px'});
    else image.src=imageURL(item.src);
    image.alt='';
    btn.append(image);if(item.shortLabel)btn.append($el('span','',item.shortLabel));
    btn.addEventListener('click',()=>setSlide(i,true));strip.append(btn);
  }
}
function restartTimer(){
  window.clearInterval(interval);
  if(mq.matches || slides.length<2 || document.hidden)return;
  interval=window.setInterval(()=>{if(!gallery?.matches(':hover')&&!gallery?.contains(document.activeElement)&&!document.hidden)setSlide(current+1);},6800);
}
export function renderGallery(products) {
  if (!gallery) return;
  const previous = slides[current];
  const ordered = ['purple','white','blue','green','black','red','lake-blue','orange','yellow','pink','pure-white','transparent-red'];
  slides = [];
  for (const colour of ordered) {
    const matches = products.filter(product => product.colour === colour && !isConsolePhotoPending(product.edition, colour) && imageURL(product.image));
    const product = matches.find(p => p.edition === 'standard') || matches[0];
    const edition = product?.edition || ['standard','dual','lite'].find(key => consoleImage(key, colour));
    if (!edition) continue;
    const src = product?.image || consoleImage(edition, colour);
    const label = colourLabel(colour);
    slides.push({kind:'console', edition, colour, product, src, shortLabel:label, label:`${label} R36S`,
      detail:product?.name || 'Browse editions to see availability for this colour.'});
  }
  for (const photo of LIVE_IMAGES) slides.push({ ...photo, kind:'lifestyle', shortLabel:photo.label });
  current = Math.max(0, slides.findIndex(slide => slide.kind === previous?.kind && slide.colour === previous?.colour));
  updateThumbs();
  setSlide(current);
  restartTimer();
  $('.pr-gallery-content',gallery).hidden=false;
}

export function installGallery(){
  if($('#pr-gallery') || !$('#shop'))return;
  const section=$el('section','pr-gallery');section.id='pr-gallery';
  const head=$el('div','pr-gallery-heading');
  head.append($el('span','pr-gallery-eyebrow','THE POCKET RETRO SHOWCASE'));
  head.append($el('h2','','See the colours. Get the feel.'));
  head.append($el('p','','Explore console colours and see how the handheld looks in hand.'));
  const content=$el('div','pr-gallery-content');content.hidden=true;
  const layout=$el('div','pr-gallery-layout');
  const stage=$el('div','pr-gallery-stage');
  const image=$el('img','pr-gallery-photo');image.decoding='async';image.alt='R36S handheld';
  const caption=$el('small','pr-gallery-image-caption');
  caption.hidden=true;
  stage.append(image,$el('span','pr-gallery-badge','COLOUR PREVIEW'),caption);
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
  info.append(cta,$el('p','pr-gallery-footnote','Live prices and availability come from Shopify.'));
  layout.append(stage,info);
  const thumbs=$el('div','pr-gallery-thumbs');thumbs.setAttribute('aria-label','Carousel thumbnails');
  const thumbsWrap=$el('div','pr-gallery-thumbs-wrap');thumbsWrap.append(thumbs);
  content.append(layout,thumbsWrap);
  section.append(head,content);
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
  document.addEventListener('visibilitychange',restartTimer);
  mq.addEventListener?.('change',restartTimer);
  renderGallery([]);
}
