import { expect, test, type Page } from '@playwright/test';
import { mockCors, refreshAnswer, helpOff } from './session-fixture';

const bookingId = 'booking-flow-a-1';
const reason = 'Truck TEST-001 is under repair in VMMMS.';
const bookingRows = [
  { id: bookingId, bookingNo: 'BN-FLOW-A', client: 'Flow A Test Client', service: 'Delivery', date: '2026-12-10', amount: 1250, status: 'Needs Reschedule', deliveryAddress: 'Test address' },
  { id: 'booking-flow-a-2', bookingNo: 'BN-FLOW-A-SAFE', client: 'Unaffected Client', service: 'Delivery', date: '2026-12-11', amount: 900, status: 'Assigned', deliveryAddress: 'Safe address' },
];
const impact = {
  bookingUuid: bookingId,
  vehicleId: 'vehicle-flow-a-1',
  plateNumber: 'TEST-001',
  cause: 'UNDER_REPAIR',
  serviceDate: '2026-12-10',
  windowEnd: '2026-12-11',
  reason,
};

async function mockApi(page: Page, role = 'ADMIN', vehicleStatus = () => 'AVAILABLE') {
  const cors = { ...mockCors, 'access-control-allow-origin': 'http://localhost:8004' };
  await page.route('https://fonts.googleapis.com/**', (route) => route.fulfill({ body: '' }));
  await page.route((url) => url.hostname === 'localhost' && url.port === '8000', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<h1>Shared portal</h1>' }),
  );
  await page.route((url) => url.hostname === 'localhost' && url.port === '3000', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    if (request.method() === 'OPTIONS') return route.fulfill({ headers: cors, status: 204 });
    if (path.endsWith('/help')) return route.fulfill(helpOff);
    if (path === '/bms/session/refresh') {
      return route.fulfill({
        headers: cors,
        json: {
          ...refreshAnswer,
          user: { ...refreshAnswer.user, roles: [{ system: 'BMS', role }], systems: ['BMS'] },
        },
      });
    }
    if (path === '/bms/session/status') {
      return route.fulfill({ headers: cors, json: { sessionExpiresAt: refreshAnswer.sessionExpiresAt } });
    }
    if (path === '/bms/approvals/counts') return route.fulfill({ headers: cors, json: { total: 0 } });
    if (path.endsWith('/scheduling')) {
      return route.fulfill({ headers: cors, json: [{
        id: bookingId, bookingId, bookingNo: 'BN-FLOW-A', bookingStatus: 'Needs Reschedule',
        client: 'Flow A Test Client', date: '2026-12-10', time: '08:00', origin: 'Test pickup', destination: 'Test delivery',
        vehicleId: 'vehicle-flow-a-1', driverId: 'driver-flow-a-1', helperIds: [], status: 'Assigned',
      }] });
    }
    if (path === '/bms/booking/page') {
      const status = url.searchParams.get('status') ?? 'All';
      const items = status === 'All' ? bookingRows : bookingRows.filter((booking) => booking.status === status);
      return route.fulfill({
        headers: cors,
        json: {
          items,
          total: items.length,
          page: Number(url.searchParams.get('page') ?? 1),
          counts: { forPlotting: 0, assigned: 1, forVerification: 0, needsReschedule: 1, rescheduled: 0, completed: 0, cancelled: 0 },
        },
      });
    }
    if (path === '/bms/job-order/page') {
      return route.fulfill({
        headers: cors,
        json: {
          items: [{
            id: 'job-order-flow-a-1',
            jobOrderNo: 'JO-FLOW-A',
            bookingNo: 'BN-FLOW-A',
            bookingId: bookingId,
            client: 'Flow A Test Client',
            serviceDate: '2026-12-10',
            truck: 'TEST-001',
            team: 'Test Driver',
            totalAmount: '1250',
            status: 'PENDING',
            booking: bookingRows[0],
          }],
          total: 1,
          page: 1,
          counts: { total: 1, pending: 0, distributed: 1 },
        },
      });
    }
    if (path === '/bms/dispatch/vmms-impacts') {
      const requestedIds = url.searchParams.get('bookingUuids')?.split(',') ?? [];
      return route.fulfill({ headers: cors, json: requestedIds.includes(bookingId) ? [impact] : [] });
    }
    if (path === '/bms/config/vehicles/availability') {
      const pageNumber = Number(url.searchParams.get('page') ?? 1);
      const count = pageNumber === 1 ? 12 : 1;
      return route.fulfill({
        headers: cors,
        json: {
          vehicles: Array.from({ length: count }, (_, index) => ({
            id: `vehicle-${pageNumber}-${index}`,
            plateNumber: `TEST-${pageNumber}-${index}`,
            alias: `Truck ${pageNumber}-${index}`,
            type: 'Truck',
            status: vehicleStatus(),
            garage: 'Test Garage',
            isAssigned: false,
          })),
          total: 13,
          page: pageNumber,
          garages: ['Test Garage'],
          types: ['Truck'],
          fleet: { offline: false, updatedAt: new Date().toISOString() },
        },
      });
    }
    if (request.method() === 'GET') return route.fulfill({ headers: cors, json: [] });
    return route.fulfill({ headers: cors, json: [] });
  });
}

