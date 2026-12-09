import { expect, test, type Page } from '@playwright/test';

// The accessibility audit of the store (#51), the checks every page shares: the skip link, the
// landmarks and headings, a visible keyboard focus, and the reflow (WCAG 2.2 AA: 1.4.10, 2.4.1,
// 2.4.7, 1.3.1). axe runs in each page's own spec; docs/ACCESSIBILITY.md has the audit table.

const PASSWORD = 'a-long-test-password';

const VISITOR_PAGES = [
  '/',
  '/place/market',
  '/place/our-story',
  '/product/T-food-bakery-1',
  '/search?q=juices',
  '/cart',
  '/login',
  '/signup',
  '/status',
  '/privacy',
  '/guide',
  '/compare?ids=T-food-bakery-1,T-food-bakery-2,T-food-bakery-3',
];
const VILLAGER_PAGES = ['/welcome', '/account', '/account/preferences'];

/** A new villager, logged in, who skips the onboarding. */
async function signUp(page: Page) {
  await page.goto('/signup?next=%2Fcart');
  await page
    .getByLabel('Email address')
    .fill(`audit-${Date.now()}-${Math.floor(Math.random() * 1e6)}@nook.test`);
  await page.getByLabel('Secret password').fill(PASSWORD);
  await page.getByLabel('Confirm the password').fill(PASSWORD);
  await page.getByLabel(/I accept the terms/).check();
  await page.getByRole('button', { name: 'Create my passport' }).click();
  await expect(page).toHaveURL(/\/welcome/);
}

async function open(page: Page, path: string) {
  if (VILLAGER_PAGES.includes(path)) await signUp(page);
  await page.goto(path);
  await page.waitForLoadState('networkidle');
}

/** The heading levels of the page, in the order of the page, hidden ones left out. */
function headingLevels(page: Page): Promise<number[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')]
      .filter((h) => h.getClientRects().length > 0 && !h.closest('[aria-hidden="true"]'))
      .map((h) => Number(h.tagName[1])),
  );
}

/**
 * True when the focused element, or the box around it (`focus-within`, like the account fields),
 * draws an outline or a ring.
 */
function focusIsVisible(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    let el: Element | null = document.activeElement;
    if (!el || el === document.body) return false;
    for (let depth = 0; el && depth < 4; depth += 1, el = el.parentElement) {
      const style = getComputedStyle(el);
      const outline = style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0;
      // A ring (box-shadow) counts on the element only: the glass panels around have a shadow.
      if (outline || (depth === 0 && style.boxShadow !== 'none')) return true;
    }
    return false;
  });
}

test.describe('accessibility audit (#51)', () => {
  for (const path of [...VISITOR_PAGES, ...VILLAGER_PAGES]) {
    test(`${path}: the skip link goes to the main content`, async ({ page }) => {
      await open(page, path);

      await page.keyboard.press('Tab');
      const skip = page.getByRole('link', { name: 'Skip to content' });
      await expect(skip).toBeFocused();
      expect(await focusIsVisible(page)).toBe(true);
      await page.keyboard.press('Enter');

      await expect(page.locator('#main')).toBeVisible();
      const inMain = await page.evaluate(
        () => document.getElementById('main')?.contains(document.activeElement) ?? false,
      );
      expect(inMain).toBe(true);
    });

    test(`${path}: one main, one h1, no skipped heading level`, async ({ page }) => {
      await open(page, path);

      await expect(page.getByRole('main')).toHaveCount(1);
      const levels = await headingLevels(page);
      expect(levels.filter((level) => level === 1)).toHaveLength(1);
      levels.forEach((level, i) => {
        if (i > 0) expect(level - levels[i - 1], `heading ${i + 1}: h${level}`).toBeLessThan(2);
      });
    });

    test(`${path}: every element reached with Tab shows the focus`, async ({ page }) => {
      await open(page, path);

      for (let i = 0; i < 12; i += 1) {
        await page.keyboard.press('Tab');
        const name = await page.evaluate(() => {
          const el = document.activeElement as HTMLElement | null;
          return el && el !== document.body ? `${el.tagName} ${el.textContent?.trim() ?? ''}` : '';
        });
        if (!name) break; // the end of the page
        expect(await focusIsVisible(page), name).toBe(true);
      }
    });
  }

  // 1.4.10: the content of a 1280 px screen zoomed to 400 % (320 px), and to 200 % (640 px),
  // without scrolling sideways. One screen shape is enough: the width is set here.
  for (const width of [320, 640]) {
    for (const path of [...VISITOR_PAGES, ...VILLAGER_PAGES]) {
      test(`${path}: no sideways scrolling at ${width} px`, async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== 'desktop', 'the width is set by the test');
        await page.setViewportSize({ width, height: 720 });
        await open(page, path);

        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow).toBeLessThanOrEqual(0);
      });
    }
  }
});
