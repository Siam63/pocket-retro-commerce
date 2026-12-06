import { restockInquiry } from './contact-form.js?v=shared-console-1';
import { showProductPhoto } from './product-photo.js?v=shared-console-1';
import { colours, editions, money } from "./catalogue.js?v=shared-console-1";

(() => {
  'use strict';
  const $ = q => document.querySelector(q);
  const create = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const state = {edition:'standard',colour:'black'};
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
        <div class="pr-ed-photo"><span id="pr-ed-tag">STANDARD EDITION</span><img id="pr-ed-image" alt="" loading="lazy" decoding="async" hidden><div class="pr-ed-photo-empty" id="pr-ed-photo-empty" hidden>
          <span class="pr-ed-photo-swatch" aria-hidden="true"></span>
          <strong data-photo-colour></strong>
          <p>Product image pending</p><small>Exact exterior pending supplier confirmation</small>
        </div><small class="pr-ed-photo-caption" id="pr-ed-photo-caption" hidden></small></div>
        <div class="pr-ed-panel"><div id="pr-ed-kicker">STANDARD EDITION</div><h3 id="pr-ed-title">Choose your colour</h3>
        <div id="pr-ed-rating" class="pr-ed-rating" role="img" aria-label="4.8 out of 5 stars based on 47 ratings"><span class="pr-ed-rating-stars pr-ed-rating-stars-standard" aria-hidden="true">★★★★★</span><strong class="pr-ed-rating-score">4.8</strong><span class="pr-ed-rating-count">(47)</span></div>
        <p id="pr-ed-specs"></p><div class="pr-ed-select-label">Colour: <strong id="pr-ed-colour"></strong></div>
        <div id="pr-ed-swatches" class="pr-ed-swatches" role="group" aria-label="Console colour"></div>
        <p id="pr-ed-stock" role="status"></p>
        <div class="pr-ed-buy"><strong id="pr-ed-price">—</strong></div>
        ${restockInquiry}
        <p id="pr-ed-message" role="status">Online ordering is temporarily paused.</p></div>
      </div>
      <div class="pr-ed-feature pr-dual-explainer" id="pr-ed-dual-feature" hidden>
        <div class="pr-dual-explainer__head"><span>UNDER THE SHELL</span><h3>What does Dual RAM mean?</h3><p>This edition uses two RAM chips on its circuit board. Here is the board layout shown in your hardware reference.</p></div>
        <div class="pr-dual-explainer__grid">
          <figure><img src="/images/dual-ram-board-reference.webp" alt="R36S circuit board with two RAM chips stacked on the left side of the processor" loading="lazy"><figcaption><strong>Two RAM chips</strong><span>Visible together in the upper-left area of the motherboard.</span></figcaption></figure>
          <figure><img src="/images/dual-ram-chip-promo.webp" alt="Dual RAM Edition R36S promotional illustration showing its dual-chip board design" loading="lazy"><figcaption><strong>ArkOS 2.0 · Dual RAM Edition</strong><span>Illustrative promotional image; internal components are shown for explanation.</span></figcaption></figure>
        </div>
        <p class="pr-dual-explainer__note">Dual RAM describes the two RAM chips fitted to the motherboard, not two removable memory-card slots. Confirm the exact supplied hardware on arrival.</p>
      </div>
      <p class="pr-ed-disclaimer">Images show exterior colour references. Internal RAM-chip configuration depends on the edition you select. Game libraries can vary by supplied card.</p>`;
    ($('#colours') || $('#shop')).before(section);
    section.querySelectorAll('[data-edition]').forEach(button => {
      button.addEventListener('click', () => choose(button.dataset.edition,state.colour));
    });
    document.querySelectorAll('a[href="#colours"],a[href="#pr-bundle-offer"]').forEach(a => a.href='#pr-edition-shop');
    const nav = $('header nav');
    if (nav && !nav.querySelector('a[href="#pr-edition-shop"]')) {
      const a=create('a','','Editions');a.href='#pr-edition-shop';nav.prepend(a);
    }
  }
  function render() {
    if (!$('#pr-edition-shop')) return;
    const edition=editions[state.edition], dual=state.edition==='dual';
    document.querySelectorAll('#pr-edition-shop [data-edition]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.edition===state.edition)));
    const chips=$('#pr-ed-swatches'), restoreFocus=chips.contains(document.activeElement);
    chips.replaceChildren();
    for (const key of edition.colours) {
      const [label,hex]=colours[key];
      const b=create('button','pr-ed-chip');b.type='button';b.style.setProperty('--dot',hex);
      b.setAttribute('aria-pressed',String(state.colour===key));b.setAttribute('aria-label',label);b.title=label;
      b.append(create('i'),create('span','',label));b.addEventListener('click',()=>choose(state.edition,key));chips.append(b);
    }
    if(restoreFocus)chips.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
    const [label]=colours[state.colour];
    $('#pr-ed-colour').textContent=label;
    const inquiry=$('#pr-ed-inquiry-form');
    inquiry.elements.edition.value=state.edition;
    inquiry.elements.colour.value=state.colour;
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
    showProductPhoto($('#pr-ed-image'), {
      edition: state.edition, colour: state.colour, sizes: '(max-width: 760px) 85vw, 43vw',
      caption: $('#pr-ed-photo-caption'), empty: $('#pr-ed-photo-empty'),
    });
    $('#pr-ed-dual-feature').hidden=!dual;
    $('#pr-ed-stock').textContent='Restock in progress';
    $('#pr-ed-stock').dataset.available='false';
    $('#pr-ed-price').textContent=money(edition.price);
    $('#pr-ed-message').textContent='Online ordering is paused. Ask us about availability.';

  }
  function init() {
    install();render();
    window.addEventListener('pr:select-colour',event=>{
      const colour=event.detail?.colour;
      if (!Object.hasOwn(colours,colour||'')) return;
      choose(editions[state.edition].colours.includes(colour)?state.edition:'dual',colour);
    });
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
