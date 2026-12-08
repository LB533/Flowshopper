import { expect, type Page } from '@playwright/test';

// Helpers for the round menu at the top right of every page (search, places, account).

/**
 * Opens the round menu. The button works once the page is hydrated: until it says the panel is
 * open, try again. Each try waits long enough for a click made during hydration, which React
 * plays again, so a new click never closes what that one opened.
 */
export async function openMenu(page: Page) {
  const toggle = page.getByRole('button', { name: 'Menu', exact: true });
  await expect(toggle).toBeVisible();
  await expect(async () => {
    if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true', { timeout: 3000 });
  }).toPass();
}

/**
 * Enters a place the way a customer does: the bottom bar on a phone, the round menu on a wider
 * screen.
 */
export async function enterPlace(page: Page, name: string) {
  const whereTo = page.getByRole('navigation', { name: 'Where do you want to go?' });
  if (await whereTo.isVisible()) {
    await whereTo.getByRole('button', { name }).click();
    return;
  }
  await openMenu(page);
  await page
    .getByRole('navigation', { name: 'Places of the island' })
    .getByRole('button', { name })
    .click();
}
