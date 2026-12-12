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

const core = ['black', 'white', 'purple'];
export const editions = {
  lite: {
    modelBadge: 'ESSENTIAL', subtitle: 'Simple. Affordable. Nostalgic.',
    description: 'Designed for casual gamers who want to jump straight into retro gaming. Our most affordable and straightforward handheld gaming experience.',
    specs: { ram: 'Single RAM (one chip)', chipset: 'Not specified', firmware: 'Preconfigured firmware', retro: 'Classic retro gaming', psp: 'Not supported', customization: 'Basic configuration', audience: 'Casual gamers and first-time handheld owners' },
    name: 'Lite Edition', position: 'Affordable', price: 5000, colours: core,
    rating: { score: '4.9', count: 83, unit: 'reviews' }, bestSeller: 'black',
    features: ['3.5-inch display', 'HDMI output', 'No PSP or N64 support'],
  },
  standard: {
    modelBadge: 'ENHANCED', subtitle: 'More power. More possibilities.',
    description: 'Powered by the RK3326 chipset and configured with ArkOS, the Standard Edition delivers a versatile retro gaming experience with expanded customization and support for compatible PSP titles.',
    specs: { ram: 'Single RAM (one chip)', chipset: 'RK3326', firmware: 'ArkOS (version varies by configuration)', retro: 'Classic retro gaming', psp: 'Compatible titles', customization: 'Expanded customization', audience: 'Gaming enthusiasts' },
    name: 'Standard Edition', position: 'Best Value', badge: 'Fan Favourite!', price: 5500, colours: core,
    rating: { score: '4.8', count: 47 }, bestSeller: 'purple',
    features: ['RK3326 chipset', 'ArkOS firmware', 'PSP emulation support'],
  },
  dual: {
    modelBadge: 'FLAGSHIP', subtitle: 'The ultimate Pocket Retro experience.',
    description: 'Our highest-tier R36S configuration pairs two RAM chips with ArkOS 2.0 and the widest selection of colours.',
    specs: { ram: 'Dual RAM (two chips)', chipset: 'Not specified', firmware: 'ArkOS 2.0', retro: 'Classic retro gaming', psp: 'Compatibility varies by title', customization: 'Advanced customization', audience: 'Dedicated retro gaming enthusiasts' },
    name: 'Dual RAM Edition', position: 'Baller Edition', price: 6500, colours: Object.keys(colours),
    rating: { score: '5.0', count: 104 }, bestSeller: 'blue',
    features: ['V30 motherboard', 'Two RAM chips', 'ArkOS 2.0'],
  },
};

export const editionHeadline = 'Three editions. Your favourite colour.';
export const editionSummary = 'Lite and Standard are distinct Single RAM editions offered in Black, White and Purple. The flagship Dual RAM Edition comes in all 12 colours.';

export function supportsConsoleColour(edition, colour) {
  return Object.hasOwn(editions, edition) && editions[edition].colours.includes(colour);
}

export function legacyConsoleVariant(id) {
  if (typeof id !== 'string') return null;
  const match = /^(.*?)(?:-(lite|standard|dual))?$/.exec(id);
  if (!match) return null;
  const colour = match[1] === 'tblack' ? 'black' : match[1];
  return Object.hasOwn(colours, colour) ? { edition: match[2] || 'standard', colour } : null;
}

export const exteriorReferenceDisclaimer = 'Images show exterior colour references. Internal RAM-chip configuration depends on the edition you select. Game libraries can vary by supplied card.';

export function isBestSeller(edition, colour) {
  return Boolean(colour && editions[edition]?.bestSeller === colour);
}

const liteAndStandardImages = {
  black: 'r36s-transparent-black.png',
  white: 'r36s-solid-white.png',
  purple: 'r36s-transparent-purple.png',
};

const dualExteriorReferences = {
  red: 'r36s-reference-solid-red.webp',
  yellow: 'r36s-reference-yellow.webp',
  pink: 'r36s-reference-pink.webp',
  'pure-white': 'r36s-reference-pure-white.webp',
  'transparent-red': 'r36s-reference-transparent-red.webp',
};

const editionImages = {
  lite: liteAndStandardImages,
  standard: liteAndStandardImages,
  dual: {
    ...liteAndStandardImages,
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
export function usesSharedConsoleImages(edition) {
  return edition === 'lite' || edition === 'standard';
}

export function prefersLocalConsoleImage(edition, colour) {
  // Pin supplied exterior references until Shopify variant photos are verified.
  return usesSharedConsoleImages(edition) ||
    (edition === 'dual' && Object.hasOwn(dualExteriorReferences, colour));
}

export function consoleImage(edition, colour, image) {
  const entry = colours[colour];
  if (!entry || !Object.hasOwn(editions, edition) || !editions[edition].colours.includes(colour) || isConsolePhotoPending(edition, colour)) return '';
  if (prefersLocalConsoleImage(edition, colour)) return localConsoleImage(edition, colour);
  const normalize = value => String(value || '').trim().toLowerCase();
  const expected = normalize('R36S ' + editions[edition].name + ' - ' + entry[0]);
  const url = normalize(image?.altText) === expected ? imageURL(image?.url) : '';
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
