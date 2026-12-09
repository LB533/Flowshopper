import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openMenu } from './menu';

// Suggestions in the store (#39): the "For you" page, the "Don't forget…" card on the island and
// the lists under a product. The stand-in site server (e2e/mock-api/server.mjs) gives the demo
// account a history, a new account none, and has an account whose AI is down and one whose site
// server fails.

// WCAG 2.2 A and AA, plus the AAA contrast rule (CODING.md § Accessibility).
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'wcag2aaa'];

const DEMO_EMAIL = 'v-0001@nook.test';
const RECO_DOWN_EMAIL = 'reco-down@nook.test';
const RECO_BROKEN_EMAIL = 'reco-broken@nook.test';
const PASSWORD = 'demo-password-1234';

// Logs in from the login page, then comes back to `next`.
async function logIn(page: Page, email: string, next: string) {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Secret password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Set off to my island' }).click();
  await expect(page).toHaveURL(next);
}

// A new account, with the preferences onboarding skipped: no history, nothing declared.
async function signUp(page: Page, next: string) {
  const email = `reco-${Date.now()}-${Math.floor(Math.random() * 1e6)}@nook.test`;
  await page.goto(`/signup?next=${encodeURIComponent(next)}`);
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Secret password').fill('a-long-test-password');
  await page.getByLabel('Confirm the password').fill('a-long-test-password');
  await page.getByLabel(/I accept the terms/).check();
  await page.getByRole('button', { name: 'Create my passport' }).click();
  await expect(page).toHaveURL(/^[^?]*\/welcome\?next=/);
  for (let step = 0; step < 3; step += 1) {
    await page.getByRole('button', { name: 'Skip' }).click();
  }
  await expect(page).toHaveURL(next);
}

function shelf(page: Page, title: string) {
  return page.getByRole('region', { name: title });
}

// The card of one product in a list, found by its name link.
function cardOf(page: Page, list: string, name: string) {
  return shelf(page, list)
    .getByRole('listitem')
    .filter({ has: page.getByRole('link', { name, exact: true }) });
}

