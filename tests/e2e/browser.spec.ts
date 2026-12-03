import { test, expect, Page } from '@playwright/test';
import { password } from './helpers';

async function signIn(page: Page, role: 'ADMIN' | 'DEVOPS' | 'VIEWER') {
  await page.goto('/');
  await page.getByLabel(/^Email/i).fill(`${role.toLowerCase()}@cloudops.local`);
  await page.getByLabel(/^Password/i).fill(password(role));
  await page.getByRole('button', { name: /Sign in/i }).click();
  await expect(page.getByRole('heading', { name: /Dashboard|Overview/i })).toBeVisible();
}
async function navigate(page: Page, name: string) {
  const nav = page.getByRole('navigation');
  const item = nav.getByRole('button', { name, exact: true }).or(nav.getByRole('link', { name, exact: true }));
  await item.click();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
}

test('admin signs in and creates a team/project through real forms', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await signIn(page, 'ADMIN');
  await page.screenshot({ path: '.local/qa-dashboard.png', fullPage: true });
  const suffix = `Browser ${Date.now()}`;
  await navigate(page, 'Teams');
  await page.getByRole('button', { name: /Add team/i }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/^Name/).fill(`${suffix} team`);
  await dialog.getByLabel('Description').fill('Created by browser acceptance test');
  await dialog.getByRole('button', { name: 'Save team' }).click();
  await expect(dialog).not.toBeVisible();
  await page.getByLabel('Search teams').fill(`${suffix} team`);
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByRole('cell', { name: `${suffix} team`, exact: true })).toBeVisible();

  await navigate(page, 'Projects');
  await page.getByRole('button', { name: /Add project/i }).click();
  await dialog.getByLabel(/^Name/).fill(`${suffix} project`);
  await dialog.getByLabel(/^Team/).selectOption({ label: `${suffix} team` });
  await dialog.getByRole('button', { name: 'Save project' }).click();
  await expect(dialog).not.toBeVisible();
  await page.getByLabel('Search projects').fill(`${suffix} project`);
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByRole('cell', { name: `${suffix} project`, exact: true })).toBeVisible();
  await page.reload();
  // Session survives reload; navigation remains protected by the actual cookie/API.
  await expect(page.getByRole('navigation')).toBeVisible();
  expect(errors).toEqual([]);
});

test('viewer browses inventory and metrics with role-aware controls on a narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, 'VIEWER');
  // Open a mobile navigation menu when the console exposes one.
  const menu = page.getByRole('button', { name: /Open navigation|Open menu|Toggle navigation/i });
  if (await menu.isVisible()) await menu.click();
  await navigate(page, 'Servers');
  await expect(page.getByRole('button', { name: /Add server/i })).toHaveCount(0);
  await expect(page.getByRole('navigation').getByRole('button', { name: 'User access', exact: true })).toHaveCount(0);
  await expect(page.getByRole('navigation').getByRole('link', { name: 'User access', exact: true })).toHaveCount(0);
  await expect(page.getByText('Servers are inventory records.', { exact: false })).toBeVisible();
  await expect(page.getByRole('table')).toBeVisible();
  const firstServer = page.getByRole('table').locator('tbody tr').first().getByRole('button').first();
  await firstServer.click();
  await expect(page.getByText('Simulated data', { exact: false }).first()).toBeVisible();
  await expect(page.getByRole('img', { name: /CPU and RAM percentages/i })).toBeVisible();
  await page.screenshot({ path: '.local/qa-mobile.png', fullPage: true });
  await expect(page.getByRole('button', { name: /Breach|Recovery/i })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});
