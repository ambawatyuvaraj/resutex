import { test, expect } from '@playwright/test';
import { signInForTest } from './helpers';

test('sign up gates into the app; sign out returns to the gate', async ({ page }) => {
  await signInForTest(page); // registers a fresh account and lands on the dashboard
  await expect(page.getByText('Your résumés')).toBeVisible();

  await page.getByRole('button', { name: 'Account' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();

  await expect(page.getByRole('button', { name: 'Create account' }).first()).toBeVisible();
});

test('rejects sign-in with wrong credentials', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Sign in' }).first().click();
  await page.locator('input[autocomplete="username"]').fill('nobody-here');
  await page.locator('input[type="password"]').fill('wrongpassword');
  await page.locator('button[type="submit"]').click();
  await expect(page.getByText(/Incorrect/i)).toBeVisible();
});

test("a new account starts with an empty dashboard (isolation)", async ({ page }) => {
  await signInForTest(page);
  // Fresh user → no résumés yet, only the "New résumé" card.
  await expect(page.getByRole('heading', { name: 'Your résumés' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'New résumé' })).toBeVisible();
});
