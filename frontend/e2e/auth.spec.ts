import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openMenu } from './menu';

// WCAG 2.2 A and AA, plus the AAA contrast rule (CODING.md § Accessibility).
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'wcag2aaa'];

// The demo account of the stand-in site server (e2e/mock-api), fictitious.
const DEMO_EMAIL = 'v-0001@nook.test';
const DEMO_PASSWORD = 'demo-password-1234';

const LOG_IN = 'Set off to my island';
const SIGN_UP = 'Create my passport';

async function logIn(page: Page, email: string, password: string) {
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Secret password').fill(password);
  await page.getByRole('button', { name: LOG_IN }).click();
}

// The sign-up form also asks for the password twice and for the terms.
async function signUp(page: Page, email: string, password: string) {
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Secret password').fill(password);
  await page.getByLabel('Confirm the password').fill(password);
  await page.getByLabel(/I accept the terms/).check();
  await page.getByRole('button', { name: SIGN_UP }).click();
}

// A new email for each sign-up: the tests of the 4 screen sizes run at the same time.
function newEmail(): string {
  return `new-${Date.now()}-${Math.floor(Math.random() * 1e6)}@nook.test`;
}

test.describe('login and sign-up', () => {
  test('a villager logs in from a place, comes back to it, then logs out', async ({ page }) => {
    await page.goto('/product/T-food-bakery-1');

    await openMenu(page);
    await page.getByRole('link', { name: 'Log in' }).click();
    await expect(page).toHaveURL('/login?next=%2Fproduct%2FT-food-bakery-1');
    await logIn(page, DEMO_EMAIL, DEMO_PASSWORD);

    await expect(page).toHaveURL(/\/product\/T-food-bakery-1(\?from=\w+)?$/);
    await openMenu(page);
    await expect(page.getByText(DEMO_EMAIL)).toBeVisible();

    await page.getByRole('button', { name: 'Log out' }).click();

    // The focus is not lost: it goes to "Log in", which replaces the account in the menu.
    await expect(page.getByRole('link', { name: 'Log in' })).toBeFocused();
    await expect(
      page.getByRole('status').filter({ hasText: 'You are logged out.' }),
    ).toBeAttached();
  });

  test('the menu of the island knows who is logged in', async ({ page }) => {
    await page.goto('/login');
    await logIn(page, DEMO_EMAIL, DEMO_PASSWORD);

    await expect(page).toHaveURL('/');
    await openMenu(page);
    await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Log in' })).toHaveCount(0);
  });

  test('says once that the email or the password is wrong', async ({ page }) => {
    await page.goto('/login');

    await logIn(page, DEMO_EMAIL, 'not-the-password');

    // Filtered by its text: Next.js has its own empty alert, its route announcer.
    await expect(
      page.getByRole('alert').filter({ hasText: 'Email or password incorrect' }),
    ).toHaveText('Email or password incorrect');
    // The fields keep what was typed.
    await expect(page.getByLabel('Email address')).toHaveValue(DEMO_EMAIL);
  });

  test('shows a wrong field under it and puts the focus there', async ({ page }) => {
    await page.goto('/signup');

    await signUp(page, newEmail(), 'too short');

    const password = page.getByLabel('Secret password');
    await expect(password).toBeFocused();
    // The strength, the rule and the error are read with the field.
    await expect(password).toHaveAccessibleDescription(
      /Weak password.*At least 12 characters.*The password must be at least 12 characters/,
    );
  });

  test('checks the confirmation and the terms before sending', async ({ page }) => {
    await page.goto('/signup');
    await page.getByLabel('Email address').fill(newEmail());
    await page.getByLabel('Secret password').fill('a-long-enough-password');
    await page.getByLabel('Confirm the password').fill('another-password');

    await page.getByRole('button', { name: SIGN_UP }).click();

    await expect(page.getByLabel('Confirm the password')).toBeFocused();
    await expect(
      page.getByRole('alert').filter({ hasText: 'The two passwords are not the same' }),
    ).toBeVisible();
    await expect(
      page.getByRole('alert').filter({ hasText: 'Accept the terms to create your account' }),
    ).toBeVisible();
  });

  test('shows the password when asked', async ({ page }) => {
    await page.goto('/login');
    const password = page.getByLabel('Secret password');
    await expect(password).toHaveAttribute('type', 'password');

    await page.getByRole('button', { name: 'Show the password' }).click();

    await expect(password).toHaveAttribute('type', 'text');
    await expect(page.getByRole('button', { name: 'Show the password' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  test('the two pages link to each other and keep the page to go back to', async ({ page }) => {
    await page.goto('/login?next=/product/T-OUT');
    const tabs = page.getByRole('navigation', { name: 'Log in or sign up' });
    await expect(tabs.getByRole('link', { name: 'Log in' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    // The tabs read the URL on the server and stream in after the page's shell: wait for them.
    const signUpTab = tabs.getByRole('link', { name: 'Sign up' });
    await expect(signUpTab).toHaveAttribute('href', '/signup?next=%2Fproduct%2FT-OUT');
    await signUpTab.click();

    await expect(page).toHaveURL('/signup?next=%2Fproduct%2FT-OUT');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('New plane ticket');
  });

  test('says when the email already has an account', async ({ page }) => {
    await page.goto('/signup');

    await signUp(page, DEMO_EMAIL, 'a-long-enough-password');

    await expect(page.getByLabel('Email address')).toBeFocused();
    await expect(
      page.getByRole('alert').filter({ hasText: 'An account already exists with this email' }),
    ).toBeVisible();
  });

  test('a new villager signs up and is logged in at once', async ({ page }) => {
    await page.goto('/signup');

    await signUp(page, newEmail(), 'a-long-enough-password');

    // First the preferences onboarding (#32, e2e/preferences.spec.ts), skipped here.
    await expect(page).toHaveURL('/welcome?next=%2F');
    for (let step = 0; step < 3; step += 1) {
      await page.getByRole('button', { name: 'Skip' }).click();
    }
    await expect(page).toHaveURL('/');
    await openMenu(page);
    await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
  });

  test('the browser renews the session itself, at most once an hour', async ({ page, context }) => {
    // The store's server reads the account without renewing it (issue #117): the new cookie must
    // come to the browser from its own request.
    const renewals: string[] = [];
    page.on('request', (request) => {
      if (request.url().endsWith('/auth/renew')) renewals.push(request.method());
    });
    const renewed = page.waitForResponse((response) => response.url().endsWith('/auth/renew'));
    await page.goto('/signup');
    await signUp(page, newEmail(), 'a-long-test-password');

    expect((await renewed).status()).toBe(200);
    // The stand-in site server gives the renewed cookie a 30-day expiry; the login's has none.
    const session = (await context.cookies()).find((cookie) => cookie.name === 'fs_store');
    expect(session?.expires).toBeGreaterThan(Date.now() / 1000 + 29 * 24 * 60 * 60);

    // The onboarding (#32) has no account menu: skipped, then the island is read again.
    for (let step = 0; step < 3; step += 1) {
      await page.getByRole('button', { name: 'Skip' }).click();
    }
    await expect(page).toHaveURL('/');
    // Once the menu opens, the page is hydrated and its effects have run.
    await page.reload();
    await openMenu(page);
    await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
    expect(renewals).toEqual(['POST']);
  });

  test('says when the store cannot reach its server', async ({ page }) => {
    await page.goto('/login');

    await logIn(page, 'down@nook.test', 'any-password');

    await expect(
      page.getByRole('alert').filter({ hasText: 'cannot reach its server' }),
    ).toBeVisible();
  });

  test('a logged-in villager is not shown the login form again', async ({ page }) => {
    await page.goto('/login');
    await logIn(page, DEMO_EMAIL, DEMO_PASSWORD);
    await expect(page).toHaveURL('/');

    await page.goto('/login?next=/product/T-OUT');

    await expect(page).toHaveURL(/\/product\/T-OUT(\?from=\w+)?$/);
  });

  test('never sends the villager to another site after logging in', async ({ page }) => {
    await page.goto('/login?next=//evil.test');

    await logIn(page, DEMO_EMAIL, DEMO_PASSWORD);

    await expect(page).toHaveURL('/');
  });

  for (const path of ['/login', '/signup']) {
    test(`has no accessibility violation on ${path}`, async ({ page }) => {
      await page.goto(path);
      // With the errors shown too: they must keep their contrast and their links.
      await page.getByRole('button', { name: new RegExp(`${LOG_IN}|${SIGN_UP}`) }).click();
      await expect(page.getByLabel('Email address')).toBeFocused();

      const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();

      expect(results.violations).toEqual([]);
    });
  }

  test('has no accessibility violation with the menu open', async ({ page }) => {
    await page.goto('/login');
    await logIn(page, DEMO_EMAIL, DEMO_PASSWORD);
    await expect(page).toHaveURL('/');
    await page.goto('/product/T-food-bakery-1');
    await openMenu(page);

    const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();

    expect(results.violations).toEqual([]);
  });
});
