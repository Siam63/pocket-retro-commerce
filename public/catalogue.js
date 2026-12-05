export const colours = {
  black: ['Vanta Black', '#29313e', 'r36s-transparent-black.png'],
  white: ['Frost White', '#f2f3f2', 'r36s-solid-white.png'],
  purple: ['Amethyst Purple', '#9466bd', 'r36s-transparent-purple.png'],
  blue: ['Sapphire Blue', '#327fcf', 'r36s-transparent-blue.png'],
  green: ['Emerald Green', '#309269', 'r36s-transparent-green.png'],
  red: ['Volcanic Red', '#d84b57', 'r36s-transparent-red.png'],
  'lake-blue': ['Lake Blue', '#20bce3', 'r36s-lake-blue-64gb.png'],
  yellow: ['Sunburst Yellow', '#f2c438'],
  pink: ['Rose Pink', '#eb8fae'],
  orange: ['Solar Orange', '#ef8122', 'r36s-transparent-orange.webp'],
  'pure-white': ['Pure White', '#fff'],
  'transparent-red': ['Transparent Red', '#d94957'],
};

const core = ['black', 'white', 'purple'];
export const editions = {
  lite: {
    name: 'Lite Edition', position: 'Affordable', price: 4499, colours: core,
    features: ['3.5-inch display', 'HDMI output (supplier-advertised)', 'No PSP or N64 support'],
  },
  standard: {
    name: 'Standard Edition', position: 'Best Value', price: 5499, colours: core,
    features: ['RK3326 chipset', 'ArkOS firmware (supplier-advertised)', 'PSP emulation support'],
  },
  dual: {
    name: 'Dual RAM Edition', position: 'Fan Favourite', price: 6499, colours: Object.keys(colours),
    features: ['V30 motherboard (supplier-advertised)', 'Two RAM chips', 'ArkOS 2.0'],
  },
};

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
export function consoleImage(edition, colour, image) {
  const entry = colours[colour];
  if (!entry || !Object.hasOwn(editions, edition)) return '';
  const normalize = value => String(value || '').trim().toLowerCase();
  const expected = normalize('R36S ' + editions[edition].name + ' - ' + entry[0]);
  const actual = normalize(image?.altText);
  const trusted = actual === expected || (edition === 'dual' && colour === 'orange' && actual === 'r36s standard edition - solar orange');
  const url = trusted ? imageURL(image?.url) : '';
  return url || (edition !== 'lite' && entry[2] ? '/images/' + entry[2] : '');
}

export function localConsoleSources(url) {
  const name = url?.startsWith('/images/') ? url.slice('/images/'.length) : '';
  if (!Object.values(colours).some(entry => entry[2] === name)) return '';
  const source = '/images/responsive/' + name.replace(/\.[^.]+$/, '');
  return source + '-480.webp 480w, ' + source + '-960.webp 960w';
}
