// Purchasing is only described as paused once Shopify has confirmed it.
export function purchaseMessage(catalogue) {
  if (catalogue.status === 'loading') return '';
  if (catalogue.status === 'offline') return 'We could not check live stock. Refresh the page or contact us to order.';
  return catalogue.cartEnabled
    ? 'Shipping, discounts and final totals are confirmed at checkout.'
    : 'Purchasing is paused while we prepare Shopify checkout.';
}

// A restock alert needs a confirmed answer, not a pending or failed stock check.
export function hidesRestockSignup(catalogue, product) {
  return ['loading', 'offline'].includes(catalogue.status) ||
    Boolean(product?.available && catalogue.cartEnabled && catalogue.purchasingEnabled);
}

// Keep the last confirmed catalogue when a background refresh fails.
// The cart API rechecks availability before anything can be purchased.
export function catalogueAfterFailure(previous) {
  return previous.products.length ? previous : { products: [], status: 'offline', cartEnabled: false };
}
