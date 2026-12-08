import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openMenu } from './menu';

// WCAG 2.2 A and AA, plus the AAA contrast rule (CODING.md § Accessibility).
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'wcag2aaa'];

// The demo account of the stand-in site server (e2e/mock-api): arrived on 18 July 2026, two paid
// orders of 3 and 1 items, and one waiting for the payment.
const DEMO_EMAIL = 'v-0001@nook.test';
const DEMO_PASSWORD = 'demo-password-1234';

/** Logs in from the login page, which then comes back to `next`. */
async function logIn(page: Page, next: string) {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel('Email address').fill(DEMO_EMAIL);
  await page.getByLabel('Secret password').fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Set off to my island' }).click();
  await expect(page).toHaveURL(next);
}

function tabs(page: Page) {
  return page.getByRole('navigation', { name: 'Your account' });
}

test.describe('profile', () => {
  test('a visitor is asked to log in first, and comes back to the same tab', async ({ page }) => {
    await page.goto('/account?tab=orders');

    await expect(page).toHaveURL('/login?next=%2Faccount%3Ftab%3Dorders');
  });

  test('shows the passport, the figures and the logbook of the villager', async ({ page }) => {
    await logIn(page, '/account');

    await expect(page.getByRole('heading', { level: 1, name: 'Your passport' })).toBeVisible();
    await expect(page.getByText(DEMO_EMAIL)).toBeVisible();
    await expect(page.getByText('On the island since 18 July 2026')).toBeVisible();
    // Only the paid orders count.
    const figures = page.getByRole('region', { name: 'Your island life' });
    await expect(figures.getByRole('listitem')).toContainText([
      /days on the island/,
      '2paid orders',
      '4items bought',
    ]);
    const log = page.getByRole('region', { name: 'Logbook' }).getByRole('listitem');
    await expect(log).toHaveCount(4);
    await expect(log.first()).toContainText('Order · Waiting for the payment');
    await expect(log.last()).toContainText('Arrived on the island');
    await expect(tabs(page).getByRole('link', { name: 'Overview & passport' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  test('lists the orders, and sums up the preferences', async ({ page }) => {
    await logIn(page, '/account');

    await tabs(page).getByRole('link', { name: 'Your orders' }).click();
    await expect(page).toHaveURL('/account?tab=orders');
    const orders = page.getByRole('region', { name: 'Your orders' }).getByRole('listitem');
    await expect(orders).toHaveCount(3);
    await expect(orders.nth(1)).toContainText('20 November 2026');
    await expect(orders.nth(1)).toContainText('3 items, 11.50 bells');
    await expect(orders.nth(1)).toContainText('Paid');

    await tabs(page).getByRole('link', { name: 'Settings' }).click();
    await expect(page).toHaveURL('/account?tab=settings');
    await page.getByRole('link', { name: 'Change your preferences' }).click();
    await expect(page).toHaveURL('/account/preferences');
  });

  test('is reached from the round menu', async ({ page }) => {
    await logIn(page, '/');

    await openMenu(page);
    await page.getByRole('link', { name: 'Your account' }).click();

    await expect(page).toHaveURL('/account');
    await expect(page.getByRole('heading', { level: 1, name: 'Your passport' })).toBeVisible();
  });

  test('a new villager has no order yet', async ({ page }) => {
    await page.goto('/signup?next=%2Faccount%3Ftab%3Dorders');
    await page.getByLabel('Email address').fill(`profile-${Date.now()}-${Math.random()}@nook.test`);
    await page.getByLabel('Secret password').fill('a-long-test-password');
    await page.getByLabel('Confirm the password').fill('a-long-test-password');
    await page.getByLabel(/I accept the terms/).check();
    await page.getByRole('button', { name: 'Create my passport' }).click();
    // The preferences onboarding comes first (#32), skipped here.
    for (let step = 0; step < 3; step += 1) {
      await page.getByRole('button', { name: 'Skip' }).click();
    }

    await expect(page).toHaveURL('/account?tab=orders');
    await expect(page.getByText('You have no order yet.')).toBeVisible();
  });

  for (const path of ['/account', '/account?tab=orders', '/account?tab=settings']) {
    test(`has no accessibility violation on ${path}`, async ({ page }) => {
      await logIn(page, path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

      const scan = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
      expect(scan.violations).toEqual([]);
    });
  }
});
