import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { onRequest } from '../functions/_middleware.js';
import { onRequestGet } from '../functions/api/products.js';

const read = path => readFileSync(new URL('../public' + path, import.meta.url), 'utf8');

test('loading live products never queries D1', async () => {
  const DB = { prepare: () => assert.fail('D1 was queried'), batch: () => assert.fail('D1 was queried') };
  const response = await onRequestGet({ request: new Request('https://fixture.example/api/products'),
    env: { SHOPIFY_STOREFRONT_ENABLED: 'true', DB } });
  assert.equal((await response.json()).status, 'unconfigured');
});

test('the page preloads exactly the modules store.js imports', () => {
  const found = new Set();
  const walk = file => {
    for (const [, target] of read(file).matchAll(/(?:from|import)\s*["']([^"']+\.js[^"']*)["']/g)) {
      const [path, query] = target.split('?');
      const full = path.startsWith('/') ? path : posix.join(posix.dirname(file), path);
      const url = full + (query ? '?' + query : '');
      if (!found.has(url)) { found.add(url); walk(full); }
    }
  };
  walk('/shopify-stage/store.js');
  const listed = [...read('/shopify-stage/index.html').matchAll(/rel="modulepreload" href="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(listed.sort(), [...found].sort());
});

test('only versioned storefront assets are cached by browsers', async () => {
  const load = path => onRequest({ request: new Request('https://fixture.example' + path), env: { SHOPIFY_STOREFRONT_ENABLED: 'true' },
    next: async () => new Response('x', { headers: { 'Cache-Control': 'public, max-age=0, must-revalidate' } }) });
  assert.equal((await load('/shopify-stage/store.js?v=1')).headers.get('Cache-Control'), 'public, max-age=86400');
  assert.match((await load('/shopify-stage/store.js')).headers.get('Cache-Control'), /max-age=0/);
});

test('a file that has not reached Cloudflare yet is retried, and a page is never stored in its place', async t => {
  const html = () => new Response('<html>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  const css = () => new Response('body{}', { headers: { 'Content-Type': 'text/css' } });
  t.mock.method(globalThis, 'setTimeout', run => { run(); });
  const load = fetched => onRequest({ request: new Request('https://fixture.example/shopify-stage/redesign.css?v=1'),
    env: { SHOPIFY_STOREFRONT_ENABLED: 'true', ASSETS: { fetch: fetched } }, next: async () => html() });
  let calls = 0;
  const arrived = await load(async () => ++calls < 2 ? html() : css());
  assert.equal(await arrived.text(), 'body{}');
  assert.equal(calls, 2);
  const never = await load(async () => html());
  assert.equal(never.status, 404);
  assert.equal(never.headers.get('Cache-Control'), 'no-store');
});

test('photos and fonts are never given a long cache rule', () => {
  assert.doesNotMatch(read('/_headers'), /^\/(images|fonts)/m);
});
