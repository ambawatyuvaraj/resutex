import { type Page, type Route, expect } from '@playwright/test';

let seq = 0;
export function uniqueTitle(prefix = 'E2E'): string {
  seq += 1;
  return `${prefix} ${Date.now()}-${seq}`;
}

/**
 * Land on the app, signed in. The app is gated behind auth, so if the sign-in
 * screen is showing we register a fresh unique account (each test gets its own
 * isolated user). Safe to call repeatedly.
 */
export async function signInForTest(page: Page): Promise<void> {
  await page.goto('/');
  const createTab = page.getByRole('button', { name: 'Create account' }).first();
  const dashboard = page.getByRole('heading', { name: 'Your résumés' });
  // Wait past the brief loading splash for EITHER the auth gate or the dashboard.
  await expect(createTab.or(dashboard)).toBeVisible({ timeout: 15_000 });

  if (await createTab.isVisible()) {
    await createTab.click();
    const u = `e2e${Date.now()}x${(seq += 1)}`;
    await page.locator('input[autocomplete="username"]').fill(u);
    await page.locator('input[autocomplete="email"]').fill(`${u}@e2e.test`);
    await page.locator('input[autocomplete="new-password"]').fill('password123');
    await page.locator('button[type="submit"]').click();
    await expect(dashboard).toBeVisible({ timeout: 15_000 });
  }
}

/** Register a specific named account and land on the dashboard. */
export async function signUpAs(page: Page, username: string): Promise<void> {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Create account' }).first()).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Create account' }).first().click();
  await page.locator('input[autocomplete="username"]').fill(username);
  await page.locator('input[autocomplete="email"]').fill(`${username}@e2e.test`);
  await page.locator('input[autocomplete="new-password"]').fill('password123');
  await page.locator('button[type="submit"]').click();
  await expect(page.getByRole('heading', { name: 'Your résumés' })).toBeVisible({ timeout: 15_000 });
}

/** Sign in as an existing named account. */
export async function signInAs(page: Page, login: string): Promise<void> {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Sign in' }).first()).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Sign in' }).first().click();
  await page.locator('input[autocomplete="username"]').fill(login);
  await page.locator('input[type="password"]').fill('password123');
  await page.locator('button[type="submit"]').click();
  await expect(page.getByRole('heading', { name: 'Your résumés' })).toBeVisible({ timeout: 15_000 });
}

/** Sign out via the header user menu (reloads to the gate). */
export async function signOutUi(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Account' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'Create account' }).first()).toBeVisible({ timeout: 15_000 });
}

/** Create a new résumé from the dashboard and land in the editor. */
export async function openNewResume(page: Page): Promise<void> {
  await signInForTest(page);
  await page.getByRole('button', { name: 'New résumé' }).click();
  await expect(page.getByText('main.tex')).toBeVisible();
}

/** Replace the entire CodeMirror source with `source`. */
export async function setEditorSource(page: Page, source: string): Promise<void> {
  const content = page.locator('.cm-content');
  await content.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  await page.keyboard.insertText(source);
}

/** Rename the open résumé and wait for autosave. */
export async function renameResume(page: Page, title: string): Promise<void> {
  await page.getByRole('textbox', { name: 'Résumé title' }).fill(title);
  await page.waitForTimeout(1100); // autosave debounce (800ms) + round-trip
}

export async function mockTailor(page: Page, source: string, summary = 'Mock tailoring summary'): Promise<void> {
  await page.route('**/api/ai/tailor', (route: Route) =>
    route.fulfill({ json: { source, summary, ok: true, errors: [], warnings: [] } }),
  );
}

export async function mockTailorError(page: Page, status = 400, error = 'No AI provider configured.'): Promise<void> {
  await page.route('**/api/ai/tailor', (route: Route) => route.fulfill({ status, json: { error } }));
}

export async function mockImportPdf(page: Page, source: string): Promise<void> {
  // Trailing * so the mode query string (?mode=faithful|clean) still matches.
  await page.route('**/api/ai/import-pdf*', (route: Route) =>
    route.fulfill({ json: { source, ok: true, errors: [], warnings: [] } }),
  );
}
