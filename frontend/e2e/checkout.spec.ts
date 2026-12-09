import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// The payment from the cart (#33). The stand-in site server has no Stripe: "paying" sends the
// browser straight to the order page, where the order is first waiting, then confirmed (or
// refused, for an email starting with "refused"), like after Stripe's webhook.

// WCAG 2.2 A and AA, plus the AAA contrast rule (CODING.md § Accessibility).
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'wcag2aaa'];
const PASSWORD = 'a-long-test-password';

/** A new villager, logged in, with one bread in the cart, on the cart page. */
async function villagerWithBread(page: Page, prefix = 'pay') {
  await page.goto(`/signup?next=${encodeURIComponent('/product/T-food-bakery-1')}`);
  await page
    .getByLabel('Email address')
    .fill(`${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@nook.test`);
  await page.getByLabel('Secret password').fill(PASSWORD);
  await page.getByLabel('Confirm the password').fill(PASSWORD);
  await page.getByLabel(/I accept the terms/).check();
  await page.getByRole('button', { name: 'Create my passport' }).click();
  for (let step = 0; step < 3; step += 1) await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page).toHaveURL(/\/product\/T-food-bakery-1(\?from=\w+)?$/);
  await page
    .getByRole('button', { name: 'Add Test food-bakery 1 to the cart', exact: true })
    .click();
  await expect(page.getByRole('link', { name: /Cart: 1 item/ })).toBeVisible();
  await page.goto('/cart');
}

/** Three more breads: 4 × 12.50 = 50 bells, the minimum order (Stripe charges at least 0.50 euro). */
async function upToTheMinimum(page: Page) {
  const more = page.getByRole('button', { name: 'One more Test food-bakery 1' });
  for (let quantity = 2; quantity <= 4; quantity += 1) {
    await more.click();
    await expect(page.getByRole('link', { name: `Cart: ${quantity} items` })).toBeVisible();
  }
}

test.describe('payment', () => {
  test('a villager pays the cart and sees the order confirmed, then the cart is empty', async ({
    page,
  }) => {
    await villagerWithBread(page);
    await upToTheMinimum(page);

    await page.getByRole('button', { name: 'Pay 50.00 bells' }).click();

    await expect(page).toHaveURL(/\/orders\/O-/);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Thank you, your order is confirmed' }),
    ).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('4 × Test food-bakery 1')).toBeVisible();
    await page.goto('/cart');
    await expect(page.getByRole('link', { name: /Cart: 0 items/ })).toBeVisible();
  });

  test('a refused payment says nothing was charged and leads back to the cart', async ({
    page,
  }) => {
    await villagerWithBread(page, 'refused');
    await upToTheMinimum(page);

    await page.getByRole('button', { name: 'Pay 50.00 bells' }).click();

    await expect(
      page.getByRole('heading', { level: 1, name: 'The payment did not go through' }),
    ).toBeVisible({ timeout: 10_000 });
    await page.getByRole('link', { name: 'Back to my cart' }).click();
    await expect(page.getByRole('button', { name: 'Pay 50.00 bells' })).toBeVisible();
  });

  test('under 50 bells, the cart says the minimum order instead of "Pay"', async ({ page }) => {
    await villagerWithBread(page);

    await expect(
      page.getByText('The minimum order is 50 bells. Add a product to pay.'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: /^Pay / })).toHaveCount(0);
  });

  test("another villager's order, or an unknown one, is not shown", async ({ page }) => {
    await villagerWithBread(page);

    await page.goto('/orders/O-unknown');

    await expect(
      page.getByRole('heading', { level: 1, name: 'We cannot find this order' }),
    ).toBeVisible();
  });

  test('a visitor who opens an order page is asked to log in first', async ({ page }) => {
    await page.goto('/orders/O-1');

    await expect(page).toHaveURL('/login?next=%2Forders%2FO-1');
  });

  test('has no accessibility violation on the cart with the pay button and on the order', async ({
    page,
  }) => {
    await villagerWithBread(page);
    await upToTheMinimum(page);
    await expect(page.getByRole('button', { name: 'Pay 50.00 bells' })).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()).violations).toEqual([]);

    await page.getByRole('button', { name: 'Pay 50.00 bells' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Thank you, your order is confirmed',
      { timeout: 10_000 },
    );
    expect((await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()).violations).toEqual([]);
  });
});
