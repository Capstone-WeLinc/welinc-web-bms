import { expect, test, type Page } from '@playwright/test';
import { mockCors, refreshAnswer } from './session-fixture';

async function mockApi(page: Page) {
  const cors = { ...mockCors, 'access-control-allow-origin': 'http://localhost:8004' };
  await page.route('https://fonts.googleapis.com/**', route => route.fulfill({ body: '' }));
  await page.route(url => url.hostname === 'localhost' && url.port === '8000', route =>
    route.fulfill({ contentType: 'text/html', body: '<h1>Shared portal</h1>' }),
  );
  await page.route(url => url.hostname === 'localhost' && url.port === '3000', async route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ headers: cors, status: 204 });
    const path = new URL(route.request().url()).pathname;
    if (path === '/bms/session/refresh') return route.fulfill({ headers: cors, json: refreshAnswer });
    if (path === '/bms/session/logout') return route.fulfill({ headers: cors, status: 204 });
    return route.fulfill({ headers: cors, json: [] });
  });
}

test('desktop sidebar changes width by click, not hover, and opens a selected section from the rail', async ({ page }) => {
  await mockApi(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/admin/crew', { waitUntil: 'domcontentloaded' });

  const sidebar = page.locator('[data-sidebar]');
  const spacer = page.locator('[data-sidebar-spacer]');
  await expect(sidebar).toHaveCSS('width', '240px');
  await expect(spacer).toHaveCSS('width', '240px');

  await page.getByRole('button', { name: 'Collapse sidebar' }).click();
  await expect(sidebar).toHaveCSS('width', '64px');
  await sidebar.hover();
  await expect(sidebar).toHaveCSS('width', '64px');
  await expect(spacer).toHaveCSS('width', '64px');
  await page.getByRole('button', { name: 'Expand sidebar' }).click();
  await expect(sidebar).toHaveCSS('width', '240px');
  await expect(spacer).toHaveCSS('width', '240px');
  await page.getByRole('button', { name: 'Collapse sidebar' }).click();
  await expect(sidebar).toHaveCSS('width', '64px');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('welinc_sidebar'))).toBe('collapsed');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(sidebar).toHaveCSS('width', '64px');
  const administration = page.getByRole('button', { name: 'Administration menu' });
  await administration.hover();
  await expect(sidebar).toHaveCSS('width', '64px');
  await administration.click();
  await expect(sidebar).toHaveCSS('width', '240px');
  await expect(page.getByRole('button', { name: 'Administration menu' })).toHaveAttribute('aria-expanded', 'true');
});

test('mobile menu opens as a sheet and closes on Escape, backdrop, and navigation', async ({ page }) => {
  await mockApi(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/admin/crew', { waitUntil: 'domcontentloaded' });

  await expect(page.locator('[data-sidebar]')).toBeHidden();
  await expect(page.locator('[data-sidebar-spacer]')).toBeHidden();
  const menuButton = page.getByRole('button', { name: 'Open menu' });
  await expect(menuButton).toBeVisible();
  await menuButton.click();

  let sheet = page.getByRole('dialog', { name: 'BMS navigation' });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText('WeLinc Logistics', { exact: true }).first()).toBeVisible();
  await expect(sheet.getByText('Booking Management (BMS)', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();

  await menuButton.click();
  await page.getByRole('button', { name: 'Close menu' }).click();
  await expect(sheet).toBeHidden();

  await menuButton.click();
  await page.getByRole('button', { name: 'Close navigation' }).click({ position: { x: 365, y: 400 } });
  await expect(sheet).toBeHidden();

  await menuButton.click();
  sheet = page.getByRole('dialog', { name: 'BMS navigation' });
  await expect(sheet.getByRole('button', { name: 'Dashboard', exact: true })).toBeVisible();
  await sheet.getByRole('button', { name: 'Dashboard', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
  await expect(sheet).toBeHidden();
});
