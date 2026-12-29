import { imageURL, money } from '../catalogue.js?v=c954f97288d3';
import { directAccessories, directDelivery } from '../direct-accessories.js?v=b08ed8373196';

const chosen = new Map();
let shown = '';
let linked = false;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function accessoryCard(key, variants, catalogue, addToCart) {
  const item = directAccessories[key];
  const card = element('article', 'pr-direct-card');
  card.id = 'accessory-' + key;
  const photo = element('img');
  photo.loading = 'lazy';
  photo.decoding = 'async';
  const price = element('strong', 'pr-direct-price');
  const stock = element('span', 'pr-direct-stock');
  const add = element('button', 'primary', 'Add to Cart');
  add.type = 'button';
  const buy = element('button', 'pr-direct-buy', 'Buy Now');
  buy.type = 'button';

  let selected = variants.find(variant => variant.id === chosen.get(key)) ||
    variants.find(variant => variant.available) || variants[0];
  function update() {
    const source = imageURL(selected.image);
    photo.hidden = !source;
    if (source) photo.src = source;
    photo.alt = item.name + (variants.length > 1 ? ', ' + selected.choice : '');
    price.textContent = money(selected.price_cents);
    stock.textContent = selected.available ? 'In stock' : 'Sold out';
    stock.classList.toggle('sold', !selected.available);
    add.disabled = !(selected.available && catalogue.cartEnabled);
    buy.hidden = add.disabled || !catalogue.purchasingEnabled;
  }
  add.addEventListener('click', () => addToCart(selected));
  buy.addEventListener('click', () => addToCart(selected, undefined, true));

  card.append(photo, element('h3', '', item.name), element('p', '', item.description));
  if (variants.length > 1) {
    const label = element('label', 'pr-direct-option', item.option);
    const select = element('select');
    select.setAttribute('aria-label', item.option + ' for ' + item.name);
    for (const variant of variants) {
      const option = element('option', '', variant.choice + (variant.available ? '' : ' (sold out)'));
      option.value = variant.id;
      select.append(option);
    }
    select.value = selected.id;
    select.addEventListener('change', () => {
      selected = variants.find(variant => variant.id === select.value);
      chosen.set(key, selected.id);
      update();
    });
    label.append(select);
    card.append(label);
  }
  const row = element('div', 'pr-direct-row');
  row.append(price, stock);
  const actions = element('div', 'pr-direct-actions');
  actions.append(add, buy);
  card.append(element('p', 'pr-direct-note', item.note), row,
    element('p', 'pr-direct-shipping', 'Free tracked shipping in Canada. ' + directDelivery), actions);
  update();
  return card;
}

export function renderDirectAccessories(catalogue, addToCart) {
  const grid = document.getElementById('pr-direct-grid');
  if (!grid) return;
  const products = catalogue.products.filter(product => product.direct);
  // The catalogue refreshes in the background. Leave the cards alone unless something changed.
  const state = JSON.stringify([catalogue.status, catalogue.cartEnabled, catalogue.purchasingEnabled, products]);
  if (state === shown) return;
  shown = state;
  const cards = Object.keys(directAccessories).flatMap(key => {
    const variants = products.filter(product => product.direct === key);
    return variants.length ? [accessoryCard(key, variants, catalogue, addToCart)] : [];
  });
  grid.replaceChildren(...(cards.length ? cards : [element('p', 'pr-direct-empty',
    catalogue.status === 'loading' ? 'Loading accessories…' : 'Accessories are unavailable right now. Please refresh the page.')]));
  if (cards.length && !linked) {
    linked = true;
    if (location.hash.startsWith('#accessory-')) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }
}
