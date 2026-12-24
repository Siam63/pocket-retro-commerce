import { renderEditionRating } from './edition-rating.js?v=ratings-217';
import { accessoriesComingSoon, listSeparateAccessories, renderAccessoryCards } from './bundle-collection.js?v=complete-kit-1';
import { colours, editions, localConsoleImage } from './catalogue.js?v=ratings-217';

const options = [
  ['all', 'All'],
  ['consoles', 'Consoles'],
  ['accessories', 'Accessories'],
];

export function consoleCatalogueCards(renderCard) {
  return editions.dual.colours.map(colour => renderCard('dual', colour));
}

export function consoleCatalogueCard(key, colour) {
  const edition = editions[key];
  const name = edition.name + ' · ' + colours[colour][0];
  const card = document.createElement('article');
  card.className = 'product pr-holiday-card';
  card.dataset.consoleColour = colour;
  card.dataset.consoleEdition = key;

  const link = document.createElement('a');
  link.className = 'pr-console-card-link';
  link.href = '/consoles?colour=' + colour + '#pr-edition-shop';
  const image = document.createElement('img');
  image.src = localConsoleImage(key, colour);
  image.alt = '';
  image.loading = 'lazy';
  const title = document.createElement('h3');
  title.textContent = name;
  link.append(image, title);

  const rating = document.createElement('div');
  rating.className = 'pr-ed-rating pr-catalogue-rating';
  rating.setAttribute('role', 'img');
  rating.innerHTML = '<span class="pr-ed-rating-stars" aria-hidden="true">★★★★★</span><span class="pr-ed-rating-count"></span>';
  renderEditionRating(rating, edition.rating);
  card.append(link, rating);
  return card;
}

export function appendAccessoryCards(grid) {
  if (listSeparateAccessories) grid.insertAdjacentHTML('beforeend', renderAccessoryCards());
}

const mount = document.getElementById('pr-catalogue-editions');
const grid = document.getElementById('products');
if (mount && grid && !mount.querySelector('.pr-catalogue-edition-tabs')) {
  const tabs = document.createElement('div');
  tabs.className = 'pr-catalogue-edition-tabs';
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', 'Filter catalogue');
  tabs.innerHTML = options.map(([key, name]) => {
    const meta = key === 'accessories' ? 'Cases, protection &amp; essentials' : key === 'consoles' ? 'R36S Original' : 'Consoles &amp; accessories';
    return `<button type="button" data-catalogue-edition="${key}"><strong>${name}</strong><small>${meta}</small></button>`;
  }).join('');

  const results = document.createElement('h3');
  results.className = 'pr-catalogue-results';
  results.setAttribute('aria-live', 'polite');
  tabs.hidden = !listSeparateAccessories;
  function select(key) {
    if (!listSeparateAccessories) key = 'consoles';
    grid.dataset.editionFilter = key;
    const accessories = Object.keys(accessoriesComingSoon).length;
    const consoles = editions.dual.colours.length;
    results.textContent = key === 'accessories' ? 'Accessories · ' + accessories + ' products'
      : key === 'consoles' ? 'R36S Original · ' + consoles + ' supported colours'
      : 'Consoles & accessories · ' + (consoles + accessories) + ' products';
    for (const button of tabs.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.catalogueEdition === key));
    }
  }
  const valid = key => options.some(([option]) => option === key);
  const accessoryAnchors = ['#pr-accessory-collection', '#pr-accessory-collection-title', '#accessories'];
  function syncFromLocation() {
    const params = new URLSearchParams(location.search);
    const filter = params.get('filter');
    const route = location.pathname.replace(/\/$/, '');
    const oldAnchor = accessoryAnchors.includes(location.hash);
    select(valid(filter) ? filter : route === '/accessories' || oldAnchor ? 'accessories'
      : route === '/consoles' ? 'consoles' : 'all');
    if (oldAnchor || (route === '/accessories' && !location.hash)) {
      requestAnimationFrame(() => mount.scrollIntoView());
    }
  }
  tabs.addEventListener('click', event => {
    const key = event.target.closest('[data-catalogue-edition]')?.dataset.catalogueEdition;
    if (!valid(key) || key === grid.dataset.editionFilter) return;
    const url = new URL(location.href);
    url.searchParams.set('filter', key);
    if (accessoryAnchors.includes(url.hash)) url.hash = mount.id;
    history.pushState(null, '', url);
    select(key);
  });
  mount.replaceChildren(tabs, results);
  syncFromLocation();
  for (const event of ['pr:route', 'popstate', 'hashchange']) {
    window.addEventListener(event, syncFromLocation);
  }
}
