import { test, expect } from '@playwright/test';
import { uniqueTitle, openNewResume, renameResume, setEditorSource } from './helpers';

test('create a résumé, see it on the dashboard, then delete it', async ({ page }) => {
  const title = uniqueTitle();
  await openNewResume(page);
  await renameResume(page, title);
  await page.getByRole('button', { name: 'ResuTeX' }).click(); // back to dashboard

  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await page.getByRole('button', { name: `Delete ${title}` }).click();
  await expect(page.getByRole('heading', { name: title })).toBeHidden();
});

test('a renamed résumé persists across a reload', async ({ page }) => {
  const title = uniqueTitle();
  await openNewResume(page);
  await renameResume(page, title);
  await page.reload();

  await expect(page.getByText('Your résumés')).toBeVisible();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();

  await page.getByRole('button', { name: `Delete ${title}` }).click();
  await expect(page.getByRole('heading', { name: title })).toBeHidden();
});

test('multiple résumés appear as separate cards', async ({ page }) => {
  const a = uniqueTitle('CV-A');
  const b = uniqueTitle('CV-B');

  await openNewResume(page);
  await renameResume(page, a);
  await page.getByRole('button', { name: 'ResuTeX' }).click();

  await page.getByRole('button', { name: 'New résumé' }).click();
  await expect(page.getByText('main.tex')).toBeVisible();
  await renameResume(page, b);
  await page.getByRole('button', { name: 'ResuTeX' }).click();

  await expect(page.getByRole('heading', { name: a })).toBeVisible();
  await expect(page.getByRole('heading', { name: b })).toBeVisible();

  await page.getByRole('button', { name: `Delete ${a}` }).click();
  await page.getByRole('button', { name: `Delete ${b}` }).click();
  await expect(page.getByRole('heading', { name: a })).toBeHidden();
  await expect(page.getByRole('heading', { name: b })).toBeHidden();
});

test('a résumé card offers PDF and LaTeX downloads', async ({ page }) => {
  const title = uniqueTitle('Export');
  await openNewResume(page);
  await renameResume(page, title);
  await page.getByRole('button', { name: 'ResuTeX' }).click();

  // Reveal the card actions, then open its download menu.
  const card = page.locator('div.group', { has: page.getByRole('heading', { name: title }) });
  await card.hover();
  await card.getByRole('button', { name: 'Download', exact: true }).click();
  await expect(page.getByRole('menuitem', { name: /PDF/ })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: /LaTeX source/ })).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: `Delete ${title}` }).click();
  await expect(page.getByRole('heading', { name: title })).toBeHidden();
});

test('opening an existing résumé loads its saved content', async ({ page }) => {
  const title = uniqueTitle('Content');
  const marker = `UNIQUE-${Date.now()}`;
  await openNewResume(page);
  await renameResume(page, title);
  await setEditorSource(page, `\\documentclass{article}\\begin{document}${marker}\\end{document}`);
  await page.waitForTimeout(1100); // autosave the new content

  await page.getByRole('button', { name: 'ResuTeX' }).click();
  await page.getByRole('heading', { name: title }).click(); // open the card
  await expect(page.getByText(marker, { exact: false })).toBeVisible();

  await page.getByRole('button', { name: 'ResuTeX' }).click();
  await page.getByRole('button', { name: `Delete ${title}` }).click();
});
