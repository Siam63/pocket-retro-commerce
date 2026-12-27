import { colours, editions, money } from '../catalogue.js?v=hardware-first-1';
import { showProductPhoto } from '../product-photo.js?v=faster-images-1';

// Shopify applies the saving through the automatic discount "2-Player Bundle".
// Change the amount there and here together.
export const twoPlayerSavingCents = 1000;
const players = [1, 2];
const chosen = { 1: 'black', 2: 'purple' };

export function twoPlayerPrice(first, second) {
  const separate = first.price_cents + second.price_cents;
  return { separate, bundle: separate - twoPlayerSavingCents };
}

export function twoPlayerCard() {
  return `<article class="pr-collection-card" data-bundle="two-player">
    <div class="pr-collection-badges"><span data-two-saving></span></div>
    <div class="pr-collection-photo">${players.map(n => `<img data-two-photo="${n}" loading="lazy" decoding="async" hidden>`).join('')}</div>
    <h3>2-Player Bundle</h3>
    <div class="pr-collection-price"><strong data-two-price></strong><small><s data-two-separate></s> bought separately</small></div>
    <ul><li>Two genuine R36S Original consoles with Dual RAM</li>
      <li>A 64GB microSD card with each console</li>
      <li>Mix or match any two colours</li></ul>
    <div class="pr-two-options">${players.map(n => `<label>Player ${n} colour
      <select data-two-colour="${n}">${editions.dual.colours.map(key => `<option value="${key}">${colours[key][0]}</option>`).join('')}</select>
    </label>`).join('')}</div>
    <p data-two-shipping hidden>Ships free with Canadian standard shipping</p>
    <p>The bundle price shows in your cart. It cannot be combined with a discount code, so you get whichever saves more.</p>
    <p class="pr-two-message" role="status"></p>
    <div class="pr-two-actions"><button class="primary" type="button" data-two-add>Add to Cart</button>
      <button class="primary" type="button" data-two-buy>Buy Now</button></div>
  </article>`;
}

let submitting = false;
let catalogue = { products: [], status: 'loading' };
let freeShipping = () => Infinity;

export function installTwoPlayerBundle(add, freeShippingCents) {
  freeShipping = freeShippingCents;
  const card = document.querySelector('[data-bundle="two-player"]');
  for (const n of players) {
    const select = card.querySelector(`[data-two-colour="${n}"]`);
    select.value = chosen[n];
    select.addEventListener('change', () => {
      chosen[n] = select.value;
      renderTwoPlayerBundle(catalogue);
    });
  }
  for (const [name, buyNow] of [['add', false], ['buy', true]]) {
    card.querySelector(`[data-two-${name}]`).addEventListener('click', async () => {
      const pair = selected();
      if (submitting || !pair.every(product => product?.available)) return;
      submitting = true;
      renderTwoPlayerBundle(catalogue);
      let message = '';
      try {
        message = await add(...pair, buyNow);
      } finally {
        submitting = false;
        renderTwoPlayerBundle(catalogue);
        if (message) card.querySelector('.pr-two-message').textContent = message;
      }
    });
  }
  renderTwoPlayerBundle(catalogue);
}

function selected() {
  return players.map(n => catalogue.products.find(product => product.edition === 'dual' && product.colour === chosen[n]));
}

export function renderTwoPlayerBundle(data) {
  catalogue = data;
  const card = document.querySelector('[data-bundle="two-player"]');
  if (!card) return;
  const pair = selected();
  for (const n of players) {
    showProductPhoto(card.querySelector(`[data-two-photo="${n}"]`), {
      edition: 'dual', colour: chosen[n], image: pair[n - 1]?.image, sizes: '170px',
    });
    for (const option of card.querySelector(`[data-two-colour="${n}"]`).options) {
      const product = catalogue.products.find(item => item.edition === 'dual' && item.colour === option.value);
      const soldOut = catalogue.status === 'ready' && !product?.available;
      option.disabled = soldOut;
      option.textContent = colours[option.value][0] + (soldOut ? ' (sold out)' : '');
    }
  }
  const price = twoPlayerPrice(...pair.map(product => product || { price_cents: editions.dual.price }));
  card.querySelector('[data-two-price]').textContent = money(price.bundle);
  card.querySelector('[data-two-separate]').textContent = money(price.separate);
  card.querySelector('[data-two-saving]').textContent = 'Save $' + twoPlayerSavingCents / 100;
  card.querySelector('[data-two-shipping]').hidden = price.bundle < freeShipping();
  const available = pair.every(product => product?.available);
  const ready = available && catalogue.cartEnabled && !submitting;
  card.querySelector('[data-two-add]').disabled = !ready;
  const buy = card.querySelector('[data-two-buy]');
  buy.hidden = !(catalogue.cartEnabled && catalogue.purchasingEnabled);
  buy.disabled = !ready;
  card.querySelector('.pr-two-message').textContent = available ? ''
    : catalogue.status === 'loading' ? 'Checking availability…'
    : catalogue.status === 'offline' ? 'Unable to check live availability.' : 'Choose colours that are in stock.';
}
