import assert from 'node:assert/strict';
import { test } from 'node:test';
import { onRequestGet as getProducts } from '../functions/api/products.js';
import { onRequestPost as postCart } from '../functions/api/cart.js';
import { gamingBundles } from '../public/bundle-collection.js';
import { directAccessories } from '../public/direct-accessories.js';

const dual = 'gid://shopify/Product/16001732673781';
const env = {
  SHOPIFY_STORE_DOMAIN: '3hny9f-0h.myshopify.com', SHOPIFY_STOREFRONT_PRIVATE_TOKEN: 'fixture-only',
  SHOPIFY_PRODUCT_IDS: JSON.stringify({ dual }), SHOPIFY_STOREFRONT_ENABLED: 'true',
  SHOPIFY_CART_ENABLED: 'true', SHOPIFY_PURCHASING_ENABLED: 'true', CF_PAGES_BRANCH: 'main',
};
const variant = (n, value, available = true) => ({
  id: 'gid://shopify/ProductVariant/' + n, availableForSale: available, title: value,
  selectedOptions: [{ name: 'Pattern', value }], price: { amount: '36.99', currencyCode: 'CAD' },
  image: { url: 'https://cdn.shopify.com/' + n + '.jpg', altText: '' },
  product: { id: directAccessories['switch-case'].productId, title: 'Switch case' },
});
const switchCase = { id: directAccessories['switch-case'].productId, variants: { nodes: [variant(1, 'Lemon'), variant(2, 'Peach', false)] } };

function mockCatalogue(t, seen = []) {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const { query, variables } = JSON.parse(options.body);
    if (query.includes('PocketRetroCatalogue')) {
      seen.push(variables.ids);
      return Response.json({ data: { nodes: variables.ids.map(id => id === switchCase.id ? switchCase : null) } });
    }
    assert.match(query, /cartCreate\(/);
    const cad = { amount: '36.99', currencyCode: 'CAD' };
    return Response.json({ data: { cartCreate: { userErrors: [], warnings: [], cart: {
      id: 'gid://shopify/Cart/mock?key=1', totalQuantity: 1, discountCodes: [], attributes: [],
      cost: { subtotalAmount: cad, totalAmount: cad },
      lines: { pageInfo: { hasNextPage: false }, nodes: [{ id: 'gid://shopify/CartLine/1', quantity: 1, cost: { totalAmount: cad }, merchandise: variant(1, 'Lemon') }] },
    } } } });
  });
}

test('the live store loads each option of a direct accessory with live price and stock', async t => {
  const seen = [];
  mockCatalogue(t, seen);
  const response = await getProducts({ request: new Request('https://shoppocketretro.com/api/products'), env });
  const { products } = await response.json();
  assert.deepEqual(seen[0], [dual, ...Object.values(directAccessories).map(item => item.productId), gamingBundles.kit.productId]);
  assert.deepEqual(products.map(item => [item.direct, item.choice, item.price_cents, item.available]),
    [['switch-case', 'Lemon', 3699, true], ['switch-case', 'Peach', 3699, false]]);
  assert.equal(products[0].image, 'https://cdn.shopify.com/1.jpg');
});

test('a direct accessory can be added to the cart, and a sold-out option cannot', async t => {
  mockCatalogue(t);
  const add = variantId => postCart({ env, request: new Request('https://shoppocketretro.com/api/cart', {
    method: 'POST', headers: { origin: 'https://shoppocketretro.com', 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'add', variantId }),
  }) });
  const added = await add('gid://shopify/ProductVariant/1');
  assert.equal(added.status, 200);
  assert.equal((await added.json()).cart.lines[0].available, true);
  assert.equal((await add('gid://shopify/ProductVariant/2')).status, 409);
});

test('preview deployments do not request products from the live store', async t => {
  const seen = [];
  mockCatalogue(t, seen);
  const previewDual = 'gid://shopify/Product/15609985794268';
  await getProducts({ request: new Request('https://abc.pocket-retro-commerce.pages.dev/api/products'),
    env: { ...env, CF_PAGES_BRANCH: 'claude/x', SHOPIFY_STORE_DOMAIN: 'pocket-retro-preview.myshopify.com', SHOPIFY_PRODUCT_IDS: JSON.stringify({ dual: previewDual }) } });
  assert.deepEqual(seen, [[previewDual]]);
});
