import { colours, editions, money } from '../catalogue.js?v=hardware-first-1';
import { gamingBundles, protectedConsolePhoto } from '../bundle-collection.js?v=glass-colours-1';

const bundle = gamingBundles.kit;
let chosen = bundle.colour;
let submitting = false;
let catalogue = { products: [], status: 'loading' };

const card = () => document.querySelector('[data-bundle="kit"]');
const find = colour => catalogue.products.find(product => product.kit === 'protected' && product.colour === colour);

export function protectedBundleActions() {
  return `<div class="pr-two-options pr-kit-options"><label>Console colour
      <select data-kit-colour>${editions.dual.colours.map(key => `<option value="${key}">${colours[key][0]}</option>`).join('')}</select>
    </label></div>
    <p>The silicone cover is black with every console colour.</p>
    <p class="pr-two-message" role="status"></p>
    <div class="pr-two-actions"><button class="primary" type="button" data-kit-add>Add to Cart</button>
      <button class="primary" type="button" data-kit-buy>Buy Now</button></div>`;
}

export function installProtectedBundle(add) {
  const select = card().querySelector('[data-kit-colour]');
  select.value = chosen;
  select.addEventListener('change', () => {
    chosen = select.value;
    Object.assign(card().querySelector('[data-kit-photo]'), protectedConsolePhoto(chosen));
    renderProtectedBundle(catalogue);
  });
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
        if (message) card().querySelector('.pr-two-message').textContent = message;
      }
    });
  }
  renderProtectedBundle(catalogue);
}

export function renderProtectedBundle(data) {
  catalogue = data;
  const root = card();
  if (!root?.querySelector('[data-kit-colour]')) return;
  for (const option of root.querySelector('[data-kit-colour]').options) {
    const soldOut = catalogue.status === 'ready' && !find(option.value)?.available;
    option.disabled = soldOut;
    option.textContent = colours[option.value][0] + (soldOut ? ' (sold out)' : '');
  }
  const product = find(chosen);
  root.querySelector('.pr-collection-price strong').textContent = money(product?.price_cents ?? bundle.priceCents);
  const ready = product?.available && catalogue.cartEnabled && !submitting;
  root.querySelector('[data-kit-add]').disabled = !ready;
  const buy = root.querySelector('[data-kit-buy]');
  buy.hidden = !(catalogue.cartEnabled && catalogue.purchasingEnabled);
  buy.disabled = !ready;
  root.querySelector('.pr-two-message').textContent = product?.available ? ''
    : catalogue.status === 'loading' ? 'Checking availability…'
    : catalogue.status === 'offline' ? 'Unable to check live availability.' : 'Choose a colour that is in stock.';
}
