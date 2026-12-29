import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { onRequest } from '../functions/_middleware.js';
import { isComingSoonAccessory, listSeparateAccessories } from '../public/bundle-collection.js';
import { canadianShippingSummary } from '../public/shipping-policy.js';
import { returnPolicy } from '../public/return-policy-data.js';
import { faqGroups } from '../public/pixel/faq-knowledge.js';

const read = path => readFileSync(new URL('../public/' + path, import.meta.url), 'utf8');

test('the accessories page is linked and served while in-house accessories stay blocked', async () => {
  assert.equal(listSeparateAccessories, false);
  assert.equal(isComingSoonAccessory('silicone-case'), true);
  for (const path of ['storefront-navigation.js', 'sitemap.xml', 'shopify-stage/index.html']) assert.match(read(path), /\/accessories/);
  assert.match(read('shopify-stage/pages.js'), /'\/accessories':\['pr-accessories','buying-help'\]/);
  assert.match(read('shopify-stage/index.html'), /<section id="pr-accessories"/);
  const response = await onRequest({
    request: new Request('https://fixture.example/accessories'),
    env: { SHOPIFY_STOREFRONT_ENABLED: 'true', ASSETS: { fetch: async asset => new Response(new URL(asset.url).pathname) } },
    next: () => assert.fail('Expected the storefront'),
  });
  assert.equal(await response.text(), '/shopify-stage/');
});

test('change-of-mind terms separate consoles from accessories', () => {
  assert.match(returnPolicy.accessories, /guarantee is for consoles/);
  const entries = faqGroups().flatMap(group => group.entries);
  assert.ok(entries.find(entry => entry.id === 'returns').answer.includes(returnPolicy.accessories));
  assert.equal(entries.find(entry => entry.id === 'accessories').href, '/accessories');
});

test('shipping information offers Canadian delivery only', () => {
  assert.doesNotMatch(canadianShippingSummary, /United States/);
  assert.doesNotMatch(read('shopify-stage/store-enhancements.js'), /\$24 CAD|\$15 CAD|UNITED STATES/);
  const entries = faqGroups().flatMap(group => group.entries);
  assert.match(entries.find(entry => entry.id === 'international').answer, /within Canada only/);
});

test('the cart shows free shipping directly above the estimated total', () => {
  assert.match(read('shopify-stage/store.js'), /row\('Shipping', 'FREE', 'pr-shipping-line'\);\s*row\('Estimated total'/);
});

test('the cart and FAQ say what software comes with a console', () => {
  const emulators = 'Emulators are included. Add games you have the rights to. Performance varies by game and system.';
  assert.ok(read('shopify-stage/store.js').includes('Emulators included. Add games you have the rights to.'));
  assert.ok(read('shopify-stage/index.html').includes(emulators));
  for (const page of ['shopify-stage/index.html', 'index.html', 'catalogue.js']) assert.doesNotMatch(read(page), /games (are )?not included|are games included/i);
  for (const legacy of [false, true]) {
    const entries = faqGroups(legacy).flatMap(group => group.entries);
    const answer = entries.find(entry => entry.id === 'storage').answer;
    assert.ok(answer.includes(emulators));
    assert.ok(entries.every(entry => !/come with games|games are included|games (are )?not included/i.test(entry.question + entry.answer)));
    assert.ok(entries.every(entry => !/included game library|games already included/i.test(entry.answer)));
  }
});

test('no page or product record advertises a game count or built-in library', () => {
  const root = new URL('../', import.meta.url);
  const files = ['public', 'public/shopify-stage', 'public/pixel', 'functions'].flatMap(folder =>
    readdirSync(new URL(folder + '/', root)).filter(name => /\.(js|html|xml)$/.test(name)).map(name => folder + '/' + name));
  for (const path of files) {
    assert.doesNotMatch(readFileSync(new URL(path, root), 'utf8'),
      /\b\d[\d,]*\s*(\+|k\+?)?\s*(retro |classic |pre-?installed |built-in )?games\b|pre-?(installed|loaded) (games|library)|game libraries can vary|games you grew up with/i, path);
  }
});

test('the guarantee covers a faulty supplied memory card but not problems customers cause', () => {
  const answers = Object.fromEntries(faqGroups().flatMap(group => group.entries).map(entry => [entry.id, entry.answer]));
  assert.match(answers.warranty, /memory card that comes with your console is also covered if it is faulty/);
  assert.match(answers['warranty-exclusions'], /using your own card or adding games or files incorrectly/);
  for (const page of ['store-enhancements.js', 'shopify-stage/store-enhancements.js']) assert.match(read(page), /covered too if it is faulty/);
  for (const page of ['store-enhancements.js', 'shopify-stage/store-enhancements.js', 'shopify-stage/index.html', 'pixel/faq-knowledge.js'])
    assert.doesNotMatch(read(page), /SD card-related issues|faulty buttons and dead pixels\. Memory cards/);
});
