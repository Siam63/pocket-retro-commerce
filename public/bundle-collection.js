import { colours, editions, localConsoleImage, localConsoleSources, money } from './catalogue.js?v=two-editions-1';

// Console component keys are edition-level SKU families. Resolve each slot's
// actual SKU from its chosen colour before introducing a fulfillment integration.
const consoleComponent = { sku: 'PR-R36S-DUAL', name: 'Genuine R36S Dual RAM Edition', quantity: 1 };
const protection = [
  { sku: 'silicone-case', name: 'Silicone protective case', quantity: 1 },
  { sku: 'wrist-strap', name: 'Wrist strap', quantity: 1 },
];
const canadianShipping = 'Free eligible Canadian shipping';
const dualSelection = '/consoles?edition=dual#pr-edition-shop';
const holidayOfferDisplayEnd = Date.parse('2026-12-26T00:00:00-05:00');

export const bundles = {
  essential: {
    name: 'Essential Bundle',
    description: 'Start with our flagship handheld.',
    priceCents: 7500,
    availability: 'console-only',
    components: [consoleComponent],
    details: ['Genuine V30 motherboard', 'ArkOS firmware', 'Choose from available colours'],
    photoColours: ['blue'],
    consoleSlots: ['console'],
    shopify: null,
  },
  protected: {
    name: 'Protected Bundle',
    description: 'Everyday protection for your handheld.',
    priceCents: 8500,
    availability: 'coming-soon',
    components: [consoleComponent, ...protection,
      { sku: 'tempered-glass', name: 'Tempered glass screen protector', quantity: 1 }],
    photoColours: ['purple'],
    consoleSlots: ['console'],
    shopify: null,
  },
  ultimate: {
    name: 'Ultimate Bundle',
    description: 'Protection at home and on the go.',
    priceCents: 10000,
    availability: 'coming-soon',
    components: [consoleComponent, ...protection,
      { sku: 'hard-shell-case-only', name: 'Hard-shell carrying case', quantity: 1 },
      { sku: 'tempered-glass-2pack', name: 'Tempered glass screen protectors', quantity: 1 }],
    shippingMessage: canadianShipping,
    badge: 'Best Value',
    photoColours: ['green'],
    consoleSlots: ['console'],
    shopify: null,
  },
  'player-two': {
    name: 'Player Two Bundle',
    description: 'Share the nostalgia with a second handheld.',
    priceCents: 14500,
    availability: 'coming-soon',
    components: [{ ...consoleComponent, name: 'Genuine R36S Dual RAM consoles', quantity: 2 }],
    details: ['Choose each console colour independently at launch'],
    shippingMessage: canadianShipping,
    photoColours: ['blue', 'purple'],
    consoleSlots: ['player-one', 'player-two'],
    shopify: null,
  },
};

function cardPhoto(colour) {
  const source = localConsoleImage('dual', colour);
  return `<img src="${source}" srcset="${localConsoleSources(source)}" sizes="180px"
    alt="${colours[colour][0]} R36S console" loading="lazy" decoding="async">`;
}

export function renderBundleCollection(now = Date.now()) {
  return `
    <div class="pr-collection-heading">
      <span>THE COMPLETE RETRO EXPERIENCE</span>
      <h2 id="pr-bundle-collection-title">More than just a console.</h2>
      <p>Everything you need to play, protect and take your childhood favourites anywhere.</p>
    </div>
    <div class="pr-collection-grid">
      ${Object.entries(bundles).map(([id, bundle]) => `
        <article class="pr-collection-card" data-bundle="${id}" aria-labelledby="pr-bundle-title-${id}">
          <div class="pr-collection-photo">${bundle.photoColours.map(cardPhoto).join('')}</div>
          ${bundle.badge ? `<span class="pr-collection-badge">${bundle.badge}</span>` : ''}
          <h3 id="pr-bundle-title-${id}">${bundle.name}</h3>
          <p>${bundle.description}</p>
          <div class="pr-collection-price"><strong>${money(bundle.priceCents)}</strong><small>Planned regular price</small></div>
          ${bundle.availability === 'console-only' && now < holidayOfferDisplayEnd
            ? `<p class="pr-collection-offer">Current Dual RAM holiday offer · ${money(editions.dual.price)}</p>` : ''}
          <ul>${bundle.components.map(component => `<li>${component.quantity > 1 ? component.quantity + ' × ' : ''}${component.name}</li>`).join('')}
            ${(bundle.details ?? []).map(detail => `<li>${detail}</li>`).join('')}
            ${bundle.shippingMessage ? `<li>${bundle.shippingMessage}</li>` : ''}
          </ul>
          ${bundle.availability === 'console-only'
            ? `<a class="primary pr-collection-action" href="${dualSelection}">Shop Dual RAM</a>`
            : '<span class="pr-collection-action pr-collection-upcoming">Coming Soon</span>'}
        </article>`).join('')}
    </div>
    <a class="pr-collection-compare" href="/compare-editions">Compare Editions →</a>`;
}

if (typeof document !== 'undefined') {
  const collection = document.getElementById('pr-bundle-collection');
  if (collection) collection.innerHTML = renderBundleCollection();
}
