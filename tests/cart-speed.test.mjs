import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { posix } from 'node:path';
import { onRequest } from '../functions/_middleware.js';
import { stampedFiles } from '../scripts/stamp-assets.mjs';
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

const sha = text => createHash('sha256').update(text).digest('hex').slice(0, 12);
const ask = (path, answer, headers = {}, ASSETS) => onRequest({ request: new Request('https://fixture.example' + path, { headers }),
  env: { SHOPIFY_STOREFRONT_ENABLED: 'true', ASSETS }, next: async request => answer(request) });
const js = text => () => new Response(text, { headers: { 'Content-Type': 'application/javascript' } });

test('every script and stylesheet address is the fingerprint of its contents', () => {
  for (const [file, { text }] of stampedFiles())
    assert.equal(read(file), text, file + ' is out of date. Run: node scripts/stamp-assets.mjs');
});

test('every versioned file the live page uses goes through the release check', () => {
  const { include } = JSON.parse(read('/_routes.json'));
  assert.ok(include.length <= 100, 'Cloudflare allows 100 routes');
  const covered = path => include.some(rule => rule.endsWith('/*') ? path.startsWith(rule.slice(0, -1)) : rule === path);
  const found = new Set();
  const walk = file => {
    for (const [, target] of read(file).matchAll(/([\w./-]+\.(?:js|css))\?v=[\w-]+/g)) {
      const full = target.startsWith('/') ? target : posix.join(posix.dirname(file), target);
      if (!found.has(full)) { found.add(full); walk(full); }
    }
  };
  walk('/shopify-stage/index.html');
  assert.ok(found.size > 40);
  for (const path of found) assert.ok(covered(path), path + ' is missing from public/_routes.json');
});

test('a file is stored only when it is exactly the version the page asked for', async () => {
  for (const path of ['/catalogue.js', '/shopify-stage/store.js']) {
    const right = await ask(path + '?v=' + sha('new'), js('new'));
    assert.equal(await right.text(), 'new');
    assert.match(right.headers.get('Cache-Control'), /max-age=31536000, immutable/);
    const previousRelease = await ask(path + '?v=' + sha('new'), js('old'));
    assert.equal(previousRelease.status, 404);
    assert.equal(previousRelease.headers.get('Cache-Control'), 'no-store');
    const openPage = await ask(path + '?v=price-77b', js('new'));
    assert.equal(openPage.status, 200);
    assert.equal(openPage.headers.get('Cache-Control'), 'no-cache');
  }
});

test('a returning visitor gets the whole file, not an empty "not modified" answer', async () => {
  const response = await ask('/shopify-stage/store.js?v=' + sha('x'),
    request => request.headers.has('If-None-Match') ? new Response(null, { status: 304 }) : js('x')(), { 'If-None-Match': '"a"' });
  assert.equal(response.status, 200);
  const photo = await ask('/images/shell/blue-1100.webp?v=3', () => new Response(null, { status: 304 }), { 'If-None-Match': '"a"' });
  assert.equal(photo.status, 304);
});

test('a file that has not reached Cloudflare yet is retried, and a page is never stored in its place', async t => {
  const html = () => new Response('<html>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  const css = () => new Response('body{}', { headers: { 'Content-Type': 'text/css' } });
  t.mock.method(globalThis, 'setTimeout', run => { run(); });
  for (const path of ['/shopify-stage/redesign.css?v=' + sha('body{}'), '/images/shell/blue-1100.webp?v=3']) {
    let calls = 0;
    const arrived = await ask(path, html, {}, { fetch: async () => ++calls < 2 ? html() : css() });
    assert.equal(await arrived.text(), 'body{}');
    assert.equal(calls, 2);
    const never = await ask(path, html, {}, { fetch: async () => html() });
    assert.equal(never.status, 404);
    assert.equal(never.headers.get('Cache-Control'), 'no-store');
  }
});

test('photos and fonts are never given a long cache rule', () => {
  assert.doesNotMatch(read('/_headers'), /^\/(images|fonts)/m);
});
