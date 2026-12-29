import { expect, test } from '@playwright/test';
import { addBundle, cents, count, expectTotal, lines, openCart, visit } from './store.js';

test('a console can be added, changed and removed at the advertised price', async ({ page }) => {
  await visit(page, '/consoles');
  const add = page.locator('#pr-ed-add');
  await expect(add).toBeEnabled();
  const price = cents(await page.locator('#pr-ed-price').innerText());
  await add.click();
  await expect(page.getByText('Added to cart')).toBeVisible();
  await expect(count(page)).toHaveText('1');
  await openCart(page);
  await expectTotal(page, price);
  await lines(page).getByRole('button', { name: /^Add one/ }).click();
  await expect(count(page)).toHaveText('2');
  // Two consoles earn the bundle price, which Shopify may show as two rows.
  for (const row of await lines(page).all())
    await expect(row.locator('img')).toHaveJSProperty('complete', true);
  const empty = page.locator('#pr-drawer-items .pr-drawer-empty');
  while (!(await empty.isVisible())) {
    const before = await count(page).textContent();
    await page.locator('#pr-drawer-items .pr-remove-line').first().click();
    await expect(count(page)).not.toHaveText(before);
  }
  await expect(empty).toHaveText('Your cart is empty.');
});

test('the 2-Player Bundle costs the advertised price, and two quick removals empty the cart', async ({ page }) => {
  const price = await addBundle(page);
  await openCart(page);
  await expect(lines(page)).toHaveCount(2);
  await expectTotal(page, price);
  // Both taps land before Shopify answers the first.
  await page.locator('#pr-drawer-items').evaluate(node => {
    node.querySelector('article:nth-child(1) .pr-remove-line').click();
    node.querySelector('article:nth-child(2) .pr-remove-line').click();
  });
  await expect(page.locator('#pr-drawer-items')).toContainText('Your cart is empty.');
});

test('the cart still works while another tab is frozen', async ({ page, context }) => {
  const frozen = await context.newPage();
  await frozen.goto('/robots.txt');
  await frozen.evaluate(() => { navigator.locks.request('pocket-retro-shopify-cart', () => new Promise(() => {})); });
  await addBundle(page);
});

test('the Protected Bundle and an accessory can be bought together', async ({ page }) => {
  await visit(page, '/gaming-bundles');
  const add = page.locator('[data-kit-add]');
  await expect(add).toBeEnabled();
  const kit = cents(await page.locator('[data-bundle="kit"] .pr-collection-price strong').innerText());
  await add.click();
  await expect(count(page)).toHaveText('1');
  await visit(page, '/accessories');
  const card = page.locator('.pr-direct-card').filter({ has: page.getByRole('button', { name: 'Add to Cart' }) }).first();
  const accessory = cents(await card.locator('strong').first().innerText());
  await card.getByRole('button', { name: 'Add to Cart' }).click();
  await expect(count(page)).toHaveText('2');
  await openCart(page);
  await expectTotal(page, kit + accessory);
});

test('a colour chosen on the homepage can be added from the quick-buy bar', async ({ page }) => {
  await visit(page, '/');
  await expect(page.locator('#pr-ed-add')).toBeEnabled();
  const swatch = page.locator('#pr-ed-swatches button:not([data-sold])').nth(1);
  const colour = await swatch.getAttribute('aria-label');
  await swatch.click();
  await expect(page.locator('#pr-ed-colour')).toHaveText(colour);
  await page.locator('#why-genuine').scrollIntoViewIfNeeded();
  await page.locator('#device-specs').scrollIntoViewIfNeeded();
  await page.locator('#pr-bar-add').click();
  await expect(count(page)).toHaveText('1');
  await openCart(page);
  await expect(lines(page).first()).toContainText(colour);
});
