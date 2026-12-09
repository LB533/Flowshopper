import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { enterPlace } from './menu';

// WCAG 2.2 A and AA, plus the AAA contrast rule (CODING.md § Accessibility).
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'wcag2aaa'];

// The products come from the stand-in site server of e2e/mock-api (fictitious data).
test.describe('catalog in the places of the island', () => {
  test('shows the products of the place with their price', async ({ page }) => {
    await page.goto('/place/market');

    await expect(
      page.getByRole('heading', { level: 2, name: 'Fruits & Vegetables' }),
    ).toBeVisible();
    const card = page.getByRole('article').filter({ hasText: 'Test food-fruits-vegetables 1' });
    await expect(card).toContainText('12.50 bells');
    await expect(card).toContainText('25.00 bells per kg');
    await expect(card).toContainText('Contains: gluten');
  });

  test('pages through a long section, and Leave still goes back to the island', async ({
    page,
  }) => {
    await page.goto('/');
    await enterPlace(page, 'The Pantry House');
    const pantry = page.getByRole('navigation', { name: 'Pages of Pantry' });
    await expect(pantry).toContainText('Products 1 to 12 of 14', { timeout: 5000 });

    await pantry.getByRole('link', { name: 'Next products' }).click();

    await expect(pantry).toContainText('Products 13 to 14 of 14');
    await expect(page).toHaveURL('/place/category-1?section=food-pantry&page=2');
    await page.goBack();
    await expect(page).toHaveURL('/');
  });

  test('keeps the keyboard focus when the link used disappears', async ({ page }) => {
    await page.goto('/place/category-1');
    const pantry = page.getByRole('navigation', { name: 'Pages of Pantry' });

    // Page 2 is the last one: "Next products" is gone, the focus moves to "Previous products".
    await pantry.getByRole('link', { name: 'Next products' }).focus();
    await page.keyboard.press('Enter');
    await expect(pantry).toContainText('Products 13 to 14 of 14');
    await expect(pantry.getByRole('link', { name: 'Previous products' })).toBeFocused();

    // And back on page 1, onto "Next products".
    await page.keyboard.press('Enter');
    await expect(pantry).toContainText('Products 1 to 12 of 14');
    await expect(pantry.getByRole('link', { name: 'Next products' })).toBeFocused();
  });

  test('says when the allergens are not known, and never offers what is out of stock', async ({
    page,
  }) => {
    await page.goto('/place/category-1');

    const unknown = page.getByRole('article').filter({ hasText: 'Test unknown allergens' });
    await expect(unknown).toContainText('Allergens not known');
    const low = page.getByRole('article').filter({ hasText: 'Test low stock' });
    await expect(low).toContainText('3 left');
    const out = page.getByRole('article').filter({ hasText: 'Test out of stock' });
    await expect(out).toContainText('Out of stock');
    await expect(out.getByRole('button')).toHaveCount(0);
  });
});

test.describe('product page', () => {
  test('opens from its card and shows everything about the product', async ({ page }) => {
    await page.goto('/place/category-1');

    await page.getByRole('link', { name: 'Test food-bakery 1' }).click();

    await expect(page).toHaveURL('/product/T-food-bakery-1?from=category');
    await expect(page.getByRole('heading', { level: 1, name: 'Test food-bakery 1' })).toBeVisible();
    await expect(page).toHaveTitle(/Test food-bakery 1/);
    // Scoped to the product: the suggestions under it (#39) show other prices and allergens.
    const product = page.getByRole('article', { name: 'Test food-bakery 1' });
    await expect(product.getByText('Test brand · 500 g · Bakery')).toBeVisible();
    await expect(product.getByText('25.00 bells per kg')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Allergens' })).toHaveText(
      'AllergensContains: gluten',
    );
    await expect(page.getByText('Nutri-Score: B')).toBeVisible();
    await expect(page.getByRole('row', { name: 'Energy 250 kcal' })).toBeVisible();
    await page.getByRole('button', { name: 'Add Test food-bakery 1 to the cart' }).click();
    await page.getByRole('link', { name: 'Back to The Pantry House' }).click();
    await expect(page).toHaveURL('/place/category-1');
  });

  test('never shows unknown allergens as "no allergens"', async ({ page }) => {
    await page.goto('/product/T-UNKNOWN');

    await expect(page.getByText('Allergens not known')).toBeVisible();
    await expect(page.getByText('No allergens')).toHaveCount(0);
    await expect(page.getByText('Nutri-Score: not given')).toBeVisible();
  });

  test('tells how many are left, and offers nothing out of stock', async ({ page }) => {
    await page.goto('/product/T-LOW');
    await expect(page.getByText('3 left', { exact: true })).toBeVisible();

    await page.goto('/product/T-OUT');

    const product = page.getByRole('article', { name: 'Test out of stock' });
    await expect(product.getByText('Out of stock', { exact: true })).toBeVisible();
    // Only the replacements under it (#39) can be added.
    await expect(product.getByRole('button', { name: /to the cart/ })).toHaveCount(0);
  });

  test('says when the product does not exist', async ({ page }) => {
    await page.goto('/product/NOPE');

    await expect(page.getByRole('heading', { level: 1, name: 'Product not found' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to the island', exact: true })).toBeVisible();
  });

  test('says when the site server does not answer, and offers to try again', async ({ page }) => {
    await page.goto('/product/T-DOWN');

    await expect(page.getByRole('status')).toContainText('cannot be shown right now');
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  });

  for (const path of [
    '/place/category-1',
    '/product/T-food-bakery-1',
    '/product/T-UNKNOWN',
    '/product/NOPE',
    '/product/T-DOWN',
  ]) {
    test(`has no accessibility violation on ${path}`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState('networkidle');

      const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();

      expect(results.violations).toEqual([]);
    });
  }
});