test('availability polling refreshes status and preserves the selected page and filters', async ({ page }) => {
  let status = 'AVAILABLE';
  const vehicleQueries: URLSearchParams[] = [];
  await page.clock.install({ time: new Date() });
  await mockApi(page, 'ADMIN', () => status);
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname === '/bms/config/vehicles/availability') vehicleQueries.push(url.searchParams);
  });

  await page.goto('/admin/vehicle-availability', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  const filters = page.getByRole('dialog', { name: 'Filter options' });
  await filters.locator('label', { hasText: 'Garage' }).locator('select').selectOption('Test Garage');
  await filters.locator('label', { hasText: 'Truck type' }).locator('select').selectOption('Truck');
  await page.keyboard.press('Escape');
  await page.getByRole('textbox', { name: 'Search vehicles...' }).fill('Truck');
  await page.clock.fastForward(300);
  await expect(page.getByRole('button', { name: 'Go to page 2' })).toBeVisible();
  await page.getByRole('button', { name: 'Go to page 2' }).click();
  await expect.poll(() => vehicleQueries.some((query) =>
    query.get('page') === '2' && query.get('garage') === 'Test Garage' && query.get('type') === 'Truck' && query.get('search') === 'Truck',
  )).toBe(true);

  const requestsBeforeRefresh = vehicleQueries.length;
  status = 'UNDER_MAINTENANCE';
  await page.clock.fastForward(5000);
  await expect(page.getByText('Under Maintenance', { exact: true })).toBeVisible();
  await expect.poll(() => vehicleQueries.length).toBeGreaterThan(requestsBeforeRefresh);
  expect(vehicleQueries.at(-1)?.get('page')).toBe('2');
  expect(vehicleQueries.at(-1)?.get('garage')).toBe('Test Garage');
  expect(vehicleQueries.at(-1)?.get('type')).toBe('Truck');
  expect(vehicleQueries.at(-1)?.get('search')).toBe('Truck');

  await page.evaluate(() => Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }));
  const requestsWhileHidden = vehicleQueries.length;
  await page.clock.fastForward(5000);
  expect(vehicleQueries).toHaveLength(requestsWhileHidden);

  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(() => vehicleQueries.length).toBeGreaterThan(requestsWhileHidden);
  await page.getByRole('button', { name: 'Drivers', exact: true }).click();
  const requestsOffVehicleTab = vehicleQueries.length;
  await page.clock.fastForward(5000);
  expect(vehicleQueries).toHaveLength(requestsOffVehicleTab);
});

test('admin booking rows show the persisted Needs Reschedule status', async ({ page }) => {
  await mockApi(page);
  await page.goto('/admin/booking', { waitUntil: 'domcontentloaded' });
  const affectedAdminRow = page.locator('tr').filter({ hasText: 'BN-FLOW-A' });
  const safeAdminRow = page.locator('tr').filter({ hasText: 'BN-FLOW-A-SAFE' });
  await expect(affectedAdminRow.getByText('Needs Reschedule', { exact: true })).toBeVisible();
  await expect(safeAdminRow.getByText('Needs Reschedule', { exact: true })).toHaveCount(0);
});

test('customer-service booking rows show the persisted Needs Reschedule status', async ({ page }) => {
  await mockApi(page, 'CUSTOMER_SUPPORT');
  await page.goto('/cs/bookings', { waitUntil: 'domcontentloaded' });
  const affectedCsRow = page.locator('tr').filter({ hasText: 'BN-FLOW-A' });
  const safeCsRow = page.locator('tr').filter({ hasText: 'BN-FLOW-A-SAFE' });
  await expect(affectedCsRow.getByText('Needs Reschedule', { exact: true })).toBeVisible();
  await expect(safeCsRow.getByText('Needs Reschedule', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await page.getByRole('group', { name: 'Filter by status' }).getByText('Needs Reschedule', { exact: true }).click();
  await expect(safeCsRow).toHaveCount(0);
  await expect(page.getByRole('row', { name: /BN-FLOW-A Flow A Test Client/ })).toBeVisible();
});

test('Operations Scheduling shows and filters Needs Reschedule without treating it as Unassigned', async ({ page }) => {
  await mockApi(page, 'OPERATIONS');
  await page.goto('/operations/scheduling', { waitUntil: 'domcontentloaded' });
  const row = page.locator('tr').filter({ hasText: 'BN-FLOW-A' });
  await expect(row.getByText('Needs reschedule', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  const statuses = page.getByRole('group', { name: 'Filter by status' });
  await statuses.getByText('Needs reschedule', { exact: true }).click();
  await expect(row).toBeVisible();
  await statuses.getByText('Unassigned', { exact: true }).click();
  await expect(page.getByText('No schedules found', { exact: true })).toBeVisible();
});

test('Operations Job Order hides the order of a booking waiting to be rescheduled', async ({ page }) => {
  await mockApi(page, 'OPERATIONS');
  await page.goto('/operations/job-order', { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('No job orders found.', { exact: true })).toBeVisible();
  await expect(page.locator('tr').filter({ hasText: 'JO-FLOW-A' })).toHaveCount(0);
});
