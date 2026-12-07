import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// WCAG 2.2 A and AA, plus the AAA contrast rule (CODING.md § Accessibility).
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'wcag2aaa'];

// Enters a place the way a customer does: the top bar on desktop, the bottom bar on a phone.
async function enterFromMenu(page: Page, name: string) {
  const menu = page.getByRole('navigation', {
    name: /Places of the island|Where do you want to go/,
  });
  await menu.getByRole('button', { name }).click();
}

test.describe('island home page', () => {
  test('shows the island with its places and an empty cart', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1, name: '[STORE NAME]' })).toBeVisible();
    await expect(page.getByRole('img', { name: /Illustrated island of the store/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Enter New arrivals' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Go to The market' })).toBeVisible();
    await expect(page.getByText('Cart: 0 items')).toBeAttached();
  });

  test('enters a house, adds a product, and Back returns to the island', async ({ page }) => {
    await page.goto('/');

    await enterFromMenu(page, 'Category 2');
    const title = page.getByRole('heading', { level: 1, name: 'Category 2' });
    await expect(title).toBeVisible({ timeout: 5000 });
    await expect(title).toBeFocused();
    await expect(page).toHaveURL('/place/category-2');
    await page.getByRole('button', { name: 'Add Test household-cleaning 1 to the cart' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Cart: 1 item' })).toBeAttached();
    await page.goBack();

    await expect(page).toHaveURL('/');
    await expect(page.getByRole('heading', { level: 1, name: '[STORE NAME]' })).toBeVisible();
    await expect(page.getByText('Cart: 1 item')).toBeAttached();
  });

  test('leaves the market with its own button', async ({ page }) => {
    await page.goto('/');

    await enterFromMenu(page, 'The market');
    await expect(page.getByRole('heading', { level: 1, name: 'The market' })).toBeVisible({
      timeout: 5000,
    });
    await page.getByRole('button', { name: 'Back to the island' }).click();

    await expect(page).toHaveURL('/');
    await expect(page.getByRole('heading', { level: 1, name: '[STORE NAME]' })).toBeVisible();
  });

  test('goes to the campfire and back to the island', async ({ page }) => {
    await page.goto('/');

    await enterFromMenu(page, 'Category 3');
    await expect(page.getByRole('heading', { level: 1, name: 'Category 3' })).toBeVisible({
      timeout: 5000,
    });
    await page.getByRole('button', { name: 'Back to the island' }).click();

    await expect(page).toHaveURL('/');
    await expect(page.getByRole('button', { name: 'Go to Category 3' })).toBeFocused();
  });

  test('opens a place from a direct link, without products for Our story', async ({ page }) => {
    await page.goto('/place/our-story');

    await expect(page.getByRole('heading', { level: 1, name: 'Our story' })).toBeVisible();
    await expect(page.getByRole('button', { name: /to the cart/ })).toHaveCount(0);
  });

  test('keeps the cart after a reload', async ({ page }) => {
    await page.goto('/place/new-arrivals');
    await page.getByRole('button', { name: 'Add Test baby 2 to the cart' }).click();

    await page.reload();

    await expect(page.getByRole('status').filter({ hasText: 'Cart: 1 item' })).toBeAttached();
  });

  test('skips the zoom for people who asked for less motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');

    await enterFromMenu(page, 'New arrivals');

    // No 2.6 s camera: the interior is there at once.
    await expect(page.getByRole('heading', { level: 1, name: 'New arrivals' })).toBeVisible({
      timeout: 1000,
    });
  });

  for (const path of ['/', '/place/new-arrivals', '/place/market', '/place/category-3']) {
    test(`has no accessibility violation on ${path}`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState('networkidle');

      const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();

      expect(results.violations).toEqual([]);
    });
  }
});
