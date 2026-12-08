import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openMenu } from './menu';

// WCAG 2.2 A and AA, plus the AAA contrast rule (CODING.md § Accessibility).
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'wcag2aaa'];

const PASSWORD = 'a-long-test-password';
const PRODUCT = '/product/T-food-bakery-1';

// A new villager who answers only the last question of the onboarding (#32), then lands on `next`.
async function signUpWithNeeds(page: Page, needs: RegExp[], next = PRODUCT) {
  await page.goto(`/signup?next=${encodeURIComponent(next)}`);
  await page
    .getByLabel('Email address')
    .fill(`display-${Date.now()}-${Math.floor(Math.random() * 1e6)}@nook.test`);
  await page.getByLabel('Secret password').fill(PASSWORD);
  await page.getByLabel('Confirm the password').fill(PASSWORD);
  await page.getByLabel(/I accept the terms/).check();
  await page.getByRole('button', { name: 'Create my passport' }).click();
  await page.getByRole('button', { name: 'Skip' }).click();
  await page.getByRole('button', { name: 'Skip' }).click();
  for (const need of needs) await page.getByRole('checkbox', { name: need }).check();
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page).toHaveURL(next);
}

/** The base text size of the page and the height of its "Add" button, in px. */
async function measure(page: Page) {
  const fontSize = await page.evaluate(() => getComputedStyle(document.documentElement).fontSize);
  const add = await page
    .getByRole('button', { name: 'Add Test food-bakery 1 to the cart', exact: true })
    .boundingBox();
  return { fontSize, addHeight: add?.height ?? 0 };
}

test.describe('display needs', () => {
  test('Blathers and another villager see the same page, adapted to each', async ({
    page,
    browser,
  }) => {
    // Blathers: "I can't see well" and "I have trouble pressing the buttons".
    await signUpWithNeeds(page, [/I can't see well/, /trouble pressing/]);
    const other = await (await browser.newContext()).newPage();
    await signUpWithNeeds(other, []);

    await expect(page.locator('html')).toHaveAttribute('data-text', 'large');
    await expect(page.locator('html')).toHaveAttribute('data-contrast', 'high');
    const blathers = await measure(page);
    const villager = await measure(other);

    expect(blathers.fontSize).toBe('22.5px');
    expect(villager.fontSize).toBe('18px');
    expect(blathers.addHeight).toBeGreaterThanOrEqual(60);
    expect(villager.addHeight).toBeGreaterThan(43.5); // 2.4444rem: the kit's 44 px, rounded
    expect(villager.addHeight).toBeLessThan(50);
  });

  test('the display changes at once from the profile, and a logout brings the default back', async ({
    page,
  }) => {
    await signUpWithNeeds(page, [], '/account/preferences');
    await expect(page.locator('html')).toHaveAttribute('data-text', 'normal');

    await page.getByRole('checkbox', { name: /I can't see well/ }).check();
    await page.getByRole('button', { name: 'Save' }).click();

    await expect(page.locator('html')).toHaveAttribute('data-text', 'large');
    await page.goto(PRODUCT);
    await openMenu(page);
    await page.getByRole('button', { name: 'Log out' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-text', 'normal');
  });

  test('the profile asks one question per screen when asked to', async ({ page }) => {
    await signUpWithNeeds(page, [/One question per screen/], '/account/preferences');

    await expect(page.getByText('Question 1 of 3')).toBeVisible();
    await expect(page.getByRole('heading', { level: 2 })).toHaveCount(1);
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByRole('heading', { name: 'Which aisles do you like?' })).toBeFocused();
    await page.getByRole('button', { name: 'Back' }).click();
    await page.getByRole('checkbox', { name: 'Sesame' }).check();
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('button', { name: 'Save' }).click();

    await expect(
      page.getByRole('status').filter({ hasText: 'Your preferences are saved.' }),
    ).toBeVisible();
  });

  for (const path of [PRODUCT, '/place/market', '/cart', '/search?q=juices']) {
    test(`has no accessibility violation on ${path} with the stronger contrast`, async ({
      page,
    }) => {
      await signUpWithNeeds(page, [/I can't see well/, /trouble pressing/], path);
      await expect(page.locator('html')).toHaveAttribute('data-contrast', 'high');
      // The panel of a place fades in on a phone: its colours are measured once it is there.
      await page.waitForFunction(() =>
        document.getAnimations().every((animation) => animation.playState !== 'running'),
      );

      const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();

      expect(results.violations).toEqual([]);
    });
  }
});
