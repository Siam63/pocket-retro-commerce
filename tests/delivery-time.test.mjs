import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { faqGroups } from '../public/pixel/faq-knowledge.js';

test('the shipping page and FAQ give the same Canadian delivery time', () => {
  const estimate = 'Canadian orders usually arrive in about 2 weeks (9 to 10 business days).';
  const shipping = readFileSync(new URL('../public/shopify-stage/store-enhancements.js', import.meta.url), 'utf8');
  const answer = faqGroups().flatMap(group => group.entries).find(entry => entry.id === 'delivery').answer;
  assert.ok(shipping.includes(estimate));
  assert.ok(answer.includes(estimate));
});
