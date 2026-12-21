/* Pocket Retro mobile menu, hero and storefront highlights. */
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
  function installHero(){
    const hero=$('main .hero');if(!hero || $('.pr-hero-copy',hero))return;
    const copy=make('div','pr-hero-copy');
    while(hero.firstChild)copy.append(hero.firstChild);
    hero.append(copy);
    const trust=make('div','pr-hero-trust');
    trust.append(make('span','','Genuine R36S hardware'), make('span','pr-hero-colour-count','12 colours to choose from'));
    copy.append(trust);
    const primary=$('a.primary',copy);
    if(primary && primary.getAttribute('href')==='#shop'){primary.setAttribute('href','#colours');primary.textContent='Explore the colours →';}
    const visual=make('div','pr-hero-visual');visual.setAttribute('aria-label','Featured R36S handheld console');
    const pic=make('img','pr-hero-main');pic.alt='R36S retro gaming console';pic.decoding='async';pic.src='/images/r36s-hero-image.png';
    pic.srcset='/images/responsive/r36s-hero-image-480.webp 480w, /images/responsive/r36s-hero-image-960.webp 960w';
    pic.sizes='(max-width: 700px) 92vw, 45vw';
    const label=make('div','pr-hero-label');label.textContent='Pick your favourite colour';
    label.append(make('small','','Explore the R36S collection'));
    visual.append(pic,label);hero.append(visual);
  }
  function installHighlights(){
    const hero=$('main .hero');if(!hero || $('#pr-highlights'))return;
    const section=make('section','pr-highlights');section.id='pr-highlights';
    const items=[
      ['◈','Ready for nostalgia','Classic handheld gaming in a portable format.'],
      ['▣','R36S Original','Genuine Dual RAM hardware.'],
      ['✦','Tracked shipping','Shipping options are confirmed at checkout.'],
      ['⌖','Local pickup','Pickup is available in Ajax, Ontario.']
    ];
    for(const [icon,head,desc] of items){
      const item=make('div','pr-highlight');item.append(make('span','pr-highlight-icon',icon));
      item.append(make('strong','',head),make('p','',desc));section.append(item);
    }
    hero.insertAdjacentElement('afterend',section);
  }
  function init(){
    ROOT.classList.add('pr-experience-ready');
    installHero();installHighlights();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})();
