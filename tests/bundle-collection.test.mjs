import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gamingBundles, renderAccessoryCards, renderGamingBundles } from '../public/bundle-collection.js';

test('the Protected Bundle and accessories display planned prices and disable purchases', () => {
  const bundles = renderGamingBundles();
  const accessories = renderAccessoryCards();
  assert.deepEqual(Object.keys(gamingBundles), ['kit']);
  assert.ok(bundles.includes('$109.99 CAD'));
  for (const part of ['Genuine R36S Original', 'Hard-shell carrying case', 'Black silicone protective cover', 'tempered glass screen protector (1 piece)'])
    assert.ok(bundles.includes(part), part);
  assert.match(bundles, /alt="[^"]*tempered glass screen protector"/);
  assert.doesNotMatch(bundles, /3-pack|card reader|Best Value/i);
  for (const price of ['10.00', '7.99'])
    assert.equal(accessories.split('$' + price + ' CAD').length - 1, 2);
  assert.equal((bundles.match(/Free Shipping to Canada/g) || []).length, 1);
  assert.equal((bundles.match(/type="button" disabled>Coming Soon/g) || []).length, 1);
  assert.equal((accessories.match(/type="button" disabled>Coming Soon/g) || []).length, 4);
  assert.doesNotMatch(accessories, /Photo coming soon/);
  assert.equal((accessories.match(/<img src=/g) || []).length, 4);
  for (const filename of ['r36s-tempered-glass-3pack.webp', 'usb-2-dual-card-reader.webp']) {
    assert.ok(accessories.includes('src="/images/' + filename + '"'));
    const image = readFileSync('public/images/' + filename);
    assert.equal(image.toString('ascii', 0, 4), 'RIFF');
    assert.equal(image.toString('ascii', 8, 12), 'WEBP');
  }
  assert.match(accessories, /R36S 3\.5″ Tempered Glass Screen Protectors \(3-Pack\)/);
  assert.match(accessories, /Fits 3\.5″ screens\. Console sold separately\./);
  assert.doesNotMatch(bundles + accessories, /Proposed retail price/);
  assert.match(accessories, /Memory cards sold separately/);
  for (const card of accessories.matchAll(/<article[\s\S]*?<\/article>/g)) {
    assert.match(card[0], /<h3>[^<]+<\/h3>\s*(?:<p>[^<]+<\/p>\s*)?<div class="price">[^<]+<\/div>\s*<button/);
  }
  assert.doesNotMatch(bundles + accessories, /<a |data-add|gid:\/\/|<form|\/checkout/);
});

test('both storefronts link to a single bundle section', () => {
  const legacy = readFileSync('public/index.html', 'utf8');
  assert.match(legacy, /href="\/gaming-bundles#pr-bundle-collection">Bundles/);
  assert.doesNotMatch(legacy, /id="pr-bundle-collection"/);
  assert.match(readFileSync('public/edition-shop.js', 'utf8'), /id="pr-bundle-collection"[^>]*>[^<]*<\/section>\s*<div[^>]+id="pr-ed-dual-feature"/);
  const live = readFileSync('public/shopify-stage/index.html', 'utf8');
  assert.match(live, /href="\/gaming-bundles">Bundles/);
  assert.equal(live.match(/id="pr-bundle-collection"/g).length, 1);
});
