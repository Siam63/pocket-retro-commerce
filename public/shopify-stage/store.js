import { trackMeta } from "../meta-tracking.js?v=bundles-1";
import { shopifyImageSources, showProductPhoto } from '../product-photo.js?v=free-shipping-1';
import { editions, imageURL, money } from '../catalogue.js?v=free-shipping-1';
import { appendAccessoryCards, consoleCatalogueCard, consoleCatalogueCards } from '../catalogue-filter.js?v=free-shipping-1';
import { renderDirectAccessories } from './direct-accessories.js?v=free-shipping-1';
import { installEditionShop, renderEditionShop } from './edition-shop.js?v=free-shipping-1';
import { installProtectedBundle, renderProtectedBundle } from './protected-bundle.js?v=free-shipping-1';
import { installTwoPlayerBundle, renderTwoPlayerBundle } from './two-player-bundle.js?v=free-shipping-1';
import { createCartRefresh } from './cart-refresh.js?v=1';
import { catalogueAfterFailure } from './purchase-state.js?v=1';
import { installGallery, renderGallery } from './showcase-gallery.js?v=free-shipping-1';
import { installPages } from './pages.js?v=free-shipping-1';
import { offer, offerClaimed, saveOfferChoice } from './offer.js?v=1';
import { installOffer, installSnow } from './seasonal.js?v=free-shipping-1';

const $ = (selector, root = document) => root.querySelector(selector);
function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

let catalogue = { products: [], status: 'loading', cartEnabled: false };
let cart = null;
let cartEnabled = false;
let purchasingEnabled = false;
let busy = false;
let currentRequest = Promise.resolve();
let lineQueue = Promise.resolve();
const pendingLines = new Set();
const linePhotos = new WeakMap();
let cartError = '';
let needsRefresh = false;
let loadingCatalogue = false;
let drawer;
let toast;
let toastTimer;
const pauseMessage = 'Checkout is paused while we prepare fulfillment and shipping.';

