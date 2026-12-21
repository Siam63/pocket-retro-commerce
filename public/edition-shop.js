import { renderGamingBundles, scrollToGamingBundles } from './bundle-collection.js?v=original-1';
import { renderEditionRating } from './edition-rating.js?v=edition-details-1';
import { restockNotify, updateRestockNotify } from './restock-notify.js?v=2';
import { showProductPhoto } from './product-photo.js?v=two-editions-1';
import { colours, editions, editionHeadline, publicEdition, exteriorReferenceDisclaimer, originalSubtitle, money } from "./catalogue.js?v=original-1";

(() => {
  'use strict';
  const $ = q => document.querySelector(q);
  const create = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const state = {edition:'dual',colour:'black'};
  function choose(edition,colour) {
    if (!Object.hasOwn(editions, edition)) return;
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
      <div class="pr-ed-head"><span>ORIGINAL DUAL RAM</span><h2>${editionHeadline}</h2><p>${originalSubtitle}</p></div>
      <div class="pr-ed-layout">
        <div class="pr-ed-photo"><span id="pr-ed-tag">ORIGINAL DUAL RAM</span><img id="pr-ed-image" alt="" loading="lazy" decoding="async" hidden><div class="pr-ed-photo-empty" id="pr-ed-photo-empty" hidden>
          <span class="pr-ed-photo-swatch" aria-hidden="true"></span>
          <strong data-photo-colour></strong>
          <p>Product image pending</p><small>Exact exterior pending supplier confirmation</small>
        </div></div>
        <div class="pr-ed-panel"><div id="pr-ed-kicker">ORIGINAL DUAL RAM</div><h3 id="pr-ed-title">Choose your colour</h3>
        <div id="pr-ed-rating" class="pr-ed-rating" role="img"><span class="pr-ed-rating-stars" aria-hidden="true">★★★★★</span><strong class="pr-ed-rating-score"></strong><span class="pr-ed-rating-count"></span></div>
        <p id="pr-ed-specs"></p><div class="pr-ed-select-label">Colour: <strong id="pr-ed-colour"></strong></div>
        <div id="pr-ed-swatches" class="pr-ed-swatches" role="group" aria-label="Console colour"></div>
        <p id="pr-ed-stock" role="status"></p>
        <div class="pr-ed-buy"><strong id="pr-ed-price">—</strong></div>
        ${restockNotify}
        <p id="pr-ed-message" role="status">Online ordering is temporarily paused.</p></div>
      </div>
      <p class="pr-ed-disclaimer pr-ed-exterior-reference">${exteriorReferenceDisclaimer}</p>
      <section id="pr-bundle-collection" aria-labelledby="pr-bundle-collection-title">${renderGamingBundles()}</section>
      <div class="pr-ed-feature pr-dual-explainer" id="pr-ed-dual-feature" hidden>
        <div class="pr-dual-explainer__head"><span>UNDER THE SHELL</span><h3>What does Dual RAM mean?</h3><p>The R36S Original uses two RAM chips on its circuit board. See their placement below.</p></div>
        <div class="pr-dual-explainer__grid">
          <figure><img src="/images/dual-ram-board-reference.webp" alt="R36S circuit board with two RAM chips stacked on the left side of the processor" loading="lazy"><figcaption><strong>Two RAM chips</strong><span>Visible together in the upper-left area of the motherboard.</span></figcaption></figure>
          <figure><img src="/images/dual-ram-chip-promo.webp" alt="R36S Original promotional illustration showing its dual-chip board design" loading="lazy"><figcaption><strong>ArkOS 2.0 · R36S Original</strong><span>Illustrative promotional image; internal components are shown for explanation.</span></figcaption></figure>
        </div>
        <p class="pr-dual-explainer__note">Dual RAM describes the two RAM chips fitted to the motherboard, not two removable memory-card slots. Confirm the exact supplied hardware on arrival.</p>
      </div>`;
    $('#shop .sectionhead').before(section);
    scrollToGamingBundles();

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
    updateRestockNotify($('[data-restock-signup]'), { edition: state.edition, colour: state.colour,
      label: edition.name + ' · ' + label, source: 'catalogue' });
    $('#pr-ed-kicker').textContent=edition.name.toUpperCase();
    $('#pr-ed-tag').textContent=edition.name.toUpperCase();
    $('#pr-ed-title').textContent=edition.name+' · '+label;
    renderEditionRating($('#pr-ed-rating'),edition.rating);
    $('#pr-ed-specs').textContent=edition.features.join(' · ');
    showProductPhoto($('#pr-ed-image'), {
      edition: state.edition, colour: state.colour, sizes: '(max-width: 760px) 85vw, 43vw',
      empty: $('#pr-ed-photo-empty'),
    });
    const image = $('#pr-ed-image');
    image.dataset.metaProduct = state.edition + ':' + state.colour;
    image.dataset.metaPrice = edition.price;
    image.dataset.metaName = edition.name + ' · ' + label;
    window.dispatchEvent(new Event('pr:meta-product'));
    $('#pr-ed-dual-feature').hidden=!dual;
    $('#pr-ed-stock').textContent='Checking availability…';
    $('#pr-ed-stock').dataset.available='false';
    $('#pr-ed-price').textContent=money(edition.price);
    $('#pr-ed-message').textContent='Contact us with any ordering questions.';

  }
  function init() {
    const params = new URLSearchParams(location.search);
    const edition = publicEdition(params.get('edition')) || 'dual', colour = params.get('colour');
    if (Object.hasOwn(editions, edition) ) {
      state.edition = edition;
      state.colour = editions[edition].colours.includes(colour) ? colour : editions[edition].colours[0];
    }
    install();render();
    window.addEventListener('pr:select-colour',event=>{
      const colour=event.detail?.colour;
      if (!Object.hasOwn(colours,colour||'')) return;
      const requested = publicEdition(event.detail?.edition);
      const target = Object.hasOwn(editions, requested) ? requested : state.edition;
      choose(editions[target].colours.includes(colour) ? target : 'dual', colour);
    });
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
