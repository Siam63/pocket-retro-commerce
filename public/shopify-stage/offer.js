// The code must exist in Shopify with the same percentage and end time.
// Shopify calculates the discount. This file only decides when to offer it.
export const offer = {
  code: 'NEWYEAR10',
  percent: 10,
  endsAt: Date.parse('2027-01-01T00:00:00-05:00'),
  endLabel: 'December 31 at 11:59 PM ET',
};

const key = 'pr-offer-newyear10';
let choice = null; // Used for this visit when browser storage is blocked.

export function offerActive(now = Date.now()) {
  return now < offer.endsAt;
}

export function offerChoice() {
  try { return localStorage.getItem(key) || choice; } catch { return choice; }
}

export function saveOfferChoice(value) {
  choice = value;
  try { localStorage.setItem(key, value); } catch {}
}

export function offerClaimed() {
  return offerActive() && offerChoice() === 'claimed';
}
