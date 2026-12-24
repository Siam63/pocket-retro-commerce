import { offer, offerActive, offerChoice, saveOfferChoice } from './offer.js?v=1';

const popupDelay = 7000;
const retryDelay = 2000;
const frameTime = 1000 / 30;

// Snow sits behind the page content and never receives clicks. The hero has a
// solid background, so it gets its own layer behind its text and photo.
export function installSnow() {
  if (!offerActive()) return;
  startSnow(document.body);
  const hero = document.querySelector('.hero');
  if (hero) startSnow(hero);
}

function startSnow(container) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.createElement('canvas');
  canvas.className = 'pr-snow';
  canvas.setAttribute('aria-hidden', 'true');
  const context = canvas.getContext('2d');
  if (!context) return;
  container.prepend(canvas);
  let width = 0;
  let height = 0;
  let flakes = [];
  let frame = 0;
  let last = 0;

  const flake = () => ({
    x: Math.random() * width, y: Math.random() * height,
    radius: .8 + Math.random() * 1.8, speed: 12 + Math.random() * 22,
    drift: 4 + Math.random() * 10, phase: Math.random() * Math.PI * 2,
    alpha: .18 + Math.random() * .34,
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
    if (widthChanged) flakes = Array.from({ length: width < 760 ? 26 : 55 }, flake);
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
      context.globalAlpha = item.alpha;
      context.beginPath();
      context.arc(item.x + Math.sin(item.phase) * item.drift, item.y, item.radius, 0, Math.PI * 2);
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
  // Also covers a hero that starts hidden on another page.
  new ResizeObserver(resize).observe(canvas);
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
