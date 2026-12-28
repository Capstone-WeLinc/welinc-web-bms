/**
 * Spec bms/0089: the first time help, as data. Steps (the Getting started dialog) and tips (the
 * "About this page" button) are picked by the person's BMS role. No React in here, so it is unit tested.
 */
import { dashboardTab } from '../dashboardTabs.ts';

export type HelpRole = 'Administrator' | 'Operations' | 'Customer Service';

export const STEP_IDS = ['dashboard', 'approvals', 'bookings', 'scheduling', 'job-order', 'availability', 'post-service', 'sales-report', 'reports', 'my-submissions', 'daily-sales'] as const;
export const TIP_IDS = ['dashboard', 'approvals', 'bookings', 'scheduling', 'job-order', 'availability', 'post-service', 'sales-report', 'reports', 'team', 'my-submissions', 'daily-sales'] as const;
export type StepId = (typeof STEP_IDS)[number];
export type TipId = (typeof TIP_IDS)[number];

export type HelpStep = { id: StepId; title: string; line: string; to: string };

const ALL_STEPS: Record<HelpRole, HelpStep[]> = {
  Administrator: [
    { id: 'approvals', title: 'Approvals', line: 'Reschedule, cancellation and refund requests waiting for you.', to: '/admin/approvals' },
    { id: 'bookings', title: 'Bookings', line: 'Every customer booking and where it stands.', to: '/admin/booking' },
    { id: 'scheduling', title: 'Scheduling', line: 'Which truck and team is on each booking, by day.', to: '/admin/scheduling' },
    { id: 'reports', title: 'Reports & AI forecast', line: 'Daily, operational and monthly reports, and the AI demand forecast, on your Dashboard.', to: '/admin/dashboard?tab=daily' },
  ],
  Operations: [
    { id: 'dashboard', title: 'Dashboard', line: 'Today\'s jobs and what still needs a truck and team.', to: '/operations/dashboard' },
    { id: 'scheduling', title: 'Scheduling', line: 'Give each booking a truck, a driver and helpers.', to: '/operations/scheduling' },
    { id: 'job-order', title: 'Job Order', line: 'The job order for each trip you scheduled.', to: '/operations/job-order' },
    { id: 'availability', title: 'Vehicle & Team Availability', line: 'Which trucks and crew are free, before you assign.', to: '/operations/vehicle-availability' },
  ],
  'Customer Service': [
    { id: 'bookings', title: 'Bookings', line: 'Create a booking for a client and follow it through.', to: '/cs/bookings' },
    { id: 'my-submissions', title: 'For Approvals', line: 'Your reschedule, cancellation and refund requests, and their answers.', to: '/cs/my-submissions' },
    { id: 'daily-sales', title: 'Daily Sales', line: 'Record and review the day\'s sales.', to: '/cs/daily-sales' },
    { id: 'post-service', title: 'Post Service', line: 'Confirm the service and record the payment after a trip.', to: '/cs/post-service' },
  ],
};

const INTRO: Record<HelpRole, string> = {
  Administrator: 'You oversee bookings, approvals and reports. Here is where to start.',
  Operations: 'You turn bookings into trips: assign trucks and teams, then follow the job orders.',
  'Customer Service': 'You take client requests and see them through. Here is where to start.',
};

export const stepsFor = (role: HelpRole | null | undefined): HelpStep[] => (role ? ALL_STEPS[role] ?? [] : []);
export const introFor = (role: HelpRole | null | undefined): string => (role ? INTRO[role] ?? 'Here is where to start.' : 'Here is where to start.');

/** The page a pathname belongs to: `/admin/booking/…` and `/cs/bookings` are both "bookings". Null for pages without help. */
const PAGE_BY_SEGMENT: Record<string, TipId> = {
  dashboard: 'dashboard',
  approvals: 'approvals',
  booking: 'bookings',
  bookings: 'bookings',
  scheduling: 'scheduling',
  'job-order': 'job-order',
  'vehicle-availability': 'availability',
  'post-service': 'post-service',
  'sales-report': 'sales-report',
  crew: 'team',
  'my-submissions': 'my-submissions',
  'daily-sales': 'daily-sales',
};

export function pageFor(pathname: string, search = ''): TipId | null {
  const segments = pathname.split('/').filter(Boolean);
  // The reports are tabs of the Admin Dashboard (spec bms/0076).
  if (pathname === '/admin/dashboard' && dashboardTab(new URLSearchParams(search).get('tab')) !== 'overview') return 'reports';
  return segments.length >= 2 ? PAGE_BY_SEGMENT[segments[1]] ?? null : null;
}

