import { colours, editions, money } from '../catalogue.js?v=free-shipping-1';
import { freeShippingLabel } from '../shipping-policy.js?v=free-shipping-1';
import { dress, lookOrder, shellPhoto, showPhoto } from './looks.js?v=redesign-2';

// Shopify applies the saving through the automatic discount "2-Player Bundle".
// Change the amount there and here together.
export const twoPlayerSavingCents = 1999;
const players = [1, 2];
const chosen = { 1: 'purple', 2: 'green' };

export function twoPlayerPrice(first, second) {
  const separate = first.price_cents + second.price_cents;
  return { separate, bundle: separate - twoPlayerSavingCents };
}

export const colourOptions = () => lookOrder.map(key => `<option value="${key}">${colours[key][0]}</option>`).join('');

export function twoPlayerCard() {
  return `<article class="nx-card" data-bundle="two-player">
    <div class="nx-card-photo nx-two">${players.map(n => `<div class="nx-field" data-two-side="${n}">
      <img data-two-photo="${n}" sizes="(max-width: 900px) 40vw, 290px" loading="lazy" decoding="async"></div>`).join('')}
      <p class="nx-sticker nx-display">Save <span data-two-saving></span></p></div>
    <div class="nx-card-body">
      <h3 class="nx-display">2-Player Bundle</h3>
      <p>Two genuine Dual RAM consoles, any two colours. A 64GB microSD card with each.</p>
      <div class="nx-options">${players.map(n => `<label>Player ${n} colour
        <select data-two-colour="${n}">${colourOptions()}</select></label>`).join('')}</div>
      <div class="nx-card-price"><strong class="nx-display" data-two-price></strong>
        <p>Bought separately: <s data-two-separate></s>. ${freeShippingLabel}.</p></div>
      <div class="nx-actions"><button class="nx-button" type="button" data-two-add>Add both to cart</button>
        <button class="nx-button nx-outline" type="button" data-two-buy>Buy now</button></div>
      <p class="nx-message" role="status"></p>
      <p class="nx-small">The bundle price shows in your cart. It can't be combined with a discount code, so you get whichever saves more.</p>
    </div>
  </article>`;
}

let submitting = false;
let catalogue = { products: [], status: 'loading' };

export function installTwoPlayerBundle(add) {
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
        if (message) card.querySelector('.nx-message').textContent = message;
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
    dress(card.querySelector(`[data-two-side="${n}"]`), chosen[n]);
    showPhoto(card.querySelector(`[data-two-photo="${n}"]`), shellPhoto(chosen[n]));
    for (const option of card.querySelector(`[data-two-colour="${n}"]`).options) {
      const product = catalogue.products.find(item => item.edition === 'dual' && item.colour === option.value);
      const soldOut = catalogue.status === 'ready' && !product?.available;
      option.disabled = soldOut;
      option.textContent = colours[option.value][0] + (soldOut ? ' (sold out)' : '');
    }
  }
  const price = twoPlayerPrice(...pair.map(product => product || { price_cents: editions.dual.price }));
  card.querySelector('[data-two-price]').textContent = money(price.bundle).replace(' CAD', '');
  card.querySelector('[data-two-separate]').textContent = money(price.separate).replace(' CAD', '');
  card.querySelector('[data-two-saving]').textContent = '$' + (twoPlayerSavingCents / 100).toFixed(2);
  const available = pair.every(product => product?.available);
  const ready = available && catalogue.cartEnabled && !submitting;
  card.querySelector('[data-two-add]').disabled = !ready;
  const buy = card.querySelector('[data-two-buy]');
  buy.hidden = catalogue.status !== 'loading' && !(catalogue.cartEnabled && catalogue.purchasingEnabled);
  buy.disabled = !ready;
  card.querySelector('.nx-message').textContent = available || catalogue.status === 'loading' ? ''
    : catalogue.status === 'offline' ? 'Unable to check live stock. Refresh the page to try again.' : 'Choose colours that are in stock.';
}
