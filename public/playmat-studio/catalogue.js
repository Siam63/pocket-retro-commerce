// Edit prices here. Each currency has its own fixed price; nothing is converted live.
export const pricing = {
  CAD: { regular: 50, stitched: 50 },
  USD: { regular: 39, stitched: 39 },
};

export const edges = {
  regular: 'Regular edge',
  stitched: 'Stitched edge',
};

export const designs = [
  { id: 'sky-serpent', name: 'Sky Serpent', line: 'A pixel dragon crossing a harvest moon.' },
  { id: 'loon-lake', name: 'Loon Lake', line: 'Two loons, one very orange sunset.' },
  { id: 'star-shift', name: 'Star Shift', line: 'Side-scrolling space combat, mid-dodge.' },
  { id: 'cartridge-wall', name: 'Cartridge Wall', line: 'A shelf of games that never existed.' },
  { id: 'dungeon-run', name: 'Dungeon Run', line: 'Six rooms, three chests, too many slimes.' },
  { id: 'player-one', name: 'Player One', line: 'A controller the size of your table.' },
];

export const designImage = (id, small) => `/playmat-studio/designs/${id}${small ? '-768' : ''}.webp`;

export const money = (amount, currency) => `$${Number.isInteger(amount) ? amount : amount.toFixed(2)} ${currency}`;
export const priceText = (edge, currency, quantity = 1) => money(pricing[currency][edge] * quantity, currency);

export function requestMessage({ design, custom, edge, zones, quantity, currency, country, postal, link, notes }) {
  return [
    `Design: ${custom ? 'Customer artwork' : design}`,
    `Edge: ${edges[edge]}`,
    `Card zones: ${zones ? 'Yes' : 'No'}`,
    `Quantity: ${quantity}`,
    `Price shown: ${priceText(edge, currency, quantity)} (${priceText(edge, currency)} each)`,
    `Ship to: ${[country, postal].filter(Boolean).join(', ')}`,
    link && `Artwork link: ${link}`,
    notes && `\nNotes:\n${notes}`,
  ].filter(Boolean).join('\n');
}
