import { test, expect } from '@playwright/test';
import { openNewResume, mockTailor, signInForTest } from './helpers';

test('ATS scores a résumé without a job description', async ({ page }) => {
  await openNewResume(page);
  await page.getByRole('button', { name: /^ATS/ }).click();
  await expect(page.getByRole('heading', { name: 'ATS score' })).toBeVisible();

  await page.getByRole('button', { name: 'Run ATS check', exact: true }).click();
  // No JD → a clearly-labelled format/readiness check, NOT a fake "X/100" score.
  await expect(page.getByText('Format & readiness check', { exact: true })).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByText('out of 100')).toBeHidden();
  await expect(page.getByText('Parseability')).toBeVisible();
  await expect(page.getByText('Content quality')).toBeVisible();
});

test('ATS keyword scoring surfaces missing keywords when a JD is present', async ({ page }) => {
  await openNewResume(page);
  await page.getByRole('button', { name: 'Job Description & AI' }).click();
  await page
    .getByPlaceholder(/job description/i)
    .fill('Required: GraphQL, Rust, Elixir, and machine learning experience.');

  await page.getByRole('button', { name: /^ATS/ }).click();
  await page.getByRole('button', { name: 'Run ATS check', exact: true }).click();
  await expect(page.getByText('out of 100')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Keyword match')).toBeVisible();
  await expect(page.getByText('Missing keywords')).toBeVisible();
});

test('Improve with AI opens the diff-review overlay', async ({ page }) => {
  await openNewResume(page);
  await mockTailor(page, '\\documentclass{article}\\begin{document}IMPROVED\\end{document}');
  await page.getByRole('button', { name: /^ATS/ }).click();
  await page.getByRole('button', { name: 'Run ATS check', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Improve with AI' })).toBeVisible({ timeout: 30_000 });

  await page.getByRole('button', { name: 'Improve with AI' }).click();
  await expect(page.getByRole('heading', { name: 'Review changes' })).toBeVisible();
});

test('command palette: ⌘K opens, Escape and click-outside close', async ({ page }) => {
  await openNewResume(page);

  await page.keyboard.press('Control+k');
  await expect(page.getByPlaceholder('Type a command…')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByPlaceholder('Type a command…')).toBeHidden();

  await page.keyboard.press('Control+k');
  await expect(page.getByPlaceholder('Type a command…')).toBeVisible();
  await page.mouse.click(5, 5); // click outside the palette
  await expect(page.getByPlaceholder('Type a command…')).toBeHidden();
});

test('command palette is context-aware (editor commands vs dashboard)', async ({ page }) => {
  // Editor view: ATS / Tailor commands present
  await openNewResume(page);
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('option', { name: 'Run ATS check' })).toBeVisible();
  await expect(page.getByRole('option', { name: 'Tailor with AI' })).toBeVisible();
  await page.keyboard.press('Escape');

  // Dashboard view: those are hidden, settings + theme remain
  await page.getByRole('button', { name: 'ResuTeX' }).click();
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('option', { name: 'Open settings' })).toBeVisible();
  await expect(page.getByRole('option', { name: 'Run ATS check' })).toBeHidden();
});

test('command palette: selecting "Open settings" opens the settings dialog', async ({ page }) => {
  await signInForTest(page);
  await page.keyboard.press('Control+k');
  await page.getByRole('option', { name: 'Open settings' }).click();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
});
