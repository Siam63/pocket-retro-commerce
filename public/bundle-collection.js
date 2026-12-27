import { canadianFreeShippingCents } from './shipping-policy.js?v=two-player-1';
import { colours, money } from './catalogue.js?v=hardware-first-1';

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
    name: 'R36S 3.5″ Tempered Glass Screen Protectors (3-Pack)', priceCents: 799,
    image: '/images/r36s-tempered-glass-3pack.webp', shortName: '3.5-inch tempered glass screen protector 3-pack',
    photoNote: 'Fits 3.5″ screens. Console sold separately.',
  },
  'usb-dual-card-reader': {
    name: 'USB 2.0 Dual Card Reader', priceCents: 799, shortName: 'USB 2.0 dual card reader',
    image: '/images/usb-2-dual-card-reader.webp', photoNote: 'Memory cards sold separately.',
  },
};

// The supplier does not dropship separate accessories. Set to true once they are held in stock,
// then restore the Accessories navigation link, route and sitemap entry.
export const listSeparateAccessories = false;

// The old reader listing is held while the replacement product is sourced.
export function isComingSoonAccessory(key) {
  return key === 'sd-card-reader' || Object.hasOwn(accessoriesComingSoon, key);
}

// The supplier dropships accessories only as this complete set, with a black cover.
export const gamingBundles = {
  kit: {
    // The live store sells this product, with one variant per console colour.
    productId: 'gid://shopify/Product/16116396425461',
    name: 'Protected Bundle', priceCents: 9999, blurb: 'Essential protection bundle for your R36S device.',
    colour: 'blue',
    components: ['Hard-shell carrying case', 'Black silicone protective cover', '3.5-inch tempered glass screen protector (1 piece)'],
    photos: [accessoriesComingSoon['hard-shell-case-only'], accessoriesComingSoon['silicone-case']],
  },
};

// Each console colour with the included glass protector going onto its screen.
export function protectedConsolePhoto(colour) {
  const image = '/images/responsive/r36s-glass-' + colour;
  return {
    src: image + '-720.webp',
    srcset: `${image}-480.webp 480w, ${image}-720.webp 720w`,
    alt: colours[colour][0] + ' R36S console with a clear tempered glass screen protector',
  };
}

const comingSoon = '<button class="pr-collection-action pr-collection-upcoming" type="button" disabled>Coming Soon</button>';

function price(cents) {
  return `<div class="pr-collection-price"><strong>${money(cents)}</strong></div>`;
}

// The live storefront passes in cards that customers can buy.
export function renderGamingBundles(cards = '', actions = '') {
  return `
    <div class="pr-collection-heading">
      <span>THE COMPLETE RETRO EXPERIENCE</span>
      <h2 id="pr-bundle-collection-title">Gaming Bundles</h2>
      <p>${cards ? 'Save when you buy together.' : 'Your console and everything to protect it, in one box.'}</p>
    </div>
    <div class="pr-collection-grid pr-collection-bundles">
      ${cards}${Object.entries(gamingBundles).map(([id, bundle]) => {
        const photo = protectedConsolePhoto(bundle.colour);
        return `<article class="pr-collection-card" data-bundle="${id}">
          <div class="pr-collection-badges"><span>${actions ? 'Case, cover and glass included' : 'Coming Soon'}</span>
          </div>
          <div class="pr-collection-photo"><img data-kit-photo src="${photo.src}" srcset="${photo.srcset}" sizes="169px"
            alt="${photo.alt}" loading="lazy" decoding="async">
            ${bundle.photos.map(photo => `<img src="${photo.image}" alt="${photo.shortName}" loading="lazy" decoding="async">`).join('')}</div>
          <h3>${bundle.name}</h3>
          ${price(bundle.priceCents)}
          <p class="pr-collection-blurb">${bundle.blurb}</p>
          <ul><li>Genuine R36S Original with Dual RAM, in your choice of colour</li>
            ${bundle.components.map(component => `<li>${component}</li>`).join('')}
          </ul>
          ${bundle.priceCents >= canadianFreeShippingCents ? '<p class="pr-collection-offer">Eligible for free Canadian standard shipping</p>' : ''}
          ${actions || comingSoon}
        </article>`;
      }).join('')}
    </div>`;
}

export function renderAccessoryCards() {
  return Object.values(accessoriesComingSoon).map(accessory => `
    <article class="product pr-holiday-card pr-catalogue-accessory" data-catalogue-accessory>
      <img src="${accessory.image}" alt="" loading="lazy" decoding="async">
      <h3>${accessory.name}</h3>
      ${accessory.photoNote ? `<p>${accessory.photoNote}</p>` : ''}
      <div class="price">${money(accessory.priceCents)}</div>
      ${comingSoon}
    </article>`).join('');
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
