import { expect, test, type Page } from '@playwright/test';
import { mockCors, refreshAnswer, helpOff } from './session-fixture';

async function mockCustomerServiceApi(page: Page) {
  const uiCors = { ...mockCors, 'access-control-allow-origin': 'http://localhost:8004' };
  await page.route('https://fonts.googleapis.com/**', route => route.fulfill({ body: '' }));
  await page.route(url => url.hostname === 'localhost' && url.port === '8000', route => route.fulfill({ contentType: 'text/html', body: '<h1>Shared portal</h1>' }));
  await page.route(url => url.hostname === 'localhost' && url.port === '3000', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() === 'OPTIONS') return route.fulfill({ headers: uiCors, status: 204 });

    if (path.endsWith('/help')) return route.fulfill(helpOff);
    if (path === '/bms/session/refresh') {
      return route.fulfill({
        headers: uiCors,
        json: {
          ...refreshAnswer,
          user: { ...refreshAnswer.user, roles: [{ system: 'BMS', role: 'CUSTOMER_SUPPORT' }] },
        },
      });
    }
    if (path === '/bms/booking/dashboard') {
      return route.fulfill({ headers: uiCors, json: {
        today: '2026-12-03',
        trend: { from: '2026-01-01', to: '2026-12-31', counts: {} },
        todaysSchedule: [],
        receivedToday: 3,
        nextDays: 12,
        latest: [],
        pastDueBeforeToday: 0,
        statuses: { from: '2026-01-01', to: '2026-12-31', counts: [] },
        week: { from: '2026-11-30', to: '2026-12-06', counts: [
          { date: '2026-11-30', count: 2 }, { date: '2026-12-01', count: 3 }, { date: '2026-12-02', count: 9 },
          { date: '2026-12-03', count: 3 }, { date: '2026-12-04', count: 5 }, { date: '2026-12-05', count: 8 }, { date: '2026-12-06', count: 6 },
        ] },
      } });
    }
    if (path === '/bms/approvals/mine') return route.fulfill({ headers: uiCors, json: [] });
    if (path === '/bms/post-service/dashboard') return route.fulfill({ headers: uiCors, json: { toVerify: 0, issues: 0 } });
    if (path.startsWith('/bms/daily-sales/range')) return route.fulfill({ headers: uiCors, json: [] });
    if (path.startsWith('/bms/daily-sales/summary')) return route.fulfill({ headers: uiCors, json: { totalSales: '0.00' } });
    return route.fulfill({ headers: uiCors, json: [] });
  });
}

test('CS weekly bookings graph uses a left-aligned IBM Plex title and fits desktop and phone widths', async ({ page }, testInfo) => {
  await mockCustomerServiceApi(page);
  await page.goto('/cs/dashboard', { waitUntil: 'domcontentloaded' });

  const title = page.getByRole('heading', { name: 'Booking this week' });
  const actionRequiredTitle = page.getByRole('heading', { name: 'Action Required', exact: true });
  const chart = page.getByTestId('bookings-this-week-chart');
  await expect(title).toBeVisible();
  await expect(chart.locator('svg').first()).toBeVisible();
  await expect(chart).toHaveAttribute('aria-labelledby', 'bookings-this-week-title');
  await expect(chart.locator('[role="img"]')).toHaveAttribute('aria-label', /MON: 2 bookings; TUE: 3 bookings; WED: 9 bookings/);
  const titleTypography = await title.evaluate(element => {
    const style = getComputedStyle(element);
    return { fontFamily: style.fontFamily, fontSize: style.fontSize, fontWeight: style.fontWeight, lineHeight: style.lineHeight, color: style.color, textAlign: style.textAlign };
  });
  const actionTypography = await actionRequiredTitle.evaluate(element => {
    const style = getComputedStyle(element);
    return { fontFamily: style.fontFamily, fontSize: style.fontSize, fontWeight: style.fontWeight, lineHeight: style.lineHeight, color: style.color, textAlign: style.textAlign };
  });
  expect(titleTypography).toEqual(actionTypography);
  expect(titleTypography.fontFamily).toContain('IBM Plex Sans');

  for (const viewport of [{ width: 1440, height: 900 }, { width: 375, height: 812 }]) {
    await page.setViewportSize(viewport);
    const weekdayLabels = await chart.locator('svg text').allTextContents();
    for (const day of ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']) expect(weekdayLabels).toContain(day);
    const width = await page.evaluate(() => ({ viewport: window.innerWidth, content: document.documentElement.scrollWidth }));
    expect(width.content).toBeLessThanOrEqual(width.viewport);
    await page.screenshot({ path: testInfo.outputPath(`cs-week-${viewport.width}.png`), fullPage: true });
  }
});
