import { test, expect } from '@playwright/test';
import { signInForTest } from './helpers';

test('configure a provider key; it is stored but never echoed back', async ({ page }) => {
  await signInForTest(page);
  await page.getByRole('button', { name: 'Settings' }).first().click();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();

  await page.getByRole('combobox').selectOption('mistral');
  await page.locator('input[type="password"]').fill('sk-secret-e2e');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeHidden();

  // Reopen: the provider reports configured, but the secret is gone from the UI.
  await page.getByRole('button', { name: 'Settings' }).first().click();
  await page.getByRole('combobox').selectOption('mistral');
  await expect(page.getByText('Key configured')).toBeVisible();
  await expect(page.getByText('sk-secret-e2e')).toBeHidden();
  await page.getByRole('button', { name: 'Close settings' }).click();
});

test('the settings API never returns raw keys', async ({ request }) => {
  // The API requires auth; sign up via the request context (it keeps the cookie).
  const u = `apie2e${Date.now()}`;
  await request.post('/api/auth/signup', {
    data: { username: u, email: `${u}@e2e.test`, password: 'password123' },
  });
  const res = await request.get('/api/settings');
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  expect(body).not.toHaveProperty('apiKeys');
  expect(body).toHaveProperty('configuredProviders');
  expect(JSON.stringify(body)).not.toContain('sk-secret-e2e');
});

test('apply-mode and ATS auto-run toggles are interactive', async ({ page }) => {
  await signInForTest(page);
  await page.getByRole('button', { name: 'Settings' }).first().click();
  await page.getByRole('button', { name: 'Auto-apply' }).click();
  await page.getByRole('switch').click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeHidden();
});

test('dark theme toggles and persists across a reload', async ({ page }) => {
  await signInForTest(page);
  await page.getByRole('button', { name: 'Toggle theme' }).first().click();
  await expect(page.locator('html')).toHaveClass(/dark/);

  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/);

  await page.getByRole('button', { name: 'Toggle theme' }).first().click();
  await expect(page.locator('html')).not.toHaveClass(/dark/);
});
