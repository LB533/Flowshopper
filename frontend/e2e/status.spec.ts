import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// WCAG 2.2 A and AA, plus the AAA contrast rule (CODING.md § Accessibility).
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'wcag2aaa'];

test.describe('status page', () => {
  test('shows the site server status', async ({ page }) => {
    await page.goto('/status');

    await expect(page.getByRole('heading', { level: 1, name: 'Store status' })).toBeVisible();
    await expect(page.getByRole('status')).toContainText('Site server:');
  });

  test('lets keyboard users skip to the content', async ({ page }) => {
    await page.goto('/status');

    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
    await page.keyboard.press('Enter');

    await expect(page.locator('#main')).toBeFocused();
  });

  test('has no accessibility violation', async ({ page }) => {
    await page.goto('/status');

    const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();

    expect(results.violations).toEqual([]);
  });
});
