import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// WCAG 2.2 A and AA, plus the AAA contrast rule (CODING.md § Accessibility).
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'wcag2aaa'];

// The seed's staff accounts, in the stand-in site server (e2e/mock-api).
const PASSWORD = 'demo-password-1234';
const STAFF = {
  admin: 'nook.admin@nook.test',
  store: 'nook.store@nook.test',
  data: 'nook.data@nook.test',
  analyst: 'nook.analyst@nook.test',
};

async function logIn(page: Page, email: string) {
  await page.goto('/backoffice/login');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL('/backoffice');
}

function menu(page: Page) {
  return page.getByRole('navigation', { name: 'Back-office' });
}

test.describe('back-office', () => {
  test('a visitor is sent to the staff login', async ({ page }) => {
    await page.goto('/backoffice/sales');

    await expect(page).toHaveURL(/\/backoffice\/login/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText("Nook's Island back-office");
  });

  test('a wrong password is refused', async ({ page }) => {
    await page.goto('/backoffice/login');
    await page.getByLabel('Email address').fill(STAFF.admin);
    await page.getByLabel('Password').fill('not-the-password');
    await page.getByRole('button', { name: 'Log in' }).click();

    await expect(
      page
        .getByRole('alert')
        .filter({ hasText: 'This email address and password do not open the back-office.' }),
    ).toBeVisible();
  });

  test('a store manager sees the sales and the stock only', async ({ page }) => {
    await logIn(page, STAFF.store);
    await expect(menu(page).getByRole('link')).toHaveText(['Sales', 'Stock']);

    await menu(page).getByRole('link', { name: 'Sales' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Sales' })).toBeVisible();
    await expect(page.getByText('56.00 bells')).toBeVisible();
    const best = page.getByRole('table', { name: 'Best sellers: units sold and revenue' });
    await expect(best.getByRole('row', { name: /Test food-bakery 1.*12/ })).toBeVisible();

    await menu(page).getByRole('link', { name: 'Stock' }).click();
    await expect(page.getByRole('heading', { name: 'Alerts (2)' })).toBeVisible();
    await expect(page.getByRole('table', { name: 'Products in alert' })).toContainText(
      'Out of stock',
    );

    await page.goto('/backoffice/villagers');
    await expect(page.getByText('This view is not open to your role.')).toBeVisible();
  });

  test('a data steward finds a villager by pseudonym, never by email', async ({ page }) => {
    await logIn(page, STAFF.data);
    await expect(menu(page).getByRole('link')).toHaveText(['Villager data', 'Data flow']);

    await menu(page).getByRole('link', { name: 'Villager data' }).click();
    await page.getByLabel('Pseudonym').fill('7F3A');
    await page.getByRole('button', { name: 'Search' }).click();
    await page.getByRole('link', { name: 'Villager-7F3A9C1B' }).click();

    await expect(page.getByRole('heading', { level: 2, name: 'Villager-7F3A9C1B' })).toBeVisible();
    await expect(page.getByText('vegetarian')).toBeVisible();
    await expect(page.getByRole('table', { name: 'Consent history, newest first' })).toContainText(
      'Given',
    );
    await expect(page.getByText('@')).toHaveCount(1); // the staff member's own email only
  });

  test('a data steward reads the data flow to the AI', async ({ page }) => {
    await logIn(page, STAFF.data);
    await menu(page).getByRole('link', { name: 'Data flow' }).click();

    await expect(
      page.getByRole('table', { name: 'Events for the AI by status' }).getByRole('row', {
        name: 'Sent 1,200',
      }),
    ).toBeVisible();
    await expect(
      page.getByRole('table', { name: 'Latest events that failed or were refused' }),
    ).toContainText('timeout');
    await expect(page.getByText('1 erasure waits for the AI to confirm')).toBeVisible();
  });

  test('a product analyst reads the usage, real or simulated', async ({ page }) => {
    await logIn(page, STAFF.analyst);
    await menu(page).getByRole('link', { name: 'Recommendations and usage' }).click();

    await expect(
      page.getByRole('heading', { name: 'Use of the features, real visits' }),
    ).toBeVisible();
    await page.getByRole('link', { name: 'Traffic simulator' }).click();
    await expect(page).toHaveURL('/backoffice/usage?simulated=true');
    await expect(
      page.getByRole('table', { name: 'Usage events per feature, the traffic simulator' }),
    ).toContainText('610');
  });

  test('an administrator sees every view, and logs out', async ({ page }) => {
    await logIn(page, STAFF.admin);
    await expect(menu(page).getByRole('link')).toHaveText([
      'Sales',
      'Stock',
      'Villager data',
      'Data flow',
      'Recommendations and usage',
    ]);

    await page.getByRole('button', { name: 'Log out' }).click();
    await expect(page).toHaveURL('/backoffice/login');
    await page.goto('/backoffice/stock');
    await expect(page).toHaveURL(/\/backoffice\/login/);
  });

  for (const path of [
    '/backoffice/login',
    '/backoffice',
    '/backoffice/sales',
    '/backoffice/stock',
    '/backoffice/villagers?q=7F3A&pseudonym=Villager-7F3A9C1B',
    '/backoffice/flow',
    '/backoffice/usage',
  ]) {
    test(`has no accessibility violation on ${path}`, async ({ page }) => {
      if (path !== '/backoffice/login') await logIn(page, STAFF.admin);
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

      const scan = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
      expect(scan.violations).toEqual([]);
    });
  }
});
