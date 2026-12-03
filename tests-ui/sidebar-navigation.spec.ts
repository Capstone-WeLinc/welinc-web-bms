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
  await expect(sidebar.locator('[data-sidebar-branding]')).toHaveCSS('gap', '10px');
  await expect(sidebar.getByRole('img', { name: 'WeLinc Logistics' })).toHaveCSS('width', '36px');
  await expect(sidebar.getByText('WeLinc Logistics', { exact: true }).first()).toHaveCSS('font-size', '16px');
  await expect(sidebar.getByText('Booking Management (BMS)', { exact: true })).toHaveCSS('font-size', '12px');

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

test('mobile viewport keeps the sidebar rail available without a menu sheet', async ({ page }) => {
  await mockApi(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/admin/crew', { waitUntil: 'domcontentloaded' });

  const sidebar = page.locator('[data-sidebar]');
  const spacer = page.locator('[data-sidebar-spacer]');
  const savedDesktopPreference = await page.evaluate(() => localStorage.getItem('welinc_sidebar'));
  await expect(sidebar).toBeVisible();
  await expect(sidebar).toHaveCSS('width', '64px');
  await expect(spacer).toHaveCSS('width', '64px');
  await expect(page.getByRole('button', { name: 'Open menu' })).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: 'BMS navigation' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Expand sidebar' }).click();
  await expect(sidebar).toHaveCSS('width', '240px');
  await expect(spacer).toHaveCSS('width', '240px');
  await page.getByRole('button', { name: 'Collapse sidebar' }).click();
  await expect(sidebar).toHaveCSS('width', '64px');
  await page.getByRole('button', { name: 'Administration menu' }).click();
  await expect(sidebar).toHaveCSS('width', '240px');

  await page.getByRole('button', { name: 'Dashboard', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('welinc_sidebar'))).toBe(savedDesktopPreference);
});
