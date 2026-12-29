import { dress, lookOrder, photoVersion, shellColour, shellPhoto, showPhoto } from './looks.js?v=c0a80dcb3d6d';
import { hidesRestockSignup, purchaseMessage } from './purchase-state.js?v=953ebb781c29';
import { restockNotify, updateRestockNotify } from '../restock-notify.js?v=4cbbce8f3473';
import { colours, editions, priceTag } from '../catalogue.js?v=c954f97288d3';

const $ = selector => document.querySelector(selector);
const edition = editions.dual;
// Pages with their own buying decision, or none, do without the quick-buy bar.
const barPages = ['/', '/consoles', '/reviews', '/faq', '/about'];
let colour = lookOrder[0];
let catalogue = { products: [], status: 'loading', cartEnabled: false };
let addToCart;
let submitting = false;
let heroVisible = true;

const priceText = product => priceTag(product?.price_cents ?? edition.price);
const find = key => catalogue.products.find(product => product.edition === 'dual' && product.colour === key);

async function buy(buyNow) {
  const product = find(colour);
  if (submitting || !product?.available) return;
  submitting = true;
  updatePurchaseButtons(product);
  let message = '';
  try {
    message = await addToCart(product, undefined, buyNow);
  } finally {
    submitting = false;
    renderSelection();
    if (message && find(colour)?.id === product.id) $('#pr-ed-message').textContent = message;
  }
}

function choose(key) {
  colour = key;
  renderSelection();
  window.dispatchEvent(new CustomEvent('pr:colour', { detail: { colour } }));
}

export function installEditionShop(add) {
  addToCart = add;
  const requested = new URLSearchParams(location.search).get('colour');
  if (lookOrder.includes(requested)) colour = requested;
  $('#pr-ed-swatches').replaceChildren(...lookOrder.map(key => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'nx-swatch';
    button.dataset.colour = key;
    button.style.backgroundColor = shellColour(key);
    button.addEventListener('click', () => choose(key));
    return button;
  }));
  $('#pr-ed-restock').innerHTML = restockNotify;
  for (const [id, buyNow] of [['#pr-ed-add', false], ['#pr-ed-now', true], ['#pr-bar-add', false]])
    $(id).addEventListener('click', () => buy(buyNow));
  window.addEventListener('pr:select-colour', event => {
    if (lookOrder.includes(event.detail?.colour)) choose(event.detail.colour);
  });
  window.addEventListener('pr:route', renderBar);
  new IntersectionObserver(([entry]) => {
    heroVisible = entry.isIntersecting;
    renderBar();
  }).observe($('#pr-edition-shop'));
  choose(colour);
}

function renderBar() {
  const path = location.pathname.replace(/\/$/, '') || '/';
  const shown = barPages.includes(path) && !(heroVisible && ['/', '/consoles'].includes(path));
  $('#pr-buy-bar').dataset.shown = String(shown);
  document.documentElement.toggleAttribute('data-buy-bar', shown);
}

function renderSelection() {
  const product = find(colour);
  const [label] = colours[colour];
  const name = edition.name + ' · ' + label;
  dress(document.documentElement, colour);
  for (const button of $('#pr-ed-swatches').children) {
    const key = button.dataset.colour;
    const soldOut = catalogue.status === 'ready' && !find(key)?.available;
    button.setAttribute('aria-pressed', String(key === colour));
    button.setAttribute('aria-label', colours[key][0] + (soldOut ? ', sold out' : ''));
    button.title = button.getAttribute('aria-label');
    button.toggleAttribute('data-sold', soldOut);
  }
  const image = $('#pr-ed-image');
  showPhoto(image, shellPhoto(colour));
  image.dataset.metaProduct = product?.id || 'dual:' + colour;
  image.dataset.metaPrice = product?.price_cents ?? edition.price;
  image.dataset.metaName = name;
  window.dispatchEvent(new Event('pr:meta-product'));

  $('#pr-ed-colour').textContent = label;
  const stock = $('#pr-ed-stock');
  stock.dataset.available = String(Boolean(product?.available));
  stock.textContent = product ? (product.available ? 'In stock' : 'Sold out')
    : catalogue.status === 'loading' ? 'Checking stock…'
    : catalogue.status === 'offline' ? 'Unable to check live stock' : 'Currently unavailable';
  for (const id of ['#pr-ed-price', '#pr-real-price', '#pr-bar-price']) $(id).textContent = priceText(product);
  $('#pr-bar-colour').textContent = label;
  showPhoto($('#pr-bar-image'), { src: `/images/shell/${colour}-560.webp?v=${photoVersion}` });
  updateRestockNotify($('[data-restock-signup]'), { edition: 'dual', colour, label: name, source: 'shopify',
    hidden: hidesRestockSignup(catalogue, product) });
  // Nothing to say while everything works. Paused and offline states are explained.
  $('#pr-ed-message').textContent = catalogue.cartEnabled ? '' : purchaseMessage(catalogue);
  updatePurchaseButtons(product);
}

function updatePurchaseButtons(product) {
  const enabled = Boolean(product?.available && catalogue.cartEnabled && !submitting);
  const paused = catalogue.status !== 'loading' && !catalogue.cartEnabled;
  $('#pr-ed-add').disabled = $('#pr-bar-add').disabled = !enabled;
  $('#pr-ed-add').hidden = paused;
  $('#pr-ed-now').hidden = catalogue.status !== 'loading' && !(catalogue.cartEnabled && catalogue.purchasingEnabled);
  $('#pr-ed-now').disabled = !(enabled && catalogue.purchasingEnabled);
  $('#pr-ed-add').textContent = $('#pr-bar-add').textContent =
    product && !product.available ? 'Sold out' : submitting ? 'Adding…' : 'Add to cart';
}

export function renderEditionShop(data) {
  catalogue = data;
  renderSelection();
}
