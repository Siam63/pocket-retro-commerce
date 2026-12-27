import { offerActive } from './shopify-stage/offer.js?v=1';

// Published shipping thresholds. The 2-Player Bundle costs $140, so it must qualify. Shopify determines final rates for Shopify carts.
export const canadianFreeShippingCents = 14000;

// During the 10% offer the minimum drops too, so two consoles still ship free.
// Shopify's console rates must use the same minimum. See the revert note in README.md.
export function freeShippingCents(now = Date.now()) {
  return offerActive(now) ? 13500 : canadianFreeShippingCents;
}
const minimum = '$' + freeShippingCents() / 100 + ' CAD';

export const canadianStandardCents = 1200;
export const usStandardCents = 1500;

export const canadianShippingSummary = 'Canadian standard shipping is $12 CAD below ' + minimum + ' and free at ' + minimum + ' or more after discounts. Canadian express shipping is $20 CAD. Online orders ship within Canada only right now. Shopify confirms eligibility and final rates at checkout.';
