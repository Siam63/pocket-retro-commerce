import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { catalogueAfterFailure, hidesRestockSignup, purchaseMessage } from '../public/shopify-stage/purchase-state.js';
import { storefrontMetadata } from '../functions/_storefront-seo.js';

const loading = { products: [], status: 'loading', cartEnabled: false };
const offline = { products: [], status: 'offline', cartEnabled: false };
const product = { id: 'fixture', available: true };
const ready = { products: [product], status: 'ready', cartEnabled: true, purchasingEnabled: true };

test('purchasing is described as paused only after Shopify confirms it', () => {
  for (const state of [loading, offline, ready]) assert.doesNotMatch(purchaseMessage(state), /paused/i);
  assert.match(purchaseMessage({ ...ready, cartEnabled: false }), /paused/i);
});

test('restock signup waits for a confirmed stock answer', () => {
  assert.equal(hidesRestockSignup(loading), true);
  assert.equal(hidesRestockSignup(offline), true);
  assert.equal(hidesRestockSignup(ready, product), true);
  assert.equal(hidesRestockSignup(ready, { ...product, available: false }), false);
  assert.equal(hidesRestockSignup({ ...ready, purchasingEnabled: false }, product), false);
});

test('a failed refresh keeps the last confirmed catalogue, but a failed first load is offline', () => {
  assert.equal(catalogueAfterFailure(ready), ready);
  assert.deepEqual(catalogueAfterFailure(loading), offline);
});

test('checkout metadata matches whether Shopify ordering is enabled', t => {
  const original = globalThis.HTMLRewriter;
  t.after(() => { globalThis.HTMLRewriter = original; });
  let title;
  globalThis.HTMLRewriter = class {
    on(selector, handler) {
      if (selector === 'title') handler.element({ setInnerContent: value => { title = value; } });
      return this;
    }
    transform(response) { return response; }
  };
  const page = () => new Response('', { headers: { 'Content-Type': 'text/html' } });
  assert.equal(storefrontMetadata(page(), '/checkout', true).headers.get('X-Robots-Tag'), 'noindex');
  assert.equal(title, 'Your Cart | Pocket Retro');
  storefrontMetadata(page(), '/checkout', false);
  assert.equal(title, 'Online Ordering Paused | Pocket Retro');
});

test('the public Shopify page and sitemap expose only customer destinations', () => {
  const html = readFileSync(new URL('../public/shopify-stage/index.html', import.meta.url), 'utf8');
  const sitemap = readFileSync(new URL('../public/sitemap.xml', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /href="\/admin/);
  assert.match(sitemap, /shoppocketretro\.com\/gaming-bundles</);
});
