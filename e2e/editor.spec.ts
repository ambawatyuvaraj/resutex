import { test, expect } from '@playwright/test';
import { openNewResume, setEditorSource } from './helpers';

const VALID = '\\documentclass{article}\\begin{document}Hello from the E2E editor.\\end{document}';
const BROKEN = '\\documentclass{article}\\begin{document}\\undefinedcommandxyz\\end{document}';

test('the default résumé compiles and renders a PDF', async ({ page }) => {
  await openNewResume(page);
  await expect(page.getByText('Compiled')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 30_000 });
});

test('editing the source triggers a recompile', async ({ page }) => {
  await openNewResume(page);
  await expect(page.getByText('Compiled')).toBeVisible({ timeout: 30_000 });

  await setEditorSource(page, VALID);
  await expect(page.getByText('Compiled')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('canvas').first()).toBeVisible();
});

test('broken LaTeX shows an issue, lists the problem, and keeps the last good PDF', async ({ page }) => {
  await openNewResume(page);
  await expect(page.getByText('Compiled')).toBeVisible({ timeout: 30_000 });

  await setEditorSource(page, BROKEN);
  await expect(page.getByText(/\d+ issue/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/\d+ problem/)).toBeVisible();
  // last successfully compiled PDF stays on screen
  await expect(page.locator('canvas').first()).toBeVisible();
});

test('switching the compile engine recompiles', async ({ page }) => {
  await openNewResume(page);
  await expect(page.getByText('Compiled')).toBeVisible({ timeout: 30_000 });

  await page.getByRole('combobox').selectOption('latexmk');
  await expect(page.getByText('Compiled')).toBeVisible({ timeout: 45_000 });
  await expect(page.locator('canvas').first()).toBeVisible();
});

test('zoom controls change the preview scale', async ({ page }) => {
  await openNewResume(page);
  await expect(page.getByText('100%')).toBeVisible();

  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(page.getByText('110%')).toBeVisible();

  await page.getByRole('button', { name: 'Zoom out' }).click();
  await page.getByRole('button', { name: 'Zoom out' }).click();
  await expect(page.getByText('90%')).toBeVisible();
});
