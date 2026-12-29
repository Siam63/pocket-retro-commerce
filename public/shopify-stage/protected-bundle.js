import { colours, money } from '../catalogue.js?v=free-shipping-1';
import { gamingBundles } from '../bundle-collection.js?v=free-shipping-1';
import { freeShippingLabel } from '../shipping-policy.js?v=free-shipping-1';
import { dress, glassPhoto, lookOrder, showPhoto } from './looks.js?v=redesign-2';
import { colourOptions } from './two-player-bundle.js?v=redesign-2';

const bundle = gamingBundles.kit;
let chosen = lookOrder[0];
let submitting = false;
let catalogue = { products: [], status: 'loading' };

const card = () => document.querySelector('[data-bundle="kit"]');
const find = colour => catalogue.products.find(product => product.kit === 'protected' && product.colour === colour);

export function protectedBundleCard() {
  return `<article class="nx-card nx-field" data-bundle="kit">
    <div class="nx-card-photo nx-kit">
      <img src="/images/shell/hard-shell-case.webp?v=2" alt="Hard-shell carrying case" loading="lazy" decoding="async">
      <img src="/images/shell/silicone-cover.webp?v=2" alt="Black silicone cover" loading="lazy" decoding="async">
      <img data-kit-photo loading="lazy" decoding="async"></div>
    <div class="nx-card-body">
      <h3 class="nx-display">${bundle.name}</h3>
      <p><strong>${bundle.blurb}</strong> A genuine Dual RAM console, hard-shell carrying case, silicone cover and one tempered glass screen protector.</p>
      <div class="nx-options"><label>Console colour
        <select data-kit-colour>${colourOptions()}</select></label></div>
      <div class="nx-card-price pr-collection-price"><strong class="nx-display"></strong><p>${freeShippingLabel}.</p></div>
      <div class="nx-actions"><button class="nx-button" type="button" data-kit-add>Add to cart</button>
        <button class="nx-button nx-outline" type="button" data-kit-buy>Buy now</button></div>
      <p class="nx-message" role="status"></p>
      <p class="nx-small">The silicone cover is black with every console colour.</p>
    </div>
  </article>`;
}

function choose(colour) {
  chosen = colour;
  card().querySelector('[data-kit-colour]').value = colour;
  renderProtectedBundle(catalogue);
}

export function installProtectedBundle(add) {
  card().querySelector('[data-kit-colour]').addEventListener('change', event => choose(event.target.value));
  // Start from the colour the shopper is already looking at.
  window.addEventListener('pr:colour', event => choose(event.detail.colour));
  for (const [name, buyNow] of [['add', false], ['buy', true]]) {
    card().querySelector(`[data-kit-${name}]`).addEventListener('click', async () => {
      const product = find(chosen);
      if (submitting || !product?.available) return;
      submitting = true;
      renderProtectedBundle(catalogue);
      let message = '';
      try {
        message = await add(product, undefined, buyNow);
      } finally {
        submitting = false;
        renderProtectedBundle(catalogue);
        if (message) card().querySelector('.nx-message').textContent = message;
      }
    });
  }
  choose(chosen);
}

export function renderProtectedBundle(data) {
  catalogue = data;
  const root = card();
  if (!root) return;
  dress(root, chosen);
  showPhoto(root.querySelector('[data-kit-photo]'), glassPhoto(chosen));
  for (const option of root.querySelector('[data-kit-colour]').options) {
    const soldOut = catalogue.status === 'ready' && !find(option.value)?.available;
    option.disabled = soldOut;
    option.textContent = colours[option.value][0] + (soldOut ? ' (sold out)' : '');
  }
  const product = find(chosen);
  root.querySelector('.pr-collection-price strong').textContent = money(product?.price_cents ?? bundle.priceCents).replace(' CAD', '');
  const ready = product?.available && catalogue.cartEnabled && !submitting;
  root.querySelector('[data-kit-add]').disabled = !ready;
  const buy = root.querySelector('[data-kit-buy]');
  buy.hidden = catalogue.status !== 'loading' && !(catalogue.cartEnabled && catalogue.purchasingEnabled);
  buy.disabled = !ready;
  root.querySelector('.nx-message').textContent = product?.available || catalogue.status === 'loading' ? ''
    : catalogue.status === 'offline' ? 'Unable to check live stock. Refresh the page to try again.' : 'Choose a colour that is in stock.';
}
