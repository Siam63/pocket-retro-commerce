import { colours, localConsoleImage, localConsoleSources, money } from './catalogue.js?v=two-editions-1';

export const accessoriesComingSoon = {
  'silicone-case': {
    name: 'R36S Silicone Protective Case', priceCents: 1000,
    image: '/images/r36s-silicone-case.webp', shortName: 'Silicone protective case',
  },
  'hard-shell-case-only': {
    name: 'R36S Hard-Shell Carrying Case', priceCents: 1000,
    image: '/images/r36s-hard-shell-case.webp', shortName: 'Hard-shell carrying case',
  },
  'tempered-glass-3pack': {
    name: 'R36S Tempered Glass Screen Protectors (3-Pack)', priceCents: 799,
    image: '/images/r36s-tempered-glass-3pack.webp', shortName: 'Tempered glass screen protector 3-pack',
    photoNote: 'Console sold separately.',
  },
  'usb-dual-card-reader': {
    name: 'USB 2.0 Dual Card Reader', priceCents: 799, shortName: 'USB 2.0 dual card reader',
    image: '/images/usb-2-dual-card-reader.webp', photoNote: 'Memory cards sold separately.',
  },
};

// The old reader listing is held while the replacement product is sourced.
export function isComingSoonAccessory(key) {
  return key === 'sd-card-reader' || Object.hasOwn(accessoriesComingSoon, key);
}

const protection = ['silicone-case', 'tempered-glass-3pack'];
const ultimate = [...protection, 'hard-shell-case-only'];

export const gamingBundles = {
  protection: { name: 'Protection Bundle', priceCents: 8999, colour: 'blue', components: protection },
  ultimate: { name: 'Ultimate Bundle', priceCents: 9999, colour: 'green', components: ultimate, bestValue: true },
  enthusiast: {
    name: 'Enthusiast Bundle', priceCents: 10499, colour: 'purple',
    components: [...ultimate, 'usb-dual-card-reader'], shipping: 'Eligible for free Canadian standard shipping',
  },
};

const comingSoon = '<button class="pr-collection-action pr-collection-upcoming" type="button" disabled>Coming Soon</button>';

function price(cents) {
  return `<div class="pr-collection-price"><strong>${money(cents)}</strong><small>Proposed retail price</small></div>`;
}

export function renderGamingBundles() {
  return `
    <div class="pr-collection-heading">
      <span>THE COMPLETE RETRO EXPERIENCE</span>
      <h2 id="pr-bundle-collection-title">Gaming Bundles</h2>
      <p>Console, protection and essentials for taking retro gaming anywhere.</p>
    </div>
    <div class="pr-collection-grid pr-collection-bundles">
      ${Object.entries(gamingBundles).map(([id, bundle]) => {
        const image = localConsoleImage('dual', bundle.colour);
        return `<article class="pr-collection-card" data-bundle="${id}">
          <div class="pr-collection-badges"><span>Coming Soon</span>
            ${bundle.bestValue ? '<span class="pr-collection-badge">Best Value</span>' : ''}
          </div>
          <div class="pr-collection-photo"><img src="${image}" srcset="${localConsoleSources(image)}" sizes="166px"
            alt="${colours[bundle.colour][0]} R36S console" loading="lazy" decoding="async"></div>
          <h3>${bundle.name}</h3>
          ${price(bundle.priceCents)}
          <ul><li>Genuine R36S Dual RAM Edition</li>
            ${bundle.components.map(key => `<li>${accessoriesComingSoon[key].shortName}</li>`).join('')}
          </ul>
          ${bundle.shipping ? `<p class="pr-collection-offer">${bundle.shipping}</p>` : ''}
          ${comingSoon}
        </article>`;
      }).join('')}
    </div>`;
}

export function renderAccessoryCollection() {
  return `
    <div class="pr-collection-heading"><h2 id="pr-accessory-collection-title">Accessories</h2></div>
    <div class="pr-collection-grid">
      ${Object.values(accessoriesComingSoon).map(accessory => `
        <article class="pr-collection-card">
          <div class="pr-collection-photo">${accessory.image
            ? `<img src="${accessory.image}" alt="" loading="lazy" decoding="async">`
            : '<span class="pr-collection-placeholder">Photo coming soon</span>'}</div>
          <h3>${accessory.name}</h3>
          ${price(accessory.priceCents)}
          ${accessory.photoNote ? `<p>${accessory.photoNote}</p>` : ''}
          ${comingSoon}
        </article>`).join('')}
    </div>`;
}

export function scrollToGamingBundles() {
  if (location.hash === '#pr-bundle-collection') {
    requestAnimationFrame(() => {
      const section = document.getElementById('pr-bundle-collection');
      if (!section) return;
      const headerHeight = document.querySelector('body > header')?.getBoundingClientRect().height ?? 0;
      const pageOffset = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
      section.style.setProperty('--pr-bundle-scroll-offset', Math.max(0, headerHeight + 12 - pageOffset) + 'px');
      section.scrollIntoView({ behavior: 'instant' });
    });
  }
}

if (typeof document !== 'undefined') {
  const accessories = document.getElementById('pr-accessory-collection');
  if (accessories) accessories.innerHTML = renderAccessoryCollection();
}
