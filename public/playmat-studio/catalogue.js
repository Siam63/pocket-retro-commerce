import { layoutName } from './layouts.js?v=1';

// Edit prices here. Each currency has its own fixed price; nothing is converted live.
// null means the price is quoted by email. A design can override these with its own `pricing`.
export const pricing = {
  CAD: { regular: 50, stitched: 50, double: null },
  USD: { regular: 39, stitched: 39, double: null },
};

export const edges = {
  regular: 'Regular edge',
  stitched: 'Stitched edge',
  double: 'Double-stitched edge',
};

// Shown first in the tag filter when a published design uses them. Any other tags follow A to Z.
export const tagOrder = ['Yu-Gi-Oh!', 'Pokémon', 'One Piece', 'Other TCGs'];

// Each range includes min and stops just before max.
export const priceRanges = [
  { id: 'low', label: 'Under $40', min: 0, max: 40 },
  { id: 'mid', label: '$40 to $59', min: 40, max: 60 },
  { id: 'high', label: '$60 and up', min: 60, max: Infinity },
];

export const maxArtworkBytes = 15 * 1024 * 1024;

export const designs = [
  { id: 'sky-serpent', tags: ['Fantasy', 'Creatures'], name: 'Sky Serpent', line: 'A pixel dragon crossing a harvest moon.' },
  { id: 'kraken-bay', tags: ['Fantasy', 'Creatures'], name: 'Kraken Bay', line: 'The lighthouse did try to warn them.' },
  { id: 'rune-gate', tags: ['Fantasy', 'Magic'], name: 'Rune Gate', line: 'One traveller, one very suspicious doorway.' },
  { id: 'lantern-moth', tags: ['Fantasy', 'Creatures'], name: 'Lantern Moth', line: 'A giant moth that found the good lights.' },
  { id: 'koi-orbit', tags: ['Creatures', 'Space'], name: 'Koi Orbit', line: 'Two koi circling the moon in a pond of stars.' },
  { id: 'loon-lake', tags: ['Outdoors'], name: 'Loon Lake', line: 'Two loons, one very orange sunset.' },
  { id: 'star-shift', tags: ['Space'], name: 'Star Shift', line: 'Side-scrolling space combat, mid-dodge.' },
  { id: 'cartridge-wall', tags: ['Gaming'], name: 'Cartridge Wall', line: 'A shelf of games that never existed.' },
  { id: 'dungeon-run', tags: ['Fantasy'], name: 'Dungeon Run', line: 'Six rooms, three chests, too many slimes.' },
  { id: 'player-one', tags: ['Gaming'], name: 'Player One', line: 'A controller the size of your table.' },
];

export const designImage = (id, small) => `/playmat-studio/designs/${id}${small ? '-768' : ''}.webp`;

export const imageOf = (design, small) => design.image ? design.image + (small ? '&size=small' : '') : designImage(design.id, small);

// Combines the built-in designs with the ones managed in /admin-playmats.
export function mergeDesigns({ designs: published = [], hidden = [] }, base = designs) {
  const saved = new Map(published.map(d => [d.id, d]));
  const known = new Set(base.map(d => d.id));
  return [
    ...published.filter(d => !known.has(d.id)),
    ...base.filter(d => !hidden.includes(d.id)).map(d => ({ ...d, ...saved.get(d.id) })),
  ];
}

export function listTags(list) {
  const tags = new Map();
  for (const d of list) for (const tag of d.tags) if (!tags.has(tag.toLowerCase())) tags.set(tag.toLowerCase(), tag);
  const rank = tag => { const i = tagOrder.findIndex(t => t.toLowerCase() === tag.toLowerCase()); return i < 0 ? tagOrder.length : i; };
  return [...tags.values()].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

export const money = (amount, currency) => `$${Number.isInteger(amount) ? amount : amount.toFixed(2)} ${currency}`;
export function priceOf(edge, currency, design) {
  return design?.pricing?.[currency]?.[edge] ?? pricing[currency][edge];
}
export function priceText(edge, currency, quantity = 1, design) {
  const price = priceOf(edge, currency, design);
  return price === null ? 'Priced by email' : money(price * quantity, currency);
}

// Returns each design with the edge options that match every active filter.
export function filterDesigns({ type, price, tag }, currency, list = designs) {
  const range = priceRanges.find(r => r.id === price);
  return list.filter(d => !tag || d.tags.some(t => t.toLowerCase() === tag.toLowerCase())).map(design => ({
    design,
    options: Object.keys(edges).filter(edge => {
      if (type && edge !== type) return false;
      if (!range) return true;
      const value = priceOf(edge, currency, design);
      return value !== null && value >= range.min && value < range.max;
    }),
  })).filter(match => match.options.length);
}

export function requestMessage({ design, custom, item, upload, edge, zones, quantity, currency, country, postal, link, notes }) {
  return [
    `Design: ${custom ? 'Customer artwork' : design}`,
    `Edge: ${edges[edge]}`,
    `Card zones: ${layoutName(zones)}`,
    `Quantity: ${quantity}`,
    `Price shown: ${priceText(edge, currency, quantity, item)}${priceOf(edge, currency, item) === null ? '' : ` (${priceText(edge, currency, 1, item)} each)`}`,
    `Ship to: ${[country, postal].filter(Boolean).join(', ')}`,
    upload && 'Artwork file: PNG sent in a separate email',
    link && `Artwork link: ${link}`,
    notes && `\nNotes:\n${notes}`,
  ].filter(Boolean).join('\n');
}
