import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// Side by side comparison of 2 or 3 products (#30), chosen with "Compare" on their cards. It
// works without the recommendations and without an account.

// WCAG 2.2 A and AA, plus the AAA contrast rule (CODING.md § Accessibility).
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'wcag2aaa'];

test.describe('comparison', () => {
  test('a visitor chooses two products, compares them, then takes one out', async ({ page }) => {
    await page.goto('/place/category-1');

    await page.getByRole('button', { name: 'Compare Test food-bakery 1' }).click();
    await expect(page.getByRole('button', { name: 'Compare Test food-bakery 1' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByText('One product chosen.')).toBeVisible();
    await page.getByRole('button', { name: 'Compare Test food-bakery 2' }).click();
    await page.getByRole('link', { name: 'Compare the 2 products chosen' }).click();

    await expect(page).toHaveURL('/compare?ids=T-food-bakery-1,T-food-bakery-2');
    const table = page.getByRole('table', { name: '2 products side by side' });
    await expect(table.getByRole('columnheader')).toHaveCount(2);
    await expect(table.getByRole('rowheader', { name: 'Price per unit' })).toBeVisible();
    await expect(table.getByRole('row', { name: /^Allergens/ })).toContainText('Contains: gluten');

    await page
      .getByRole('button', { name: 'Remove Test food-bakery 2 from the comparison' })
      .click();

    await expect(page).toHaveURL('/compare?ids=T-food-bakery-1');
    await expect(page.getByText('Choose two or three products')).toBeVisible();
  });

  test('a fourth product is refused, and says why', async ({ page }) => {
    await page.goto('/place/category-1');
    for (const name of ['Test food-bakery 1', 'Test food-bakery 2', 'Test unknown allergens']) {
      await page.getByRole('button', { name: `Compare ${name}` }).click();
    }

    await page.getByRole('button', { name: 'Compare Test low stock' }).click();

    await expect(page.getByText('You can compare 3 products at most.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Compare Test low stock' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await expect(page.getByRole('link', { name: 'Compare the 3 products chosen' })).toBeVisible();
  });

  test('has no accessibility violation on the comparison', async ({ page }) => {
    await page.goto('/compare?ids=T-food-bakery-1,T-food-bakery-2,T-UNKNOWN');
    await expect(page.getByRole('table')).toBeVisible();

    const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();

    expect(results.violations).toEqual([]);
  });
});
