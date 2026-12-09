import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// WCAG 2.2 A and AA, plus the AAA contrast rule (CODING.md § Accessibility).
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'wcag2aaa'];

const PASSWORD = 'a-long-test-password';

// A new account for each test: the carts of the stand-in site server are kept by email, and the
// tests of the 4 screen sizes run at the same time.
function newEmail(): string {
  return `cart-${Date.now()}-${Math.floor(Math.random() * 1e6)}@nook.test`;
}

// Creates an account from the sign-up page, then comes back to `next`.
async function signUp(page: Page, next = '/cart') {
  await page.goto(`/signup?next=${encodeURIComponent(next)}`);
  await fillSignUp(page);
  await skipOnboarding(page);
  await expect(page).toHaveURL(next);
}

// A new villager first gets the preferences onboarding (#32): skipped here.
async function skipOnboarding(page: Page) {
  await expect(page).toHaveURL(/^[^?]*\/welcome\?next=/);
  for (let step = 0; step < 3; step += 1) {
    await page.getByRole('button', { name: 'Skip' }).click();
  }
}

async function fillSignUp(page: Page) {
  await page.getByLabel('Email address').fill(newEmail());
  await page.getByLabel('Secret password').fill(PASSWORD);
  await page.getByLabel('Confirm the password').fill(PASSWORD);
  await page.getByLabel(/I accept the terms/).check();
  await page.getByRole('button', { name: 'Create my passport' }).click();
}

async function addFromProductPage(page: Page, productId: string, name: string, times = 1) {
  await page.goto(`/product/${productId}`);
  const add = page.getByRole('button', { name: `Add ${name} to the cart` });
  for (let count = 1; count <= times; count += 1) {
    await add.click();
    await expect(page.getByRole('link', { name: /^Cart: / })).toHaveAccessibleName(
      new RegExp(`Cart: ${count} items?`),
    );
  }
}

function lineOf(page: Page, name: string) {
  return page.getByRole('listitem').filter({ has: page.getByRole('link', { name }) });
}

test.describe('cart', () => {
  test('a visitor’s cart follows them when they create an account', async ({ page }) => {
    await addFromProductPage(page, 'T-food-bakery-1', 'Test food-bakery 1');
    await page.getByRole('link', { name: 'Cart: 1 item' }).click();

    await expect(page).toHaveURL('/cart');
    await expect(
      page.getByRole('heading', { name: '1 item put aside on this device' }),
    ).toBeVisible();
    await page.getByRole('link', { name: 'Create an account' }).click();
    await expect(page).toHaveURL('/signup?next=%2Fcart');
    await fillSignUp(page);
    await skipOnboarding(page);

    await expect(page).toHaveURL('/cart');
    await expect(lineOf(page, 'Test food-bakery 1')).toContainText('12.50 bells');
    await expect(
      page.getByText('1 product you added before logging in is now in your cart.'),
    ).toBeVisible();
    expect(await page.evaluate(() => window.localStorage.getItem('store-cart'))).toBeNull();
  });

  test('a villager changes the quantities and removes a product', async ({ page }) => {
    await signUp(page, '/');
    await addFromProductPage(page, 'T-food-bakery-1', 'Test food-bakery 1', 2);
    await page.getByRole('link', { name: 'Cart: 2 items' }).click();

    const line = lineOf(page, 'Test food-bakery 1');
    await line.getByRole('button', { name: 'One more Test food-bakery 1' }).click();
    await expect(line).toContainText('37.50 bells');
    await expect(page.getByRole('link', { name: 'Cart: 3 items' })).toBeVisible();
    await line.getByRole('button', { name: 'One less Test food-bakery 1' }).click();
    await expect(line).toContainText('25.00 bells');
    await line.getByRole('button', { name: 'Remove Test food-bakery 1 from the cart' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Your cart' })).toBeFocused();
    await expect(
      page.getByRole('status').filter({ hasText: 'Test food-bakery 1 was taken out' }),
    ).toBeVisible();
    await expect(page.getByText('Your cart is empty.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Cart: 0 items' })).toBeVisible();
  });

  test('says when there is not enough stock', async ({ page }) => {
    await signUp(page, '/');
    await addFromProductPage(page, 'T-LOW', 'Test low stock', 3);

    await page.getByRole('button', { name: 'Add Test low stock to the cart' }).click();

    await expect(page.getByRole('alert').filter({ hasText: 'Not enough stock' })).toHaveText(
      'Not enough stock for Test low stock.',
    );
    await expect(page.getByRole('link', { name: 'Cart: 3 items' })).toBeVisible();
  });

  test('redoes the usual cart after a click, and says what was left out', async ({ page }) => {
    await signUp(page);
    await expect(page.getByText('Your cart is empty.')).toBeVisible();

    await page.getByRole('button', { name: 'Redo my usual cart' }).click();

    await expect(lineOf(page, 'Test food-pantry 1')).toBeVisible();
    const result = page.getByRole('status').filter({ hasText: 'of your usual cart was added' });
    await expect(result).toContainText('Test out of stock: out of stock');
  });

  test('empties the cart only after a second question', async ({ page }) => {
    await signUp(page, '/');
    await addFromProductPage(page, 'T-food-bakery-2', 'Test food-bakery 2');
    await page.goto('/cart');

    await page.getByRole('button', { name: 'Empty the cart' }).click();
    await page.getByRole('button', { name: 'No, keep it' }).click();
    await expect(lineOf(page, 'Test food-bakery 2')).toBeVisible();
    await page.getByRole('button', { name: 'Empty the cart' }).click();
    await page.getByRole('button', { name: 'Yes, empty it' }).click();

    await expect(page.getByText('Your cart is empty.')).toBeVisible();
  });

  test('has no accessibility violations, for a visitor and for a villager', async ({ page }) => {
    await page.goto('/cart');
    await expect(page.getByRole('link', { name: 'Log in', exact: true }).first()).toBeVisible();
    const visitor = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
    expect(visitor.violations).toEqual([]);

    await signUp(page, '/');
    await addFromProductPage(page, 'T-LOW', 'Test low stock', 3);
    await page.goto('/cart');
    await page.getByRole('button', { name: 'Redo my usual cart' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'usual cart' })).toBeVisible();
    await page.getByRole('button', { name: 'Empty the cart' }).click();
    const villager = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
    expect(villager.violations).toEqual([]);
  });
});
