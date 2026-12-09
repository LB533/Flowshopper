import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openMenu } from './menu';

// WCAG 2.2 A and AA, plus the AAA contrast rule (CODING.md § Accessibility).
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'wcag2aaa'];

const PASSWORD = 'a-long-test-password';

// A new account for each test: the onboarding is shown after a sign-up (#32).
async function signUp(page: Page, next = '/') {
  await page.goto(`/signup?next=${encodeURIComponent(next)}`);
  await page
    .getByLabel('Email address')
    .fill(`prefs-${Date.now()}-${Math.floor(Math.random() * 1e6)}@nook.test`);
  await page.getByLabel('Secret password').fill(PASSWORD);
  await page.getByLabel('Confirm the password').fill(PASSWORD);
  await page.getByLabel(/I accept the terms/).check();
  await page.getByRole('button', { name: 'Create my passport' }).click();
  await expect(page).toHaveURL(`/welcome?next=${encodeURIComponent(next)}`);
}

async function skipAll(page: Page) {
  for (let step = 0; step < 3; step += 1) {
    await page.getByRole('button', { name: 'Skip' }).click();
  }
}

function question(page: Page, name: string) {
  return page.getByRole('heading', { level: 1, name });
}

test.describe('preferences', () => {
  test('a new villager answers the three questions, then goes on', async ({ page }) => {
    await signUp(page, '/product/T-food-bakery-1');

    await expect(page.getByText('Step 1 of 3')).toBeVisible();
    await page.getByRole('checkbox', { name: 'Milk' }).check();
    await page.getByRole('checkbox', { name: 'Vegan' }).check();
    await page.getByRole('button', { name: 'Continue' }).click();

    // The focus goes to the next question, so a screen reader reads it.
    await expect(question(page, 'Which aisles do you like?')).toBeFocused();
    await page.getByRole('checkbox', { name: /Bakery/ }).check();
    await page.getByRole('button', { name: 'Continue' }).click();

    await expect(question(page, 'What would help you?')).toBeFocused();
    await page.getByRole('checkbox', { name: /I can't see well/ }).check();
    await page.getByRole('button', { name: 'Finish' }).click();

    await expect(page).toHaveURL(/\/product\/T-food-bakery-1(\?from=\w+)?$/);
    await page.goto('/account/preferences');
    await expect(page.getByRole('checkbox', { name: 'Milk' })).toBeChecked();
    await expect(page.getByRole('checkbox', { name: 'Vegan' })).toBeChecked();
    await expect(page.getByRole('checkbox', { name: /Bakery/ })).toBeChecked();
    await expect(page.getByRole('checkbox', { name: /I can't see well/ })).toBeChecked();
  });

  test('asks the two consents at the sign-up, off until said yes (#31)', async ({ page }) => {
    await signUp(page, '/account?tab=settings');
    const personal = page.getByRole('group', { name: 'Suggestions made for you' });
    await expect(personal.getByLabel('No, refuse')).toBeChecked();
    await expect(
      page.getByRole('group', { name: 'Helping us improve the store' }).getByLabel('No, refuse'),
    ).toBeChecked();

    await Promise.all([
      page.waitForResponse((res) => res.url().endsWith('/me/consents') && res.ok()),
      personal.getByLabel('Yes, allow').check(),
    ]);
    await skipAll(page);

    await expect(page).toHaveURL('/account?tab=settings');
    await expect(
      page.getByRole('group', { name: 'Suggestions made for you' }).getByLabel('Yes, allow'),
    ).toBeChecked();
  });

  test('every question can be skipped; nothing is declared', async ({ page }) => {
    await signUp(page, '/cart');

    await skipAll(page);

    await expect(page).toHaveURL('/cart');
    await page.goto('/account/preferences');
    await expect(page.getByRole('heading', { name: 'Your preferences' })).toBeVisible();
    await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(0);
  });

  test('the profile is reached from the round menu and saves the changes', async ({ page }) => {
    await signUp(page);
    await skipAll(page);
    await expect(page).toHaveURL('/');

    // The account is in the round menu of the bars.
    await openMenu(page);
    await page.getByRole('link', { name: 'Your preferences' }).click();
    await page.getByRole('checkbox', { name: 'Peanuts' }).check();
    await page.getByRole('button', { name: 'Save' }).click();

    await expect(
      page.getByRole('status').filter({ hasText: 'Your preferences are saved.' }),
    ).toBeVisible();
    await page.reload();
    await expect(page.getByRole('checkbox', { name: 'Peanuts' })).toBeChecked();
  });

  test('a visitor is asked to log in first', async ({ page }) => {
    await page.goto('/account/preferences');

    await expect(page).toHaveURL('/login?next=%2Faccount%2Fpreferences');
  });

  test('the onboarding and the profile pass axe', async ({ page }) => {
    await signUp(page);
    await expect(question(page, 'Any allergies or a diet?')).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()).violations).toEqual([]);

    await page.goto('/account/preferences');
    await expect(page.getByRole('heading', { name: 'Your preferences' })).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()).violations).toEqual([]);
  });
});
