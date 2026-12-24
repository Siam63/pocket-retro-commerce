import test from 'node:test';
import assert from 'node:assert/strict';
import { createCartRefresh } from '../public/shopify-stage/cart-refresh.js';

test('a purchase waits for the refresh in progress and refreshes are shared', async () => {
  let finish, calls = 0;
  const cart = createCartRefresh(() => { calls++; return new Promise(resolve => { finish = resolve; }); }, () => false);
  const first = cart.refresh();
  assert.equal(cart.refresh(), first);
  assert.equal(calls, 1);
  let settled = false;
  const waiting = cart.settled().then(() => { settled = true; });
  await Promise.resolve();
  assert.equal(settled, false);
  finish('');
  await waiting;
  assert.equal(settled, true);
  await cart.settled();
  cart.refresh();
  assert.equal(calls, 2);
});