/** The step a visit to this path ticks off for this role, if any. */
export function stepForPath(role: HelpRole | null | undefined, pathname: string, search = ''): StepId | null {
  const page = pageFor(pathname, search);
  return page && stepsFor(role).some((step) => step.id === page) ? (page as StepId) : null;
}

type Say = Partial<Record<HelpRole, string>> & { other: string };
const pick = (say: Say, role: HelpRole | null | undefined) => (role && say[role]) || say.other;

/** What a page is for, in one to three short sentences, worded for the person reading it. */
const TIPS: Record<TipId, { title: string; say: Say }> = {
  dashboard: { title: 'Dashboard', say: {
    Administrator: 'Today\'s jobs, what needs action and the state of the fleet in one view. Select a card or a row to open the page behind it.',
    Operations: 'Start each day here: today\'s jobs, the drivers and helpers available, what needs action and trucks out of service. Select a card to open the page behind it.',
    'Customer Service': 'Your bookings, approvals and daily sales at a glance. Select a card to open the page behind it.',
    other: 'A quick look at today. Select a card to open the page behind it.' } },
  approvals: { title: 'Approvals', say: {
    other: 'Requests from Customer Service that need your decision: reschedules, cancellations and refunds. Open one to see the details, then approve or decline it.' } },
  bookings: { title: 'Bookings', say: {
    Administrator: 'Every customer booking and its status. Search or filter to find one and open it for the full details. Completed bookings move to the archive at the end of the day.',
    'Customer Service': 'Create a booking for a client and follow it until the service is done. Search or filter to find one, then open it to reschedule or cancel. Reschedules, cancellations and refunds go to an Admin for approval.',
    other: 'Every customer booking and its status. Search or filter to find one, then open it for the details.' } },
  scheduling: { title: 'Scheduling', say: {
    Operations: 'Give each booking a truck, a driver and helpers. Use Calendar to see the days, or List to filter. Only available trucks are offered, and a truck from another garage needs the box ticked.',
    Administrator: 'Which truck and team is on each booking, by day. You can look here, but Operations does the assigning.',
    other: 'Which truck and team is on each booking, by day.' } },
  'job-order': { title: 'Job Order', say: {
    Operations: 'The job order for each scheduled trip: the truck, the team and the job to do. Open one to review it before the trip.',
    Administrator: 'The job order for each scheduled trip: the truck, the team and the job to do. Open one to see its details.',
    other: 'The job order for each scheduled trip.' } },
  availability: { title: 'Vehicle & Team Availability', say: {
    Operations: 'Check who and what is free on a day before you assign. Pick a date, then open a truck, driver or helper for details. Trucks are managed in VMMMS, so you cannot edit them here.',
    other: 'Which trucks, drivers and helpers are free or away on a day. Pick a date, then open a card for details. Trucks are managed in VMMMS, so they cannot be edited here.' } },
  'post-service': { title: 'Post Service', say: {
    'Customer Service': 'After a trip, confirm the service, record the payment and keep the service record complete so the booking can close.',
    Administrator: 'Completed bookings with their payments and service records. Use it to check that each finished trip is fully recorded.',
    other: 'Completed bookings with their payments and service records.' } },
  'sales-report': { title: 'Sales Report', say: {
    other: 'The daily sales reports Customer Service has submitted, added up by period. Choose the dates, review the totals, then export what you see.' } },
  reports: { title: 'Reports & AI forecast', say: {
    other: 'Four report tabs: Daily, Operational, Monthly and the AI demand forecast. Choose the dates and filters, then save the report or export it as Excel or PDF.' } },
  team: { title: 'Team Management', say: {
    other: 'The drivers and helpers who go out on trips: their dispatch details, leave and availability.' } },
  'my-submissions': { title: 'For Approvals', say: {
    other: 'The reschedule, cancellation and refund requests you sent to Admin, and what was decided. Check back here instead of asking.' } },
  'daily-sales': { title: 'Daily Sales', say: {
    other: 'Review the day\'s finalized sales, then submit the complete daily report to Admin.' } },
};

export const tipFor = (id: TipId, role: HelpRole | null | undefined) => ({ id, title: TIPS[id].title, text: pick(TIPS[id].say, role) });
