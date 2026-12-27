import { canadianFreeShippingCents, freeShippingCents } from '../shipping-policy.js?v=two-player-1';
import { offer, offerActive, offerChoice, saveOfferChoice } from './offer.js?v=1';

const popupDelay = 7000;
const retryDelay = 2000;
const frameTime = 1000 / 30;
const cursorReach = 120;

// Page copy states the regular minimum. Swap it while the offer lowers it.
export function showFreeShippingMinimum() {
  if (freeShippingCents() === canadianFreeShippingCents) return;
  for (const element of document.querySelectorAll('[data-free-shipping]')) {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      node.data = node.data.replaceAll('$' + canadianFreeShippingCents / 100, '$' + freeShippingCents() / 100);
    }
  }
}

// Snow falls on the page background only. Cards and panels cover it.
export function installSnow() {
  if (!offerActive()) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.createElement('canvas');
  canvas.className = 'pr-snow';
  canvas.setAttribute('aria-hidden', 'true');
  const context = canvas.getContext('2d');
  if (!context) return;
  document.body.prepend(canvas);
  let width = 0;
  let height = 0;
  let flakes = [];
  let frame = 0;
  let last = 0;
  let cursor = null;

  const flake = () => ({
    x: Math.random() * width, y: Math.random() * height,
    radius: .8 + Math.random() * 1.8, speed: 12 + Math.random() * 22,
    drift: 4 + Math.random() * 10, phase: Math.random() * Math.PI * 2,
    alpha: .28 + Math.random() * .4, pushX: 0, pushY: 0,
  });
  function resize() {
    // Mobile browsers change the height while scrolling. Keep the flakes in place.
    const widthChanged = canvas.clientWidth !== width;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (widthChanged) flakes = Array.from({ length: width < 760 ? 40 : 90 }, flake);
  }
  function draw(time) {
    frame = requestAnimationFrame(draw);
    if (!width || time - last < frameTime) return;
    const seconds = Math.min((time - last) / 1000, .1);
    last = time;
    context.clearRect(0, 0, width, height);
    context.fillStyle = '#e4f2ff';
    for (const item of flakes) {
      item.y += item.speed * seconds;
      item.phase += seconds * .6;
      if (item.y > height + 4) {
        item.y = -4;
        item.x = Math.random() * width;
      }
      const x = item.x + Math.sin(item.phase) * item.drift;
      if (cursor) {
        const dx = x + item.pushX - cursor.x;
        const dy = item.y + item.pushY - cursor.y;
        const distance = Math.hypot(dx, dy) || 1;
        const force = Math.max(0, 1 - distance / cursorReach) * 260 * seconds;
        item.pushX += dx / distance * force;
        item.pushY += dy / distance * force;
      }
      const settle = Math.exp(-seconds * 1.4);
      item.pushX *= settle;
      item.pushY *= settle;
      context.globalAlpha = item.alpha;
      context.beginPath();
      context.arc(x + item.pushX, item.y + item.pushY, item.radius, 0, Math.PI * 2);
      context.fill();
    }
  }
  function sync() {
    cancelAnimationFrame(frame);
    context.clearRect(0, 0, width, height);
    if (!document.hidden && !reduced.matches) frame = requestAnimationFrame(draw);
  }
  resize();
  sync();
  new ResizeObserver(resize).observe(canvas);
  // Flakes drift aside for the cursor, then settle back.
  addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse') cursor = { x: event.clientX, y: event.clientY };
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { cursor = null; });
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', sync);
}

function interrupted() {
  return document.hidden || document.querySelector('dialog[open], .pixel-launcher[aria-expanded="true"]') ||
    document.body.classList.contains('pr-menu-open') || location.pathname.startsWith('/checkout') ||
    document.activeElement?.matches('input, textarea, select');
}

export function installOffer({ canOffer, onClaim }) {
  if (!offerActive() || offerChoice()) return;
  function show() {
    if (!offerActive() || offerChoice()) return;
    if (interrupted() || !canOffer()) {
      setTimeout(show, retryDelay);
      return;
    }
    const dialog = document.createElement('dialog');
    dialog.className = 'pr-offer';
    dialog.setAttribute('aria-labelledby', 'pr-offer-title');
    dialog.setAttribute('aria-describedby', 'pr-offer-detail');
    dialog.innerHTML = `
      <div class="pr-offer-body">
        <button class="pr-offer-close" type="button" aria-label="Close offer">×</button>
        <span class="pr-offer-eyebrow">HOLIDAY OFFER</span>
        <h2 id="pr-offer-title" tabindex="-1" autofocus><strong>${offer.percent}% off</strong> your entire order</h2>
        <p id="pr-offer-detail">No minimum. Claim it now and the discount comes off automatically in your cart.</p>
        <button class="pr-offer-claim" type="button">Claim my ${offer.percent}% off</button>
        <button class="pr-offer-dismiss" type="button">No thanks</button>
        <small>Ends ${offer.endLabel}. Applies to products, before shipping and taxes. Cannot be combined with another discount code.</small>
      </div>`;
    const close = () => dialog.close();
    dialog.querySelector('.pr-offer-close').addEventListener('click', close);
    dialog.querySelector('.pr-offer-dismiss').addEventListener('click', close);
    dialog.querySelector('.pr-offer-claim').addEventListener('click', () => {
      saveOfferChoice('claimed');
      close();
      onClaim();
    });
    dialog.addEventListener('click', event => { if (event.target === dialog) close(); });
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    document.body.append(dialog);
    dialog.showModal();
    // Record it now, so leaving the page with the offer open does not bring it back.
    saveOfferChoice('dismissed');
  }
  setTimeout(show, popupDelay);
}
