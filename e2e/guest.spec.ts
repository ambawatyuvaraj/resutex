import { test, expect, type Page } from '@playwright/test';

async function startAsGuest(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /Start writing/ }).click();
  await expect(page.getByText('main.tex')).toBeVisible({ timeout: 15_000 });
}

test('a guest can use the editor and download, with no account', async ({ page }) => {
  await startAsGuest(page);
  // The default résumé compiles (compile route is open to guests).
  await expect(page.getByText('Compiled')).toBeVisible({ timeout: 30_000 });
  // Guest-only header: a Download menu (PDF + .tex), "Sign in to save", no account menu.
  const download = page.getByRole('button', { name: 'Download', exact: true });
  await expect(download).toBeVisible();
  await download.click();
  await expect(page.getByRole('menuitem', { name: /PDF/ })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: /LaTeX source/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Sign in to save' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Account', exact: true })).toHaveCount(0);
});

test('signing up from guest carries the draft into the new account', async ({ page }) => {
  await startAsGuest(page);
  await page.getByRole('button', { name: 'Sign in to save' }).click();

  // Lands on the gate → create an account.
  await page.getByRole('button', { name: 'Create account' }).first().click();
  const u = `guest${Date.now()}`;
  await page.locator('input[autocomplete="username"]').fill(u);
  await page.locator('input[autocomplete="email"]').fill(`${u}@e2e.test`);
  await page.locator('input[autocomplete="new-password"]').fill('password123');
  await page.locator('button[type="submit"]').click();

  // Now signed in (account menu appears)…
  await expect(page.getByRole('button', { name: 'Account', exact: true })).toBeVisible({
    timeout: 15_000,
  });
  // …and the guest draft was saved — it shows up in the dashboard history.
  await page.getByRole('button', { name: 'ResuTeX' }).click();
  await expect(page.getByRole('heading', { name: 'Your résumés' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Untitled résumé/ }).first()).toBeVisible();
});