function button(text, action) {
  const node = element('button', '', text);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

function productActions(product) {
  const add = button('Add to Cart', () => addToCart(product));
  add.className = 'primary';
  add.disabled = !(product?.available && catalogue.cartEnabled);
  if (!catalogue.purchasingEnabled || add.disabled) return [add];
  const buy = button('Buy Now', () => addToCart(product, undefined, true));
  buy.className = 'primary';
  return [add, buy];
}

function renderProducts() {
  const grid = $('#products');
  grid.replaceChildren();
  const variants = new Map(catalogue.products.filter(product => product.edition)
    .map(product => [product.edition + ':' + product.colour, product]));
  grid.append(...consoleCatalogueCards((key, colour) => {
    const product = variants.get(key + ':' + colour);
    const card = consoleCatalogueCard(key, colour);
    const photo = imageURL(product?.image);
    const sources = shopifyImageSources(photo);
    if (sources) {
      const image = card.querySelector('img');
      const local = { srcset: image.srcset, src: image.src };
      image.onerror = () => {
        image.onerror = null;
        Object.assign(image, local);
      };
      image.srcset = sources;
      image.src = photo;
    }
    const price = element('div', 'price', money(product?.price_cents ?? editions[key].price));
    const stock = element('span', product?.available ? 'stock' : 'stock sold',
      product?.available ? 'Available' : product ? 'Sold out' :
        catalogue.status === 'loading' ? 'Checking availability…' : 'Currently unavailable');
    card.append(price, stock);
    if (product?.available && catalogue.cartEnabled) card.append(...productActions(product));
    return card;
  }));
  appendAccessoryCards(grid);
}

// Search listings show these beside the price. Keep them in step with the shipping and return policies.
const freeCanadianShipping = {
  "@type": "OfferShippingDetails",
  shippingRate: { "@type": "MonetaryAmount", value: "0.00", currency: "CAD" },
  shippingDestination: { "@type": "DefinedRegion", addressCountry: "CA" },
};
const consoleReturns = {
  "@type": "MerchantReturnPolicy", applicableCountry: "CA",
  returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow", merchantReturnDays: 14,
  returnMethod: "https://schema.org/ReturnByMail", returnFees: "https://schema.org/ReturnFeesCustomerResponsibility",
};

function renderProductMetadata() {
  $('#pr-original-schema')?.remove();
  if (!['/', '/consoles'].includes(location.pathname.replace(/\/$/, '') || '/')) return;
  const variants = catalogue.products.filter(product => product.edition === 'dual');
  if (!variants.length) return;
  const schema = Object.assign(document.createElement('script'), {
    id: 'pr-original-schema',
    type: 'application/ld+json',
    textContent: JSON.stringify({
      "@context": "https://schema.org",
      "@type": "Product",
      name: editions.dual.name,
      description: "Genuine Dual RAM Retro Gaming Handheld with a 3.5-inch display.",
      url: location.origin + "/consoles",
      image: [...new Set(variants.map(item => item.image && new URL(item.image, location.origin).href).filter(Boolean))],
      offers: variants.map(item => ({
        "@type": "Offer",
        url: location.origin + "/consoles?colour=" + item.colour + "#pr-edition-shop",
        price: (item.price_cents / 100).toFixed(2),
        priceCurrency: "CAD",
        availability: "https://schema.org/" + (item.available ? "InStock" : "OutOfStock"),
        shippingDetails: freeCanadianShipping,
        hasMerchantReturnPolicy: consoleReturns,
      })),
    }),
  });
  document.head.append(schema);
}

async function refreshCatalogue() {
  if (loadingCatalogue) return;
  loadingCatalogue = true;
  try {
    const response = await fetch('/api/products', { cache: 'no-store', signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw Error();
    const data = await response.json();
    if (!Array.isArray(data.products)) throw Error();
    catalogue = data;
  } catch {
    catalogue = catalogueAfterFailure(catalogue);
  } finally {
    loadingCatalogue = false;
    renderEditionShop(catalogue);
    renderTwoPlayerBundle(catalogue);
    renderProtectedBundle(catalogue);
    renderProducts();
    renderDirectAccessories(catalogue, addToCart);
    renderGallery(catalogue.products);
    renderProductMetadata();
  }
}

function statusMessage() {
  if (cartError) return cartError;
  if (busy) return 'Updating your cart…';
  if (!cart?.lines.length) return purchasingEnabled ? '' : pauseMessage;
  if (cart.lines.some(line => !line.available)) return 'Remove unavailable items before continuing.';
  const discount = cart.codes[0];
  if (discount) return discount.applicable ? (discount.code.toUpperCase() === offer.code ? offer.percent + '% off applied.' : 'Voucher applied.') : 'This voucher does not apply to your cart.';
  return purchasingEnabled ? '' : pauseMessage;
}

function installSummary(container, suffix) {
  container.innerHTML = `
    <div class="pr-drawer-voucher">
      <form class="pr-cart-discount"><label for="pr-voucher-${suffix}">Discount code</label>
        <div class="pr-drawer-code-row">
          <input id="pr-voucher-${suffix}" type="text" maxlength="64" autocomplete="off">
          <button type="submit">Apply</button>
          <button class="pr-clear-code" type="button">Clear</button>
        </div>
      </form>
    </div>
    <div class="pr-cart-totals"></div>
    <button type="button" class="pr-drawer-checkout" disabled>Continue to Shopify checkout</button>
    <p class="pr-shopify-message" role="status"></p>
    <button type="button" class="pr-retry-cart" hidden>Refresh cart</button>
    <p class="muted">Shopify confirms shipping, taxes and the final total at checkout.</p>`;
  const form = $('.pr-cart-discount', container);
  const input = $('input', form);
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (input.value.trim()) requestCart({ action: 'discount', code: input.value });
  });
  $('.pr-clear-code', form).addEventListener('click', () => {
    input.value = '';
    if (offerClaimed()) saveOfferChoice('dismissed');
    requestCart({ action: 'discount', code: '' });
  });
  $('.pr-retry-cart', container).addEventListener('click', refreshCart);
  $('.pr-drawer-checkout', container).addEventListener('click', () => requestCart({ action: 'checkout' }));
}

function openCart() {
  if (!drawer.open) drawer.showModal();
  refreshCart();
}

function showCartToast(title, detail, success = false) {
  const message = toast.querySelector('[role="status"]');
  toast.hidden = false;
  toast.classList.toggle('pr-cart-toast-success', success);
  message.replaceChildren(element('strong', '', title), element('span', '', detail));
  toast.querySelector('button').hidden = !success;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 3000);
}

