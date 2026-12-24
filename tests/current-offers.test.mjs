import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onRequest } from '../functions/_middleware.js';
import { isComingSoonAccessory, listSeparateAccessories } from '../public/bundle-collection.js';
import { canadianShippingSummary } from '../public/shipping-policy.js';
import { faqGroups } from '../public/pixel/faq-knowledge.js';

const read = path => readFileSync(new URL('../public/' + path, import.meta.url), 'utf8');

test('separate accessories are not advertised but stay blocked from purchase', async () => {
  assert.equal(listSeparateAccessories, false);
  assert.equal(isComingSoonAccessory('silicone-case'), true);
  for (const path of ['storefront-navigation.js', 'sitemap.xml']) assert.doesNotMatch(read(path), /\/accessories/);
  const response = await onRequest({
    request: new Request('https://fixture.example/accessories'),
    env: { SHOPIFY_STOREFRONT_ENABLED: 'true' }, next: () => assert.fail('Expected a redirect'),
  });
  assert.equal(response.status, 302);
  assert.equal(response.headers.get('Location'), 'https://fixture.example/gaming-bundles#pr-bundle-collection');
});

test('shipping information offers Canadian delivery only', () => {
  assert.doesNotMatch(canadianShippingSummary, /United States/);
  assert.doesNotMatch(read('shopify-stage/store-enhancements.js'), /\$24 CAD|\$15 CAD|UNITED STATES/);
  const entries = faqGroups().flatMap(group => group.entries);
  assert.match(entries.find(entry => entry.id === 'international').answer, /within Canada only/);
  assert.ok(entries.every(entry => entry.href !== '/accessories'));
});
