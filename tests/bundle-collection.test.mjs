import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gamingBundles, renderAccessoryCards, renderGamingBundles } from '../public/bundle-collection.js';
import { canadianFreeShippingCents } from '../public/shipping-policy.js';

test('the Protected Bundle and accessories display planned prices and disable purchases', () => {
  const bundles = renderGamingBundles();
  const accessories = renderAccessoryCards();
  assert.deepEqual(Object.keys(gamingBundles), ['kit']);
  assert.ok(bundles.includes('$99.99 CAD'));
  for (const part of ['Genuine R36S Original', 'Hard-shell carrying case', 'Black silicone protective cover', 'tempered glass screen protector (1 piece)'])
    assert.ok(bundles.includes(part), part);
  for (const width of [480, 960])
    assert.ok(readFileSync(`public${gamingBundles.kit.console.image}-${width}.webp`).length);
  assert.match(bundles, /alt="[^"]*tempered glass screen protector"/);
  assert.doesNotMatch(bundles, /3-pack|card reader|Best Value/i);
  for (const price of ['10.00', '7.99'])
    assert.equal(accessories.split('$' + price + ' CAD').length - 1, 2);
  const qualifying = Object.values(gamingBundles).filter(bundle => bundle.priceCents >= canadianFreeShippingCents);
  assert.equal((bundles.match(/Eligible for free Canadian standard shipping/g) || []).length, qualifying.length);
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

test('both storefronts link to the single bundle section above the Dual RAM information', () => {
  for (const directory of ['public', 'public/shopify-stage']) {
    const html = readFileSync(directory + '/index.html', 'utf8');
    const editionShop = readFileSync(directory + '/edition-shop.js', 'utf8');
    assert.match(html, /href="\/gaming-bundles#pr-bundle-collection">Bundles/);
    assert.doesNotMatch(html, /id="pr-bundle-collection"/);
    assert.match(editionShop, /id="pr-bundle-collection"[^>]*>[^<]*<\/section>\s*<div[^>]+id="pr-ed-dual-feature"/);
    assert.doesNotMatch(html, /id="pr-accessory-collection"|Browse R36S accessories and check Shopify availability/);
    assert.match(html, /id="pr-catalogue-editions"/);
  }
});