function installDrawer() {
  const trigger = button('', openCart);
  trigger.id = 'pr-cart-open';
  trigger.className = 'pr-cart-open';
  trigger.setAttribute('aria-label', 'Open shopping cart');
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor"
    stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l4 15h11l3-10H6"/></svg>
    <span id="pr-cart-count" aria-hidden="true" hidden></span>`;
  $('body > header').append(trigger);
  drawer = element('dialog', 'pr-cart-drawer');
  drawer.id = 'pr-cart-drawer';
  drawer.setAttribute('aria-labelledby', 'pr-drawer-heading');
  drawer.innerHTML = `
    <div class="pr-drawer-header"><div><span>POCKET RETRO</span><h2 id="pr-drawer-heading">Your cart</h2></div>
      <button class="pr-drawer-close" type="button" aria-label="Close shopping cart">×</button></div>
    <div class="pr-drawer-content"><div id="pr-drawer-items" class="pr-drawer-items"></div></div>
    <div class="pr-drawer-bottom"></div>`;
  document.body.append(drawer);
  toast = element('aside', 'pr-shopify-cart-toast');
  toast.hidden = true;
  toast.innerHTML = '<span class="pr-shopify-cart-toast-icon" aria-hidden="true">✓</span><div role="status"></div>';
  toast.append(button('View Cart', () => {
    toast.hidden = true;
    openCart();
  }));
  document.body.append(toast);
  $('.pr-drawer-close', drawer).addEventListener('click', () => drawer.close());
  drawer.addEventListener('click', event => {
    if (event.target !== drawer) return;
    const box = drawer.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom)
      drawer.close();
  });
  installSummary($('.pr-drawer-bottom', drawer), 'drawer');
  installSummary($('#pr-checkout-summary'), 'page');
}

// Taps on other items wait their turn instead of being ignored.
function changeLine(line, quantity) {
  if (pendingLines.has(line.id)) return;
  pendingLines.add(line.id);
  renderCart();
  lineQueue = lineQueue.then(async () => {
    while (busy) {
      const running = currentRequest;
      await running;
      if (running === currentRequest) break;
    }
    const latest = cart?.lines.find(item => item.id === line.id);
    if (busy || needsRefresh || !latest) return;
    await requestCart({ action: quantity ? 'update' : 'remove', lineId: latest.id, expectedQuantity: latest.quantity, quantity });
  }).catch(() => {}).finally(() => {
    pendingLines.delete(line.id);
    renderCart();
  });
}

function lineControls(line) {
  const group = element('div', 'pr-drawer-quantity');
  const pending = pendingLines.has(line.id);
  const locked = pending || needsRefresh || !cartEnabled;
  const update = quantity => changeLine(line, quantity);
  const minus = button('−', () => update(line.quantity - 1));
  const plus = button('+', () => update(line.quantity + 1));
  minus.setAttribute('aria-label', 'Remove one ' + line.name);
  plus.setAttribute('aria-label', 'Add one ' + line.name);
  minus.disabled = locked;
  plus.disabled = locked || !line.available || line.quantity >= 99;
  group.append(minus, element('span', '', String(line.quantity)), plus);
  const remove = button(pending ? 'Updating…' : 'Remove', () => update(0));
  remove.className = 'pr-remove-line';
  remove.setAttribute('aria-label', 'Remove ' + line.name);
  remove.disabled = locked;
  const controls = element('div', 'pr-cart-line-controls');
  controls.append(group, remove);
  return controls;
}

function renderLines(container) {
  // Reuse loaded photos so they do not flash each time the cart changes.
  const photos = linePhotos.get(container) || new Map();
  linePhotos.set(container, photos);
  container.replaceChildren();
  if (!cart?.lines.length) {
    container.append(element('p', 'pr-drawer-empty', 'Your cart is empty.'));
    return;
  }
  // Shopify can split a discounted pair into two rows, so an ID alone may not be unique.
  for (const [index, line] of cart.lines.entries()) {
    const photoKey = line.id + ':' + cart.lines.slice(0, index).filter(item => item.id === line.id).length;
    const row = element('article', 'pr-drawer-item' + (pendingLines.has(line.id) ? ' pr-line-updating' : ''));
    const body = element('div', 'pr-drawer-item-body');
    body.append(element('strong', 'pr-drawer-item-name', line.name),
      element('span', 'pr-drawer-item-price', money(line.total)));
    if (line.image || line.edition) {
      let photo = photos.get(photoKey);
      if (!photo) {
        photo = element('img');
        photo.decoding = 'async';
        photos.set(photoKey, photo);
      }
      showProductPhoto(photo, { ...line, sizes: '90px' });
      row.append(photo);
    }
    for (const saving of line.savings || [])
      body.append(element('span', 'pr-cart-saving', saving.title + ': −' + money(saving.amount)));
    if (!line.available) body.append(element('span', 'stock sold', 'Currently unavailable'));
    body.append(lineControls(line));
    row.append(body);
    container.append(row);
  }
}

function renderCart() {
  const count = $('#pr-cart-count');
  count.textContent = cart?.quantity || 0;
  count.hidden = !cart?.quantity;
  renderLines($('#cart'));
  renderLines($('#pr-drawer-items'));
  for (const summary of [$('#pr-checkout-summary'), $('.pr-drawer-bottom', drawer)]) {
    summary.classList.toggle('pr-cart-empty', !cart?.lines.length);
    const totals = $('.pr-cart-totals', summary);
    totals.replaceChildren();
    if (cart?.lines.length) {
      const row = (label, amount, className = '') => {
        const node = element('div', 'pr-drawer-summary-line ' + className);
        node.append(element('span', '', label), element('strong', '', typeof amount === 'string' ? amount : (amount < 0 ? '−' : '') + money(Math.abs(amount))));
        totals.append(node);
      };
      row('Shopify subtotal', cart.subtotal, 'pr-subtotal-line');
      const discount = cart.codes.find(item => item.applicable);
      if (discount && cart.total < cart.subtotal) row('Discount (' + discount.code + ')', cart.total - cart.subtotal, 'pr-discount-line');
      row('Shipping', 'FREE', 'pr-shipping-line');
      row('Estimated total', pendingLines.size ? 'Updating…' : cart.total, 'pr-total-line');
      const hasConsole = cart.lines.some(line => line.edition || line.kit);
      if (hasConsole) totals.append(element('p', 'pr-cart-emulators', 'Emulators included. Add games you have the rights to.'));
      totals.append(element('p', 'muted', 'We ship within Canada only. Express shipping is available at checkout.'));
      if (!hasConsole) totals.append(element('p', 'muted', 'Allow 1 to 3 weeks for delivery.'));
    }
    const form = $('.pr-cart-discount', summary);
    form.hidden = !cart?.lines.length;
    const input = $('input', form);
    if (document.activeElement !== input && !busy) input.value = cart?.codes[0]?.code || '';
    $('button[type="submit"]', form).disabled = busy || needsRefresh || !cartEnabled;
    $('.pr-clear-code', form).disabled = busy || needsRefresh || !cartEnabled || !cart?.codes.length;
    $('.pr-drawer-checkout', summary).disabled = busy || pendingLines.size > 0 || needsRefresh || !cartEnabled || !purchasingEnabled ||
      !cart?.lines.length || cart.total == null || cart.lines.some(line => !line.available || line.total == null);
    $('.pr-shopify-message', summary).textContent = statusMessage();
    $('.pr-retry-cart', summary).hidden = !needsRefresh || busy;
  }
}

// Tabs take turns changing the cart. A tab the phone has suspended can hold its turn
// indefinitely, so stop waiting after a few seconds.
async function withCartLock(run) {
  if (!navigator.locks) return run();
  let started = false;
  try {
    return await navigator.locks.request('pocket-retro-shopify-cart', { signal: AbortSignal.timeout(4000) },
      () => { started = true; return run(); });
  } catch (error) {
    if (started) throw error;
    return run();
  }
}

async function requestCart(body, buyNow = false) {
  if (busy) return 'Please wait for the current cart update.';
  if (body && needsRefresh) return 'Refresh your cart before trying again.';
  currentRequest = sendCartRequest(body, buyNow);
  return currentRequest;
}

async function sendCartRequest(body, buyNow) {
  busy = true;
  cartError = '';
  renderCart();
  let redirecting = false;
  const perform = async body => {
    const response = await fetch('/api/cart', {
      ...(body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}),
      cache: 'no-store',
      signal: AbortSignal.timeout(30000),
    });
    const data = await response.json();
    const previous = cart;
    if (Object.hasOwn(data, 'cart')) {
      cart = data.cart;
      cartEnabled = data.cartEnabled;
      purchasingEnabled = data.purchasingEnabled;
    }
    if (!response.ok) {
      needsRefresh = response.status === 502;
      throw Error(data.error || 'Unable to update your cart.');
    }
    needsRefresh = false;
    if (body && cart && (data.checkoutUrl || ["add","remove","update"].includes(body.action))) {
      const quantity = (lines, id) => lines.filter(line=>line.variantId===id).reduce((sum,line)=>sum+line.quantity,0);
      const before = previous?.lines || [];
      const after = cart.lines;
      const changed = data.checkoutUrl ? after.map(line=>({id:line.variantId,quantity:line.quantity}))
        : [...new Set([...before,...after].map(line=>line.variantId))].flatMap(id=>{
          const delta=quantity(after,id)-quantity(before,id);
          return delta ? [{id,quantity:Math.abs(delta),delta}] : [];
        });
      for (const [name, lines] of data.checkoutUrl ? [["InitiateCheckout",changed]] :
        [["AddToCart",changed.filter(line=>line.delta>0)],["RemoveFromCart",changed.filter(line=>line.delta<0)]]) {
        if (!lines.length) continue;
        const contents=lines.map(({id,quantity})=>({id,quantity}));
        const value = data.checkoutUrl ? cart.total :
          lines.reduce((sum,line)=>{
            const source=(line.delta>0 ? after : before).find(item=>item.variantId===line.id);
            return sum+(source?.total == null ? NaN : source.total/source.quantity*line.quantity);
          },0);
        trackMeta(name,{contents,content_ids:contents.map(line=>line.id),content_type:"product",
          ...(value!=null && Number.isFinite(value) ? {value:Math.round(value)/100,currency:cart.currency} : {})});
      }
    }
    if (body?.action === 'add' && !buyNow && !data.notice && cart) {
      const quantityFor = lines => lines.filter(line => line.variantId === body.variantId)
        .reduce((total, line) => total + line.quantity, 0);
      const item = cart.lines.find(line => line.variantId === body.variantId);
      if (item && quantityFor(cart.lines) > quantityFor(previous?.lines ?? [])) {
        showCartToast('Added to cart', body.pairId ? '2-Player Bundle' : item.name, true);
      }
    }
    if (data.checkoutUrl) {
      location.assign(data.checkoutUrl);
      redirecting = true;
    }
    cartError = data.notice || '';
    return data;
  };
  try {
    const run = async () => {
      const result = await perform(body);
      if (!buyNow) return;
      if (result.notice || !purchasingEnabled) {
        cartError ||= pauseMessage;
        return;
      }
      await perform({ action: 'checkout' });
    };
    await withCartLock(run);
  } catch (error) {
    const connectionError = ['TypeError', 'TimeoutError', 'SyntaxError'].includes(error.name);
    if (connectionError) needsRefresh = true;
    cartError = connectionError
      ? 'Unable to reach Shopify. Reopen your cart to refresh it before retrying.'
      : error.message;
  } finally {
    busy = redirecting;
    renderCart();
  }
  return cartError;
}

const cartRefresh = createCartRefresh(() => requestCart(), () => busy);
function refreshCart() {
  return cartRefresh.refresh();
}

function addPairToCart(first, second, buyNow) {
  if (!second?.available) return 'This selection is currently unavailable.';
  return addToCart(first, undefined, buyNow, second);
}

async function addToCart(product, bundle, buyNow = false, pair) {
  if (!product?.available || !catalogue.cartEnabled || (buyNow && !catalogue.purchasingEnabled)) return 'This selection is currently unavailable.';
  await cartRefresh.settled();
  if (busy) return 'Please wait for the current cart update.';
  showCartToast(buyNow ? 'Opening checkout…' : 'Adding to cart…', pair ? '2-Player Bundle' : product.name);
  const error = await requestCart({ action: 'add', variantId: product.id, bundleId: bundle?.id, pairId: pair?.id,
    ...(offerClaimed() ? { offer: true } : {}) }, buyNow);
  if (error) showCartToast('Cart update', error);
  return error;
}

async function claimOffer() {
  await cartRefresh.settled();
  if (!cart?.lines.length) {
    showCartToast(offer.percent + '% off is yours', 'It comes off automatically when you add to your cart.');
    if (!['/', '/consoles', '/accessories'].includes(location.pathname.replace(/\/$/, '') || '/')) window.prNavigate('/consoles');
    return;
  }
  const error = await requestCart({ action: 'discount', code: offer.code });
  if (error) showCartToast('Cart update', error);
  else openCart();
}

function init() {
  installSnow();
  installEditionShop(addToCart);
  installTwoPlayerBundle(addPairToCart);
  installProtectedBundle(addToCart);
  installGallery();
  installDrawer();
  installPages();
  const syncRoute = () => {
    renderProductMetadata();
    if (location.pathname === '/checkout') refreshCart();
  };
  window.addEventListener('pr:route', syncRoute);
  installOffer({ canOffer: () => catalogue.cartEnabled && catalogue.purchasingEnabled, onClaim: claimOffer });
  renderProducts();
  refreshCatalogue();
  refreshCart();
  window.addEventListener('focus', refreshCart);
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    busy = false;
    refreshCart();
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshCatalogue(); });
  window.setInterval(() => { if (!document.hidden) refreshCatalogue(); }, 90000);
}

if (document.readyState === 'loading' || document.readyState === 'interactive') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}
