export const colours = {
  black: ['Vanta Black', '#29313e'],
  white: ['Frost White', '#f2f3f2'],
  purple: ['Amethyst Purple', '#9466bd'],
  blue: ['Sapphire Blue', '#327fcf'],
  green: ['Emerald Green', '#309269'],
  red: ['Volcanic Red', '#d84b57'],
  'lake-blue': ['Lake Blue', '#20bce3'],
  yellow: ['Sunburst Yellow', '#f2c438'],
  pink: ['Rose Pink', '#eb8fae'],
  orange: ['Solar Orange', '#ef8122'],
  'pure-white': ['Pure White', '#fff'],
  'transparent-red': ['Transparent Red', '#d94957'],
};

export const editions = {
  dual: {
    modelBadge: 'FLAGSHIP', subtitle: 'The premium Pocket Retro experience.',
    description: 'Our highest-tier R36S configuration pairs two RAM chips with ArkOS 2.0 and the widest selection of colours. In our own testing, gameplay felt smoother in some titles.',
    specs: { ram: 'Dual RAM (two chips)', chipset: 'RK3326', firmware: 'ArkOS 2.0', retro: 'Classic retro gaming', psp: 'Compatibility varies by title', customization: 'Advanced customization', audience: 'Dedicated retro gaming enthusiasts' },
    name: 'R36S Original', price: 7700, colours: Object.keys(colours),
    features: ['V30 motherboard', 'Two RAM chips', 'ArkOS 2.0'],
  },
};

export const editionHeadline = 'R36S Original';
export const originalSubtitle = 'Genuine Dual RAM Retro Gaming Handheld';

export function supportsConsoleColour(edition, colour) {
  return Object.hasOwn(editions, edition) && editions[edition].colours.includes(colour);
}

export function publicEdition(value) {
  return ['standard', 'lite', 'dual'].includes(value) ? 'dual' : value;
}

export function isRetiredLiteProduct(id) {
  return typeof id === 'string' && /-lite$/i.test(id);
}

export function legacyConsoleVariant(id) {
  if (typeof id !== 'string') return null;
  const match = /^(.*?)(?:-(lite|standard|dual))?$/.exec(id);
  if (!match) return null;
  const colour = match[1] === 'tblack' ? 'black' : match[1];
  return Object.hasOwn(colours, colour) ? { edition: match[2] || 'standard', colour } : null;
}

export const exteriorReferenceDisclaimer = 'Images show exterior colour references. Emulators included.';

const sharedConsoleImages = {
  black: 'r36s-transparent-black.png',
  white: 'r36s-solid-white.png',
  purple: 'r36s-transparent-purple.png',
};

const dualExteriorReferences = {
  red: 'r36s-reference-solid-red.webp',
  yellow: 'r36s-reference-yellow.webp',
  pink: 'r36s-reference-pink.webp',
  // Change this stem and both responsive filenames together when replacing the photo.
  'pure-white': 'r36s-reference-pure-white-v2.webp',
  'transparent-red': 'r36s-reference-transparent-red.webp',
};

const editionImages = {
  dual: {
    ...sharedConsoleImages,
    blue: 'r36s-transparent-blue.png',
    green: 'r36s-transparent-green.png',
    ...dualExteriorReferences,
    'lake-blue': 'r36s-lake-blue-64gb.png',
    orange: 'r36s-transparent-orange.webp',
  },
};

export function isConsolePhotoPending(edition, colour) {
  return Object.hasOwn(editions, edition) && editions[edition].colours.includes(colour) && !localConsoleImage(edition, colour);
}

const localImageNames = new Set(Object.values(editionImages).flatMap(Object.values));

// Editorial fallback for browsing before each accessory is mapped to Shopify.
export const accessories = {
  'silicone-case': ['Silicone Protective Case + Wrist Strap', 'Flexible black silicone shell for the R36S.', 'r36s-silicone-case.webp'],
  'screen-protectors-2': ['Screen Protectors ×2', 'Two replacement screen protectors for the R36S.', 'r36s-screen-protectors.webp'],
  'sd-card-reader': ['SD Card Reader', 'USB microSD card reader for compatible memory cards.', 'r36s-sd-card-reader.webp'],
  'tempered-glass-2pack': ['Tempered Glass Screen Protectors ×2', 'Two curved-edge tempered glass protectors for the R36S.', 'r36s-tempered-glass-2pack.webp'],
  'hard-shell-case-only': ['Hard Shell Carrying Case', 'Black zippered hard-shell carrying case for R36S handhelds.', 'r36s-hard-shell-case.webp'],
  'sd-tf-card-holder': ['SD/TF Card Holder + Ejector Tool', 'Compact black microSD and SD card holder with an ejector tool.', 'r36s-sd-tf-card-holder.webp'],
  bundle: ['Hard Shell Carrying Case + 2 Screen Protectors', 'Carrying case and two protectors for the R36S.', 'r36s-case-bundle.png'],
};

// Whole-dollar prices read better without the cents on buttons and headlines.
export const priceTag = cents => money(cents).replace(/(\.00)? CAD$/, '');
export const money = cents => cents == null ? '—' : '$' + (cents / 100).toFixed(2) + ' CAD';

export function imageURL(value) {
  if (typeof value !== 'string') return '';
  if (/^\/(?!\/)[\w./%-]+$/.test(value) && !value.includes('..')) return value;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && url.hostname === 'cdn.shopify.com' && !url.port && !url.username && !url.password)
      return url.href;
  } catch {}
  return '';
}

// Shopify can return the product's first image for a variant with no assigned photo.
// Require an exact colour label in the image metadata before displaying it.
export function prefersLocalConsoleImage(edition, colour) {
  // Pin supplied exterior references until Shopify variant photos are verified.
  return edition === 'dual' && Object.hasOwn(dualExteriorReferences, colour);
}

export function consoleImage(edition, colour, image) {
  const entry = colours[colour];
  if (!entry || !Object.hasOwn(editions, edition) || !editions[edition].colours.includes(colour) || isConsolePhotoPending(edition, colour)) return '';
  if (prefersLocalConsoleImage(edition, colour)) return localConsoleImage(edition, colour);
  const normalize = value => String(value || '').trim().toLowerCase();
  const labels = ['R36S Dual RAM Edition', editions.dual.name].map(name => normalize(name + ' - ' + entry[0]));
  const url = labels.includes(normalize(image?.altText)) ? imageURL(image?.url) : '';
  return url || localConsoleImage(edition, colour);
}

export function localConsoleImage(edition, colour) {
  const file = Object.hasOwn(editionImages, edition) && Object.hasOwn(editionImages[edition], colour)
    ? editionImages[edition][colour] : '';
  return file ? '/images/' + file : '';
}

export function isIllustrativeConsoleImage(edition, colour, url) {
  return Boolean(url && url === localConsoleImage(edition, colour) &&
    edition === 'dual' && (colour === 'orange' || Object.hasOwn(dualExteriorReferences, colour)));
}

export function localConsoleSources(url) {
  const name = url?.startsWith('/images/') ? url.slice('/images/'.length) : '';
  if (!localImageNames.has(name)) return '';
  const source = '/images/responsive/' + name.replace(/\.[^.]+$/, '');
  return source + '-480.webp 480w, ' + source + '-960.webp 960w';
}
