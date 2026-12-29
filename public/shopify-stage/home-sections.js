import { imageURL, priceTag } from '../catalogue.js?v=c954f97288d3';
import { directAccessories } from '../direct-accessories.js?v=b08ed8373196';
import { performance, specGroups, specs } from '../device-specs-data.js?v=d6cb35f36c33';
import { scrollToGamingBundles } from '../bundle-collection.js?v=21f270f10fb5';
import { protectedBundleCard } from './protected-bundle.js?v=d44456c413d0';
import { twoPlayerCard } from './two-player-bundle.js?v=a6ea5e30f41f';

const $ = selector => document.querySelector(selector);
let shown = '';

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function installSections() {
  $('#pr-bundle-cards').innerHTML = twoPlayerCard() + protectedBundleCard();
  $('#pr-spec-tables').innerHTML = specGroups.map(([title, keys]) => `<div><h3>${title}</h3><dl>${keys.map(key =>
    `<div><dt>${specs[key][0]}</dt><dd>${specs[key][1]}</dd></div>`).join('')}</dl></div>`).join('');
  $('#pr-spec-games').innerHTML = performance.map(([, title, items]) =>
    `<div><dt>${title}</dt><dd>${items.map((item, i) => i && /^(Classic|Retro|Compatible)/.test(item) ? item[0].toLowerCase() + item.slice(1) : item).join(', ')}</dd></div>`).join('');
  // The Consoles page is where people come for detail, so show every spec there.
  const openSpecs = () => { if (location.pathname.startsWith('/consoles')) $('#pr-all-specs').open = true; };
  openSpecs();
  window.addEventListener('pr:route', openSpecs);
  scrollToGamingBundles();
}

// A short shelf for the homepage. Options and details live on the Accessories page.
export function renderHomeAccessories(catalogue, addToCart) {
  const products = catalogue.products.filter(product => product.direct);
  const state = JSON.stringify([catalogue.status, catalogue.cartEnabled, products]);
  if (state === shown) return;
  shown = state;
  const cards = Object.entries(directAccessories).flatMap(([key, item]) => {
    const variants = products.filter(product => product.direct === key);
    if (!variants.length) return [];
    const variant = variants.find(option => option.available) || variants[0];
    const card = element('article', 'nx-item');
    const photo = element('img');
    Object.assign(photo, { loading: 'lazy', decoding: 'async', alt: '', width: 400, height: 400 });
    const source = imageURL(variant.image);
    if (source) photo.src = source.startsWith('https://cdn.shopify.com/') ? sized(source) : source;
    const link = element('a', '', item.name);
    link.href = '/accessories#accessory-' + key;
    const name = element('h3');
    name.append(link);
    const row = element('div', 'nx-item-row');
    row.append(element('strong', '', priceTag(variant.price_cents)));
    if (!variant.available) row.append(element('span', '', 'Sold out'));
    else if (variants.length > 1) {
      const choose = element('a', 'nx-button', 'Choose');
      choose.href = link.href;
      choose.setAttribute('aria-label', 'Choose a ' + item.option.toLowerCase() + ' for ' + item.name);
      row.append(choose);
    } else {
      const add = element('button', 'nx-button', 'Add');
      add.type = 'button';
      add.disabled = !catalogue.cartEnabled;
      add.setAttribute('aria-label', 'Add ' + item.name + ' to cart');
      add.addEventListener('click', () => addToCart(variant));
      row.append(add);
    }
    card.append(photo, name, row);
    return [card];
  });
  $('#pr-home-shelf').replaceChildren(...cards);
  $('#home-accessories').hidden = catalogue.status !== 'loading' && !cards.length;
}

function sized(source) {
  const url = new URL(source);
  url.searchParams.set('width', 480);
  return url.href;
}
