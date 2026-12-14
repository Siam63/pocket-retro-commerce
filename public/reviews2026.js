/* Pocket Retro: customer-review carousel (3 per page).
   Photos are shop-owner supplied community gallery images; pairing with a review
   is illustrative and does not claim that the reviewer took the photo.
*/
(()=>{
  'use strict';
  const REVIEWS=[
    {name:'Nancy B.',country:'Canada',quote:'I was skeptical at first, but the console truly has over 20,000 games spanning several different types of consoles. My kids absolutely LOVE this device. Top notch customer service.',photo:'purple-box',photoAlt:'Purple R36S console and retail box on a counter'},
    {name:'Brad C.',country:'',quote:'Very compact and lightweight, similar size to an iPhone. I take this with me whenever I travel, and it\'s made commutes so much better.',photo:'blue-hand',photoAlt:'Blue R36S console held in a hand'},
    {name:'Ahmed S.',country:'UAE',quote:'Bought a dual RAM slot r36s device from Siam. Pleased to say it\'s a genuine R36s console. 64GB memory as advertised, has 20000 games pre installed, and the motherboard has the correct date with a wifi slot. Many devices will have a single slot for RAM so it\'s nice Siam offers both devices... Easy to add and remove games, came with all my favourite Pokemon games.',photo:null},
    {name:'Anthony',country:'Mexico',quote:'I bought two for my kids and they absolutely LOVE it.',photo:'red-hand',photoAlt:'Red R36S console being played in hand'},
    {name:'Jai',country:'USA',quote:'Bought 3! 1 for myself, and 2 to gift to friends for their birthdays, and now we can all play Pokemon together. Super happy with my purchase!!',photo:'red-desk',photoAlt:'Red R36S console shown on a desk'},
    {name:'Kent L.',country:'Canada',quote:'One of the best Facebook marketplace experiences I\'ve ever had. Thanks Siam for this incredible device. Brought back so many great memories.',photo:'blue-rear',photoAlt:'Transparent blue R36S console, rear view'},
    {name:'Raymond C.',country:'',quote:'Super friendly seller, punctual and respectful. I love my device! I\'ve been using it daily.',photo:null},
    {name:'Michael Tran',country:'',quote:'Device has well over 15 thousand games. Was skeptical at first but these devices are fantastic. My kid loves his.',photo:null},
    {name:'Mary',country:'',quote:'I was having a few technical difficulties with the device, but Siam was able to resolve them. Now it\'s working like new :)',photo:null},
    {name:'Anna K.',country:'',quote:'Got a blue, purple and red device for my nieces and nephews for Christmas! They\'re going to love it. Thanks Siam for the swift transaction!',photo:'blue-box',photoAlt:'Blue R36S console and its original packaging'},
    {name:'Hilary',country:'',quote:'Perfect birthday gift for my 6 year old. He\'s been loving his.',photo:null},
    {name:'Manny',country:'',quote:'Super device. The screen is nice and bright, me and my kids have been playing Mario Kart non stop for days lol.',photo:'red-room',photoAlt:'Red R36S console in a home gaming setup'},
    {name:"Natasha",country:'',quote:"Fantastic little device. Fits in my coat pocket and I can play it on my way to school.",photo:null},
    {name:"Vincent Cho",country:'',quote:"This might actually be one of my favourite purchases of 2026. Insane how many games are packed into such a small device.",photo:null},
    {name:"Arsalan M.",country:'',quote:"Ordered mine to Hamilton and received my device in 3 days. No issues with the device. Thanks.",photo:null},
    {name:"Bri K.",country:'',quote:"LOVE LOVE LOVE IT!! SOO many games from my childhood Im definitely buying more in the future",photo:null},
    {name:"Sharukh Hossain",country:'',quote:"devices look exactly as pictured, fit in my backpack and I take it literally everywhere lol",photo:null},
    {name:"RK",country:'',quote:"Fantastic little device. Fits in my coat pocket and I can play it on my way to school.",photo:null},
    {name:"Abdul",country:'',quote:"Really love it, my kids have been playing non-stop. Thanks Siam.",photo:null},
    {name:"Vik Raman",country:'',quote:"They explained the difference between standard edition and the dual ram. Went for the dual ram as it is an original. Highly recommend it. No issues playing games.",photo:null},
    {name:"Hassan",country:'',quote:"very easy to add and delete games. Confirm it works on Mac 👍👍",photo:null},
    {name:"Rin A.",country:'',quote:"All I can say is wow… wish I had one of these growing up.",photo:null},
    {name:"Stephen Olier",country:'',quote:"Grew up playing N64 and gameboy colour and these had a great selection for each. Been playing God of War as well and the dual RAM version hasn’t struggled one bit.",photo:null},
    {name:"Hassan",country:'',quote:"I highly recommend anyone looking to buy one to get the dual RAM. Had difficulty playing some 3d games on the standard edition.",photo:null},
    {name:"Aneesa",country:'',quote:"5 out of 5 service. Siam handled all my questions and I was able to ask questions over the phone. My daughter is enjoying very much, thank you 😊",photo:null}
  ];
  const PHOTOS=Object.freeze({
    'purple-box':'/images/reviews/purple-box.webp',
    'blue-hand':'/images/reviews/blue-hand.webp',
    'red-hand':'/images/reviews/red-hand.webp',
    'red-room':'/images/reviews/red-room.webp',
    'blue-box':'/images/reviews/blue-box.webp',
    'red-desk':'/images/reviews/red-desk.webp',
    'blue-rear':'/images/reviews/blue-rear.webp'
  });
  const PER_PAGE=3, PAGE_COUNT=Math.ceil(REVIEWS.length/PER_PAGE), AUTO_MS=12000;
  const E=(tag,cls,txt)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(txt!==undefined)el.textContent=txt;return el;};
  const reduced=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let page=0,timer=0;
  function init(){
    const root=document.getElementById('reviews');
    if(!root||root.dataset.pr2026==='2')return;
    const previous=root.querySelector('.pr-reviews__grid');
    if(!previous)return;
    root.dataset.pr2026='2';
    const viewport=E('div','pr-review-viewport');
    viewport.setAttribute('aria-label',`Customer reviews, ${PAGE_COUNT} pages of up to ${PER_PAGE} reviews`);
    viewport.setAttribute('aria-roledescription','carousel');
    const track=E('div','pr-review-track');
    const pages=[];
    for(let i=0;i<PAGE_COUNT;i++){
      const section=E('div','pr-review-page');
      section.setAttribute('role','group');
      section.setAttribute('aria-label','Reviews page '+(i+1)+' of '+PAGE_COUNT);
      for(const r of REVIEWS.slice(i*PER_PAGE,(i+1)*PER_PAGE)){
        const card=E('article','pr-review-card pr-review-slide');
        if(r.photo && PHOTOS[r.photo]){
          const figure=E('figure','pr-review-image-wrap');
          const photo=E('img','pr-review-customer-photo');
          photo.src=PHOTOS[r.photo];photo.alt=r.photoAlt;
          photo.loading='lazy';photo.decoding='async';
          figure.append(photo,E('figcaption','pr-review-photo-caption','Pocket Retro gallery'));
          card.append(figure);
        }
        const stars=E('div','pr-review-card__stars','★★★★★');
        stars.setAttribute('aria-label','5 out of 5 stars');
        card.append(stars,E('p','pr-review-card__quote','“'+r.quote+'”'));
        const footer=E('div','pr-review-card__footer');
        const avatar=E('div','pr-review-card__avatar',r.name.slice(0,1));
        const info=E('div','pr-review-person');
        info.append(E('strong','',r.name));
        if(r.country)info.append(E('span','',r.country));
        footer.append(avatar,info);card.append(footer);section.append(card);
      }
      track.append(section);pages.push(section);
    }
    viewport.append(track);
    const tools=E('div','pr-review-controls');
    const prev=E('button','pr-review-arrow','‹'),next=E('button','pr-review-arrow','›');
    prev.type=next.type='button';prev.setAttribute('aria-label','Previous three reviews');next.setAttribute('aria-label','Next three reviews');
    const dots=E('div','pr-review-dots');dots.setAttribute('role','group');dots.setAttribute('aria-label','Choose reviews page');
    for(let i=0;i<PAGE_COUNT;i++){
      const b=E('button','pr-review-dot');b.type='button';b.setAttribute('aria-label','Show reviews page '+(i+1));
      b.addEventListener('click',()=>{move(i);restart()});dots.append(b);
    }
    const counter=E('span','pr-review-counter');counter.setAttribute('aria-live','off');
    tools.append(prev,dots,counter,next);
    const heading=root.querySelector('.pr-reviews__heading');
    if(heading)heading.after(tools);
    previous.replaceWith(viewport);
    function render(){
      track.style.transform='translate3d(-'+(page*100)+'%,0,0)';
      pages.forEach((p,i)=>{p.setAttribute('aria-hidden',String(i!==page));
        // Inactive review pages are not interactive or tab-reachable.
        p.inert=i!==page;
      });
      dots.querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-current',String(i===page)));
      counter.textContent=(page+1)+' / '+PAGE_COUNT;
    }
    function move(to){page=(to+PAGE_COUNT)%PAGE_COUNT;render()}
    function restart(){
      clearInterval(timer);
      if(reduced())return;
      timer=setInterval(()=>{
        if(!document.hidden&&!root.matches(':hover')&&!root.contains(document.activeElement))move(page+1);
      },window.matchMedia('(max-width:700px)').matches?16000:AUTO_MS);
    }
    prev.addEventListener('click',()=>{move(page-1);restart()});
    next.addEventListener('click',()=>{move(page+1);restart()});
    root.addEventListener('keydown',e=>{
      if(!['ArrowRight','ArrowLeft'].includes(e.key))return;
      if(e.target.closest('input,textarea,select'))return;
      e.preventDefault();move(page+(e.key==='ArrowRight'?1:-1));restart();
    });
    // Swipe changes page instead of permitting horizontal gallery scroll.
    let startX=null,startY=null;
    viewport.addEventListener('touchstart',e=>{startX=e.touches[0].clientX;startY=e.touches[0].clientY},{passive:true});
    viewport.addEventListener('touchend',e=>{
      if(startX===null)return;
      const dx=e.changedTouches[0].clientX-startX,dy=e.changedTouches[0].clientY-startY;
      if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.3){move(page+(dx<0?1:-1));restart()}
      startX=startY=null;
    },{passive:true});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)clearInterval(timer);else restart()});
    window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change',restart);
    render();restart();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
