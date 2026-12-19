import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { bundles, renderBundleCollection } from '../public/bundle-collection.js';

test('bundle collection renders four provisional prices and the current holiday offer', () => {
  const holiday = renderBundleCollection(Date.parse('2026-12-25T23:59:59-05:00'));
  assert.equal((holiday.match(/<article/g) || []).length, 4);
  assert.equal((holiday.match(/Planned regular price/g) || []).length, 4);
  for (const price of ['75.00', '85.00', '100.00', '145.00', '65.00'])
    assert.ok(holiday.includes('$' + price + ' CAD'));
  assert.doesNotMatch(renderBundleCollection(Date.parse('2026-12-26T00:00:00-05:00')), /holiday offer/);
  assert.match(holiday, /Best Value/);
});

test('only the existing console selection is actionable and upcoming bundles have no Shopify references', () => {
  const html = renderBundleCollection(0);
  assert.match(html, /href="\/consoles\?edition=dual#pr-edition-shop">Shop Dual RAM/);
  assert.equal((html.match(/>Coming Soon</g) || []).length, 3);
  assert.equal((html.match(/class="primary pr-collection-action"/g) || []).length, 1);
  assert.doesNotMatch(html, /<button|<form|data-add|checkout|gid:\/\//);
  assert.ok(Object.values(bundles).every(bundle => bundle.shopify === null));
  assert.equal(bundles['player-two'].components[0].quantity, 2);
  assert.deepEqual(bundles['player-two'].consoleSlots, ['player-one', 'player-two']);
});

test('both storefronts place the bundle collection after the console collection', () => {
  for (const path of ['public/index.html', 'public/shopify-stage/index.html']) {
    const html = readFileSync(path, 'utf8');
    assert.match(html, /id="products"[\s\S]*?<\/section>\s*<section id="pr-bundle-collection"/);
    assert.match(html, /src="\/bundle-collection\.js\?v=1"/);
  }
});