test.describe('suggestions', () => {
  test('a visitor gets the popular products and an invitation to log in', async ({ page }) => {
    await page.goto('/for-you');

    await expect(page.getByRole('heading', { level: 1, name: 'For you' })).toBeVisible();
    await expect(shelf(page, 'Popular on the island')).toContainText(
      /Bought \d+ times on the island in the last 30 days/,
    );
    await expect(shelf(page, 'Your usual products')).toHaveCount(0);
    await expect(shelf(page, 'Picked for you')).toHaveCount(0);
    await expect(
      page.getByRole('link', { name: 'Log in for suggestions from your own orders' }),
    ).toHaveAttribute('href', '/login?next=%2Ffor-you');
  });

  test('a villager with orders gets their lists, with the reason of each product', async ({
    page,
  }) => {
    await logIn(page, DEMO_EMAIL, '/for-you');

    await expect(cardOf(page, 'Your usual products', 'Test food-dairy-eggs 1')).toContainText(
      'In 3 of your last 4 orders',
    );
    await expect(cardOf(page, 'Picked for you', 'Test food-snacks-sweets 1')).toContainText(
      'Villagers who buy Test food-pantry 5 also buy this',
    );
    await expect(shelf(page, 'Popular on the island')).toBeVisible();
    // A villager with orders does not need the products to get started.
    await expect(shelf(page, 'To get you started')).toHaveCount(0);

    const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
    expect(results.violations).toEqual([]);
  });

  test('"Add" puts the product in the cart and says which list it came from', async ({ page }) => {
    await logIn(page, DEMO_EMAIL, '/for-you');
    const card = cardOf(page, 'Picked for you', 'Test food-snacks-sweets 2');

    const put = page.waitForRequest(
      (request) => request.method() === 'PUT' && request.url().includes('/cart/items/'),
    );
    await card.getByRole('button', { name: 'Add Test food-snacks-sweets 2 to the cart' }).click();

    const request = await put;
    expect(request.url()).toContain('/cart/items/T-food-snacks-sweets-2');
    expect(request.postDataJSON()).toMatchObject({ addedFrom: 'FOR_YOU' });
  });

  test('"Not interested" hides the product, tells the site server, and stays', async ({ page }) => {
    await logIn(page, DEMO_EMAIL, '/for-you');
    const card = cardOf(page, 'Picked for you', 'Test food-snacks-sweets 1');
    await expect(card).toBeVisible();

    const reactions = page.waitForRequest(
      (request) =>
        request.method() === 'POST' &&
        request.url().endsWith('/recommendations/reactions') &&
        JSON.stringify(request.postDataJSON()).includes('reco_dismissed'),
    );
    await card.getByRole('button', { name: 'Not interested in Test food-snacks-sweets 1' }).click();

    await expect(card).toHaveCount(0);
    // The focus goes to the list's title, not to the top of the page.
    await expect(page.getByRole('heading', { name: 'Picked for you' })).toBeFocused();
    expect((await reactions).postDataJSON()).toMatchObject({
      reactions: expect.arrayContaining([
        {
          type: 'reco_dismissed',
          payload: { type: 'FOR_YOU', productId: 'T-food-snacks-sweets-1' },
        },
      ]),
    });

    await page.reload();
    await expect(cardOf(page, 'Picked for you', 'Test food-snacks-sweets 2')).toBeVisible();
    await expect(cardOf(page, 'Picked for you', 'Test food-snacks-sweets 1')).toHaveCount(0);
  });

  test('a new villager gets products to get started instead of personal lists', async ({
    page,
  }) => {
    await signUp(page, '/for-you');

    await expect(cardOf(page, 'To get you started', 'Test food-fruits-vegetables 1')).toBeVisible();
    await expect(shelf(page, 'Your usual products')).toHaveCount(0);
    await expect(shelf(page, 'Picked for you')).toHaveCount(0);
  });

  test('when the AI is down, the store shows its best sellers, without reasons', async ({
    page,
  }) => {
    await logIn(page, RECO_DOWN_EMAIL, '/for-you');

    const popular = shelf(page, 'Popular on the island');
    await expect(
      popular.getByRole('link', { name: 'Test food-pantry 1', exact: true }),
    ).toBeVisible();
    await expect(popular).not.toContainText('Bought');
    await expect(shelf(page, 'Your usual products')).toHaveCount(0);
  });

  test('when the site server fails, the lists are simply not there', async ({ page }) => {
    await logIn(page, RECO_BROKEN_EMAIL, '/for-you');

    await expect(
      page.getByText('No suggestion right now. Come back a little later.'),
    ).toBeVisible();
    // No error message either: a missing list is never an error on the page.
    await expect(page.getByRole('main')).not.toContainText(/trouble|cannot/);
  });

  test('"Don’t forget…" on the island adds nothing without a click, and closes', async ({
    page,
  }) => {
    const puts: string[] = [];
    page.on('request', (request) => {
      if (request.method() === 'PUT' && request.url().includes('/cart/items/')) {
        puts.push(request.url());
      }
    });
    await logIn(page, DEMO_EMAIL, '/');

    const card = page.getByRole('region', { name: 'Don’t forget…' });
    // On a phone it opens folded, so that it does not hide the island: a tap unfolds it.
    const unfold = card.getByRole('button', { name: 'Don’t forget… (3)' });
    if (await unfold.isVisible()) {
      await expect(card.getByRole('listitem')).toHaveCount(0);
      await expect(async () => {
        if ((await unfold.getAttribute('aria-expanded')) === 'false') await unfold.click();
        await expect(unfold).toHaveAttribute('aria-expanded', 'true', { timeout: 3000 });
      }).toPass();
    }
    await expect(card).toContainText('You bought it in your last 3 orders');
    await expect(card.getByRole('listitem')).toHaveCount(3);
    expect(puts).toEqual([]);

    await card.getByRole('button', { name: 'Add all 3' }).click();
    await expect(card.getByRole('status')).toHaveText('All added to your cart.');
    expect(puts).toHaveLength(3);

    await card.getByRole('button', { name: 'Close “Don’t forget”' }).click();
    await expect(card).toHaveCount(0);
    // Closed for the rest of the visit.
    await page.reload();
    await expect(page.getByRole('button', { name: 'Menu', exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Don’t forget…' })).toHaveCount(0);
  });

  test('a visitor has no "Don’t forget…" card', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Menu', exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Don’t forget…' })).toHaveCount(0);
  });

  test('the round menu leads to the "For you" page', async ({ page }) => {
    await page.goto('/cart');
    await openMenu(page);
    await page.getByRole('link', { name: 'For you' }).first().click();
    await expect(page).toHaveURL('/for-you');
  });

  test('a product shows similar products', async ({ page }) => {
    await page.goto('/product/T-food-bakery-1');

    const similar = shelf(page, 'You might also like…');
    await expect(similar).toContainText('Same shelf, Nutri-Score B, like this product');
    await expect(
      similar.getByRole('link', { name: 'Test food-bakery 1', exact: true }),
    ).toHaveCount(0);
    await expect(shelf(page, 'Replace with…')).toHaveCount(0);
  });

  test('a product out of stock shows what can replace it', async ({ page }) => {
    await page.goto('/product/T-OUT');

    await expect(shelf(page, 'Replace with…')).toContainText(
      'Same shelf, Nutri-Score B, like this product',
    );
    await expect(shelf(page, 'You might also like…')).toHaveCount(0);

    const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
    expect(results.violations).toEqual([]);
  });
});
