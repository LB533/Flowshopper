import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openMenu } from './menu';

// WCAG 2.2 A and AA, plus the AAA contrast rule (CODING.md § Accessibility).
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'wcag2aaa'];

// The two drinks of the stand-in site server (e2e/mock-api): 3.00 bells, vegan, no allergens;
// 4.50 bells, vegan, with sulphites.
const DRINK_1 = 'Test beverages-juices-smoothies 1';
const DRINK_2 = 'Test beverages-juices-smoothies 2';

// On a phone the filters are folded under a button; on a wider screen they are always shown.
// The button works once the page is hydrated: until the panel says it is open, try again. Each
// try waits long enough for a click made during hydration, which React plays again, so a new
// click never closes what that one opened.
async function openFilters(page: Page, press?: () => Promise<void>) {
  const toggle = page.getByRole('button', { name: /^Filters and sort/ });
  // The filters stream with the results: wait for them, folded or not.
  await expect(toggle.or(page.getByRole('button', { name: 'Show results' })).first()).toBeVisible();
  if (!(await toggle.isVisible())) return;
  await expect(async () => {
    if ((await toggle.getAttribute('aria-expanded')) === 'false') {
      await (press ? press() : toggle.click());
    }
    await expect(toggle).toHaveAttribute('aria-expanded', 'true', { timeout: 3000 });
  }).toPass();
}

function results(page: Page) {
  return page.getByRole('region', { name: /product/ }).getByRole('article');
}

test.describe('search', () => {
  test('finds a product from the menu of the island', async ({ page }) => {
    await page.goto('/');

    await openMenu(page);
    const box = page.getByRole('searchbox', { name: 'Search the store' });
    await box.fill('juices');
    await box.press('Enter');

    await expect(page).toHaveURL('/search?q=juices');
    await expect(page.getByRole('heading', { name: '2 products for “juices”' })).toBeVisible();
    await expect(results(page)).toHaveCount(2);
  });

  test('tells the site server about the search and the product opened from it', async ({
    page,
  }) => {
    // Kept only with the PERSONALIZATION consent: the site server decides, the browser sends.
    const sent = (type: string) =>
      page.waitForRequest(
        (request) =>
          request.method() === 'POST' &&
          request.url().endsWith('/recommendations/reactions') &&
          JSON.stringify(request.postDataJSON()).includes(type),
      );
    const search = sent('search_performed');
    await page.goto('/search?q=juices');
    expect((await search).postDataJSON()).toMatchObject({
      reactions: expect.arrayContaining([
        { type: 'search_performed', payload: { query: 'juices', resultCount: 2 } },
      ]),
    });

    const view = sent('product_viewed');
    await page.getByRole('link', { name: DRINK_1 }).click();
    await expect(page).toHaveURL('/product/T-beverages-juices-smoothies-1?from=search');
    expect((await view).postDataJSON()).toMatchObject({
      // Sent with the suggestions shown under the product: the reactions of one moment go together.
      reactions: expect.arrayContaining([
        {
          type: 'product_viewed',
          payload: { productId: 'T-beverages-juices-smoothies-1', source: 'search' },
        },
      ]),
    });
  });

  test('leaves out an allergen, and Back comes back to the search before', async ({ page }) => {
    await page.goto('/search?q=juices');
    await openFilters(page);

    await page.getByRole('checkbox', { name: 'Sulphites' }).check();
    await page.getByRole('button', { name: 'Show results' }).click();

    await expect(page).toHaveURL('/search?q=juices&withoutAllergens=sulphites');
    await expect(page.getByRole('heading', { name: '1 product for “juices”' })).toBeVisible();
    await expect(results(page)).toHaveText([new RegExp(DRINK_1)]);

    await page.goBack();
    await expect(page.getByRole('heading', { name: '2 products for “juices”' })).toBeVisible();
    await openFilters(page);
    await expect(page.getByRole('checkbox', { name: 'Sulphites' })).not.toBeChecked();
  });

  test('a product whose allergens are not known is left out too', async ({ page }) => {
    await page.goto('/search?q=unknown');
    await expect(page.getByRole('heading', { name: '1 product for “unknown”' })).toBeVisible();

    await page.goto('/search?q=unknown&withoutAllergens=sulphites');

    await expect(page.getByRole('heading', { name: 'No product for “unknown”' })).toBeVisible();
    await expect(page.getByText('Try other words, or fewer filters.')).toBeVisible();
    await openFilters(page);
    await page.getByRole('link', { name: 'Clear the filters' }).click();
    await expect(page).toHaveURL('/search?q=unknown');
  });

  test('sorts and filters with the keyboard only', async ({ page }) => {
    await page.goto('/search?q=juices');
    await openFilters(page, async () => {
      await page.getByRole('button', { name: /^Filters and sort/ }).focus();
      await page.keyboard.press('Enter');
    });

    await page.getByLabel('Sort by').focus();
    await page.getByLabel('Sort by').selectOption('-price');
    await page.getByRole('checkbox', { name: 'Vegan' }).focus();
    await page.keyboard.press('Space');
    await page.getByRole('button', { name: 'Show results' }).focus();
    await page.keyboard.press('Enter');

    await expect(page).toHaveURL('/search?q=juices&labels=vegan&sort=-price');
    await expect(results(page).first()).toContainText(DRINK_2);
    await expect(results(page).first()).toContainText('4.50 bells');
    // The focus stays where it was: nothing moved under the keyboard.
    await expect(page.getByRole('button', { name: 'Show results' })).toBeFocused();
  });

  test('goes from page to page, and the focus goes to the results', async ({ page }) => {
    await page.goto('/search?q=test');
    await expect(page.getByRole('heading', { name: '36 products for “test”' })).toBeVisible();
    await expect(page.getByText('Products 1 to 24 of 36')).toBeVisible();

    await page.getByRole('link', { name: 'Next page' }).click();

    await expect(page).toHaveURL('/search?q=test&page=2');
    await expect(page.getByText('Products 25 to 36 of 36')).toBeVisible();
    await expect(page.getByRole('heading', { name: '36 products for “test”' })).toBeFocused();
    await expect(page.getByRole('link', { name: 'Next page' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Previous page' })).toBeVisible();
  });

  test('asks what to look for when nothing is asked yet', async ({ page }) => {
    await page.goto('/search');

    await expect(page.getByRole('searchbox', { name: 'What are you looking for?' })).toBeFocused();
    await expect(page.getByText('Type the name of a product, a brand or a category')).toBeVisible();
  });

  test('searches from the menu of a product page', async ({ page }) => {
    await page.goto('/product/T-food-bakery-1');
    await openMenu(page);

    const box = page.getByRole('searchbox', { name: 'Search the store' });
    await box.fill('low stock');
    await box.press('Enter');

    await expect(page).toHaveURL('/search?q=low+stock');
    await expect(results(page)).toHaveText([/Test low stock/]);
  });

  for (const path of ['/search', '/search?q=juices&withoutAllergens=sulphites&sort=price']) {
    test(`has no accessibility violation on ${path}`, async ({ page }) => {
      await page.goto(path);
      await openFilters(page);

      const scan = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
      expect(scan.violations).toEqual([]);
    });
  }
});
