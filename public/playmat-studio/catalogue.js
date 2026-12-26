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

export const themes = { fantasy: 'Fantasy', space: 'Space', outdoors: 'Outdoors', gaming: 'Gaming' };

// Each range includes min and stops just before max.
export const priceRanges = [
  { id: 'low', label: 'Under $40', min: 0, max: 40 },
  { id: 'mid', label: '$40 to $59', min: 40, max: 60 },
  { id: 'high', label: '$60 and up', min: 60, max: Infinity },
];

export const maxArtworkBytes = 15 * 1024 * 1024;

export const designs = [
  { id: 'sky-serpent', theme: 'fantasy', name: 'Sky Serpent', line: 'A pixel dragon crossing a harvest moon.' },
  { id: 'loon-lake', theme: 'outdoors', name: 'Loon Lake', line: 'Two loons, one very orange sunset.' },
  { id: 'star-shift', theme: 'space', name: 'Star Shift', line: 'Side-scrolling space combat, mid-dodge.' },
  { id: 'cartridge-wall', theme: 'gaming', name: 'Cartridge Wall', line: 'A shelf of games that never existed.' },
  { id: 'dungeon-run', theme: 'fantasy', name: 'Dungeon Run', line: 'Six rooms, three chests, too many slimes.' },
  { id: 'player-one', theme: 'gaming', name: 'Player One', line: 'A controller the size of your table.' },
];

export const designImage = (id, small) => `/playmat-studio/designs/${id}${small ? '-768' : ''}.webp`;

export const money = (amount, currency) => `$${Number.isInteger(amount) ? amount : amount.toFixed(2)} ${currency}`;
export function priceOf(edge, currency, design) {
  return design?.pricing?.[currency]?.[edge] ?? pricing[currency][edge];
}
export function priceText(edge, currency, quantity = 1, design) {
  const price = priceOf(edge, currency, design);
  return price === null ? 'Priced by email' : money(price * quantity, currency);
}

// Returns each design with the edge options that match every active filter.
export function filterDesigns({ type, price, theme }, currency, list = designs) {
  const range = priceRanges.find(r => r.id === price);
  return list.filter(d => !theme || d.theme === theme).map(design => ({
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
    `Card zones: ${zones ? 'Yes' : 'No'}`,
    `Quantity: ${quantity}`,
    `Price shown: ${priceText(edge, currency, quantity, item)}${priceOf(edge, currency, item) === null ? '' : ` (${priceText(edge, currency, 1, item)} each)`}`,
    `Ship to: ${[country, postal].filter(Boolean).join(', ')}`,
    upload && 'Artwork file: PNG sent in a separate email',
    link && `Artwork link: ${link}`,
    notes && `\nNotes:\n${notes}`,
  ].filter(Boolean).join('\n');
}
