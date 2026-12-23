import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gamingBundles, renderAccessoryCards, renderGamingBundles } from '../public/bundle-collection.js';
import { canadianFreeShippingCents } from '../public/shipping-policy.js';

test('Operation 27 displays every planned price and disables purchases', () => {
  const bundles = renderGamingBundles();
  const accessories = renderAccessoryCards();
  for (const price of ['89.99', '99.99', '104.99'])
    assert.ok(bundles.includes('$' + price + ' CAD'));
  for (const price of ['10.00', '7.99'])
    assert.equal(accessories.split('$' + price + ' CAD').length - 1, 2);
  assert.match(bundles, /Best Value/);
  const qualifying = Object.values(gamingBundles).filter(bundle => bundle.priceCents >= canadianFreeShippingCents);
  assert.equal((bundles.match(/Eligible for free Canadian standard shipping/g) || []).length, qualifying.length);
  assert.equal((bundles.match(/type="button" disabled>Coming Soon/g) || []).length, 3);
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
  assert.match(bundles, /3\.5-inch tempered glass screen protector 3-pack/);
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
