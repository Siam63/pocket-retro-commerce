/* Pocket Retro live inventory presentation. D1 owns stock. No checkout state changes.
 * Existing console notification subscriptions are used for out-of-stock consoles.
 * Accessory notifications are explicit manual requests to Pocket Retro support.
 */
import { colours, editions, legacyConsoleVariant } from './catalogue.js?v=catalogue-filter-1';

(() => {
  'use strict';
  const REFRESH_MS = 30000;
  const byVariant = new Map();
  const bySku = new Map();
  let loaded = false, pending = null, timer = 0;
  const $ = (selector, scope=document) => scope.querySelector(selector);
  const $$ = (selector, scope=document) => Array.from(scope.querySelectorAll(selector));
  const inventory = p => Math.max(0, Math.floor(Number(p?.stock) || 0));
  const key = (edition, colour) => `${edition}:${colour}`;

  function identify(p) {
    if (p?.edition && p?.colour) return {edition:p.edition,colour:p.colour};
    return legacyConsoleVariant(p?.id);
  }

  function rebuild(products) {
    byVariant.clear();
    bySku.clear();
    for (const p of products) {
      if (!p || typeof p.id !== 'string') continue;
      const variant = identify(p);
      if (variant) byVariant.set(key(variant.edition,variant.colour),p);
      else bySku.set(p.accessory || p.id,p);
      bySku.set(p.id,p);
    }
  }

  function actualProduct(card) {
    if (card.dataset.consoleEdition && card.dataset.consoleColour)
      return byVariant.get(key(card.dataset.consoleEdition,card.dataset.consoleColour));
    const id = card.dataset.variant || $('[data-add]',card)?.dataset.add;
    if (id && bySku.has(id)) return bySku.get(id);
    // Fallback only for accessory cards without an explicit variant attribute.
    const title = $('h3',card)?.textContent?.trim().toLowerCase();
    if (!card.dataset.consoleColour && title) {
      for (const p of bySku.values()) {
        if (!identify(p) && p.name?.trim().toLowerCase() === title) return p;
      }
    }
    return undefined;
  }

  function selection(card,p) {
    if (card.dataset.consoleEdition && card.dataset.consoleColour)
      return {edition:card.dataset.consoleEdition,colour:card.dataset.consoleColour};
    const variant = identify(p);
    if (variant) return variant;
    return {accessory: p?.accessory || p?.id, name:p?.name || $('h3',card)?.textContent?.trim() || 'Accessory'};
  }

  function openConsoleSignup(value) {
    const route = window.prNavigate;
    if (typeof route === 'function') route('/consoles');
    else if (!location.pathname.startsWith('/consoles')) { location.href='/consoles'; return; }
    window.dispatchEvent(new CustomEvent('pr:select-colour',{detail:value}));
    requestAnimationFrame(() => {
      const section = $('#pr-edition-shop');
      section?.scrollIntoView({behavior:'smooth',block:'start'});
      const signup = $('[data-restock-signup]',section || document);
      if (signup && !signup.hidden) $('input[name="email"]',signup)?.focus({preventScroll:true});
    });
  }

  function accessoryDialog() {
    let dialog = $('#pr-accessory-notify');
    if (dialog) return dialog;
    dialog = document.createElement('dialog');
    dialog.id = 'pr-accessory-notify';
    dialog.className = 'pr-stock-dialog';
    dialog.innerHTML = `<form method="dialog" class="pr-stock-dialog-close"><button type="submit" aria-label="Close notification request">×</button></form>
      <form class="pr-accessory-notify-form">
        <span class="pr-stock-dialog-eyebrow">POCKET RETRO</span><h2>Notify Me When Available</h2>
        <p class="pr-stock-dialog-item"></p>
        <p>This sends an availability request to our team. Accessory emails are handled manually; this is not an automatic stock alert or a reservation.</p>
        <div class="pr-stock-form-grid"><label>First name<input name="first_name" autocomplete="given-name" maxlength="80" required></label><label>Last name<input name="last_name" autocomplete="family-name" maxlength="80" required></label></div>
        <label>Email<input name="email" autocomplete="email" type="email" maxlength="180" required></label>
        <label hidden>Website<input name="website" tabindex="-1" autocomplete="off"></label>
        <button type="submit" class="primary">Request Availability Email</button>
        <p class="pr-stock-dialog-result" role="status" aria-live="polite"></p>
      </form>`;
    document.body.append(dialog);
    const form = $('.pr-accessory-notify-form',dialog);
    form.addEventListener('submit',async e => {
      e.preventDefault();
      const button = $('[type="submit"]',form),status=$('[role="status"]',form);
      if (button.disabled) return;
      const name = dialog.dataset.itemName || 'Accessory';
      const sku = dialog.dataset.itemSku || '';
      button.disabled = true; status.textContent='Submitting request…';
      try {
        const data = Object.fromEntries(new FormData(form));
        const response = await fetch('/api/contact',{
          method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({ ...data,kind:'general',subject:'Availability notification request',
            description:`Please email me when ${name} (${sku}) becomes available. This is an availability inquiry, not a reservation.` })
        });
        const result = await response.json().catch(()=>({}));
        if (!response.ok || !result.ok) throw new Error(result.error || 'Unable to send your request.');
        status.textContent='Request received. Pocket Retro can follow up with you by email about availability.';
        form.reset();
      } catch(error) { status.textContent=error.message || 'Unable to send your request.'; }
      finally { button.disabled = false; }
    });
    dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
    return dialog;
  }

  function openAccessoryRequest(value) {
    const dialog = accessoryDialog();
    dialog.dataset.itemName=value.name;
    dialog.dataset.itemSku=value.accessory || '';
    $('.pr-stock-dialog-item',dialog).textContent=value.name;
    $('.pr-stock-dialog-result',dialog).textContent='';
    if (typeof dialog.showModal==='function') dialog.showModal();
    else location.href='/contact';
  }

  function act(value) {
    if (value.edition && value.colour) openConsoleSignup(value);
    else openAccessoryRequest(value);
  }

  function paintCard(card) {
    const p=actualProduct(card);
    const stock=inventory(p);
    const label=$('.stock',card);
    if (!label) return;
    const available = loaded && stock > 0;
    if (available) {
      const newLabel = stock+' IN STOCK';
      if (label.textContent !== newLabel) label.textContent=newLabel;
      if (label.hidden) label.hidden=false;
      if (label.classList.contains('sold')) label.classList.remove('sold');
    } else {
      if (!label.hidden) label.hidden=true;
    }
    let action=$('.pr-live-notify',card);
    if (loaded && !available) {
      if (!action) {
        action=document.createElement('button');action.type='button';
        action.className='pr-live-notify';action.textContent='Notify Me When Available';
        label.after(action);
        action.addEventListener('click',()=>act(selection(card,actualProduct(card))));
      }
    } else action?.remove();
  }

  function paintEdition() {
    const status=$('#pr-ed-stock'), signup=$('[data-restock-signup]');
    if (!status || !signup) return;
    const kicker=($('#pr-ed-kicker')?.textContent||'').toUpperCase();
    const edition=kicker.includes('DUAL')?'dual':kicker.includes('STANDARD')?'standard':kicker.includes('LITE')?'lite':null;
    const selected=($('#pr-ed-colour')?.textContent||'').trim().toLowerCase();
    const colour=Object.entries(colours).find(([,value])=>value[0].toLowerCase()===selected)?.[0];
    if (!edition || !colour) return;
    const p=byVariant.get(key(edition,colour));
    const stock=inventory(p);
    const value=!loaded?'Checking availability…':stock>0?stock+' IN STOCK':'Notify Me When Available';
    if (status.textContent!==value) status.textContent=value;
    const shouldHide=!loaded || stock>0;
    if (signup.hidden!==shouldHide) signup.hidden=shouldHide;
    status.dataset.available=String(loaded && stock>0);
  }

  function paint() {
    if (!loaded) return;
    $$('#products .product').forEach(paintCard);
    paintEdition();
    // The carousel uses the same API but may have its own edition selection.
  }

  function schedulePaint() {
    if (timer) return;
    timer=requestAnimationFrame(()=>{timer=0;paint();});
  }

  async function refresh() {
    if (pending) return pending;
    pending=(async()=>{
      try {
        const response=await fetch('/api/products',{cache:'no-store',headers:{'Cache-Control':'no-cache'}});
        if (!response.ok) throw Error('Inventory unavailable');
        const result=await response.json();
        if (!Array.isArray(result.products)) throw Error('Invalid inventory');
        rebuild(result.products);
        loaded=true;
        schedulePaint();
      } catch(error) {
        // Never fabricate stock quantities when the API is unavailable.
        console.warn('Pocket Retro: unable to refresh stock availability.');
      } finally { pending=null; }
    })();
    return pending;
  }

  function start() {
    refresh();
    const main=$('main');
    if (main) new MutationObserver(records=>{
      if (records.some(record=>record.target.closest?.('#products,#pr-edition-shop')))
        schedulePaint();
    }).observe(main,{childList:true,subtree:true});
    setInterval(()=>{if(!document.hidden)refresh();},REFRESH_MS);
    window.addEventListener('focus',refresh);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
    window.addEventListener('popstate',schedulePaint);
  }
  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',start,{once:true});
  else start();
})();
