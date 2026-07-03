import { test, expect } from '@playwright/test';
import { signUpAs, signInAs, signOutUi } from './helpers';

// Reproduces the reported bug: one account's theme leaking into another on the
// same browser. Theme must be per-user.
test('theme is per-user and never leaks between accounts', async ({ page }) => {
  const a = `themeA${Date.now()}`;
  const b = `themeB${Date.now()}`;
  const html = page.locator('html');

  // Account A switches to dark.
  await signUpAs(page, a);
  if (!((await html.getAttribute('class')) ?? '').includes('dark')) {
    await page.getByRole('button', { name: 'Toggle theme' }).first().click();
  }
  await expect(html).toHaveClass(/dark/);
  await signOutUi(page);

  // A fresh account B must NOT inherit A's dark theme.
  await signUpAs(page, b);
  await expect(html).not.toHaveClass(/dark/);
  await signOutUi(page);

  // A's dark theme persists for A only.
  await signInAs(page, a);
  await expect(html).toHaveClass(/dark/);
});
