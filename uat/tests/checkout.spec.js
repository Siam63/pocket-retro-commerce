import { expect, test } from '@playwright/test';
import { addBundle, openCart } from './store.js';

// Stops before payment. No email or phone is entered, so Shopify has nobody to
// contact about an abandoned checkout. Never add payment details here.
test('checkout shows the bundle price with free Standard shipping', async ({ page }) => {
  test.setTimeout(120_000);
  const price = '$' + (await addBundle(page) / 100).toFixed(2);
  await openCart(page);
  await page.getByRole('button', { name: 'Continue to Shopify checkout' }).first().click();
  await page.waitForURL(/\/checkouts\//, { timeout: 30_000 });
  await expect(page.getByText(price).filter({ visible: true }).first()).toBeVisible({ timeout: 30_000 });

  // A public landmark, used only to ask Shopify for its shipping rates.
  await page.locator('[name="address1"]:visible').first().fill('290 Bremner Blvd');
  await page.keyboard.press('Escape');
  await page.locator('[name="city"]:visible').first().fill('Toronto');
  await page.locator('select[name="zone"]:visible').first().selectOption('ON');
  await page.locator('[name="postalCode"]:visible').first().fill('M5V 3L9');
  await page.keyboard.press('Tab');
  const standard = page.locator('label, [role="radio"], div').filter({ hasText: /^\s*Standard[\s\S]{0,60}(FREE|\$0\.00)\s*$/i }).filter({ visible: true }).first();
  await expect(standard).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(price).filter({ visible: true }).first()).toBeVisible();
});
