// Edit prices and designs here. Prices are CAD numbers, for example 45.
// While a price is null the page says it is confirmed by email before payment.
export const pricing = { regular: null, stitched: null };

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

export function priceText(edge) {
  const price = pricing[edge];
  return typeof price === 'number' ? `$${price.toFixed(2)} CAD` : null;
}

export function requestMessage({ design, custom, edge, zones, quantity, postal, link, notes }) {
  return [
    `Design: ${custom ? 'Customer artwork' : design}`,
    `Edge: ${edges[edge]}`,
    `Card zones: ${zones ? 'Yes' : 'No'}`,
    `Quantity: ${quantity}`,
    `Postal code: ${postal}`,
    link && `Artwork link: ${link}`,
    notes && `\nNotes:\n${notes}`,
  ].filter(Boolean).join('\n');
}
