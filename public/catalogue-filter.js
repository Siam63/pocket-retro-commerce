import { colours, editions, isBestSeller, localConsoleImage, money, publicEdition } from './catalogue.js?v=two-editions-1';

const options = [
  ['standard', 'Standard'],
  ['dual', 'Dual RAM'],
  ['all', 'All Consoles'],
];
const price = cents => money(cents).replace(/\.00(?= CAD$)/, '');

export function consoleCatalogueCards(renderCard) {
  return Object.entries(editions).flatMap(([key, edition]) => {
    const heading = document.createElement('h4');
    heading.className = 'pr-catalogue-group';
    heading.textContent = edition.name;
    return [heading, ...edition.colours.map(colour => renderCard(key, colour))];
  });
}

export function consoleCatalogueCard(key, colour) {
  const edition = editions[key];
  const name = edition.name + ' · ' + colours[colour][0];
  const card = document.createElement('article');
  card.className = 'product pr-holiday-card';
  card.dataset.consoleColour = colour;
  card.dataset.consoleEdition = key;

  if (isBestSeller(key, colour)) {
    const badge = document.createElement('span');
    badge.className = 'pr-best-seller';
    badge.textContent = 'Best Seller';
    card.append(badge);
  }

  const link = document.createElement('a');
  link.className = 'pr-console-card-link';
  link.href = '/consoles?edition=' + key + '&colour=' + colour + '#pr-edition-shop';
  const image = document.createElement('img');
  image.src = localConsoleImage(key, colour);
  image.alt = '';
  image.loading = 'lazy';
  const title = document.createElement('h3');
  title.textContent = name;
  link.append(image, title);

  const rating = document.createElement('div');
  rating.className = 'pr-catalogue-rating';
  const { score, count, unit = 'ratings' } = edition.rating;
  rating.setAttribute('role', 'img');
  rating.setAttribute('aria-label', score + ' out of 5 stars based on ' + count + ' ' + unit);
  rating.innerHTML = '<span class="pr-catalogue-rating-stars" aria-hidden="true">★★★★★</span>';
  const currentScore = document.createElement('strong');
  currentScore.textContent = score;
  const reviewCount = document.createElement('span');
  reviewCount.textContent = '(' + count + ')';
  rating.append(currentScore, reviewCount);
  card.append(link, rating);
  return card;
}

const mount = document.getElementById('pr-catalogue-editions');
const grid = document.getElementById('products');
if (mount && grid) {
  const tabs = document.createElement('div');
  tabs.className = 'pr-catalogue-edition-tabs';
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', 'Filter consoles by edition');
  tabs.innerHTML = options.map(([key, name]) => {
    const edition = editions[key];
    const meta = edition ? price(edition.price) + ' | ' + edition.colours.length + ' colours' : 'All editions';
    return `<button type="button" data-catalogue-edition="${key}"><strong>${name}</strong><small>${meta}</small></button>`;
  }).join('');

  const results = document.createElement('h3');
  results.className = 'pr-catalogue-results';
  results.setAttribute('aria-live', 'polite');
  function select(key) {
    const edition = editions[key];
    grid.dataset.editionFilter = key;
    results.textContent = edition
      ? edition.name + ' · ' + edition.colours.length + ' supported colours'
      : 'All Consoles · ' + Object.values(editions).reduce((total, entry) => total + entry.colours.length, 0) + ' configurations';
    for (const button of tabs.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.catalogueEdition === key));
    }
  }
  tabs.addEventListener('click', event => {
    const button = event.target.closest('[data-catalogue-edition]');
    if (button) select(button.dataset.catalogueEdition);
  });
  const requested = publicEdition(new URLSearchParams(location.search).get('edition'));
  select(options.some(([key]) => key === requested) ? requested : 'dual');
  mount.append(tabs, results);
}
