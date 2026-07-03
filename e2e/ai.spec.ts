import { test, expect } from '@playwright/test';
import { openNewResume, mockTailor, mockTailorError, mockImportPdf } from './helpers';

const TAILORED = '\\documentclass{article}\\begin{document}TAILORED-BY-MOCK new content here.\\end{document}';

async function openDockWithJd(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: 'Job Description & AI' }).click();
  await page.getByPlaceholder(/job description/i).fill('Backend engineer with Go and Kubernetes.');
}

test('review-mode tailoring shows a diff that can be accepted', async ({ page }) => {
  await openNewResume(page);
  await mockTailor(page, TAILORED);
  await openDockWithJd(page);

  await page.getByRole('button', { name: 'Tailor with AI' }).click();
  await expect(page.getByRole('heading', { name: 'Review changes' })).toBeVisible();
  await expect(page.getByText('Mock tailoring summary')).toBeVisible();

  await page.getByRole('button', { name: 'Accept changes' }).click();
  await expect(page.getByText('TAILORED-BY-MOCK', { exact: false })).toBeVisible();
});

test('review-mode tailoring can be rejected, leaving the source unchanged', async ({ page }) => {
  await openNewResume(page);
  await mockTailor(page, TAILORED);
  await openDockWithJd(page);

  await page.getByRole('button', { name: 'Tailor with AI' }).click();
  await page.getByRole('button', { name: 'Reject' }).click();
  await expect(page.getByRole('heading', { name: 'Review changes' })).toBeHidden();
  await expect(page.getByText('TAILORED-BY-MOCK', { exact: false })).toBeHidden();
});

test('auto-apply tailoring applies immediately and can be undone', async ({ page }) => {
  await openNewResume(page);
  await mockTailor(page, TAILORED);
  await openDockWithJd(page);

  await page.getByRole('button', { name: 'Auto-apply' }).click();
  await page.getByRole('button', { name: 'Tailor with AI' }).click();
  await expect(page.getByText('TAILORED-BY-MOCK', { exact: false })).toBeVisible();

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText('TAILORED-BY-MOCK', { exact: false })).toBeHidden();
});

test('a tailoring error surfaces a toast', async ({ page }) => {
  await openNewResume(page);
  await mockTailorError(page, 400, 'No AI provider configured. Add a free API key in Settings.');
  await openDockWithJd(page);

  await page.getByRole('button', { name: 'Tailor with AI' }).click();
  await expect(page.getByText(/No AI provider configured/)).toBeVisible();
});

test('importing a PDF loads LaTeX into the editor and offers both modes', async ({ page }) => {
  const IMPORTED = '\\documentclass{article}\\begin{document}IMPORTED-FROM-PDF-MOCK\\end{document}';
  await openNewResume(page);
  await mockImportPdf(page, IMPORTED);

  // The Import button opens a menu with the two reproduction modes.
  await page.getByRole('button', { name: /Import PDF/ }).click();
  await expect(page.getByRole('menuitem', { name: /Clean professional style/ })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: /Match original design/ })).toBeVisible();

  // Loading the file (default faithful mode) brings the LaTeX into the editor.
  await page.locator('input[type="file"]').setInputFiles({
    name: 'resume.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 fake bytes'),
  });
  await expect(page.getByText('IMPORTED-FROM-PDF-MOCK', { exact: false })).toBeVisible();
});
