import { test, expect } from '@playwright/test';
import { signInForTest } from './helpers';

test('app loads to the dashboard', async ({ page }) => {
  await signInForTest(page);
  await expect(page).toHaveTitle(/ResuTeX/);
  await expect(page.getByText('Your résumés')).toBeVisible();
  await expect(page.getByRole('button', { name: 'New résumé' })).toBeVisible();
});
