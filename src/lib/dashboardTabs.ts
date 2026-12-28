/** Spec bms/0076: the Admin Dashboard's tabs. The open one is in the URL as `?tab=`. */
export const DASHBOARD_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'daily', label: 'Daily Report' },
  { id: 'operational', label: 'Operational Report' },
  { id: 'monthly', label: 'Monthly Report' },
  { id: 'forecast', label: 'AI Demand Forecast' },
] as const;

export type DashboardTab = (typeof DASHBOARD_TABS)[number]['id'];
export type ReportTab = Exclude<DashboardTab, 'overview'>;

/** Anything unknown or missing is the Overview. */
export const dashboardTab = (value: string | null | undefined): DashboardTab =>
  DASHBOARD_TABS.find((tab) => tab.id === value)?.id ?? 'overview';

export const dashboardTabPath = (tab: DashboardTab) => (tab === 'overview' ? '/admin/dashboard' : `/admin/dashboard?tab=${tab}`);

/** Where a link to the removed Analytics & AI page goes now; it opened on the Daily Report. */
export const oldReportsPath = (search: string) => {
  const tab = dashboardTab(new URLSearchParams(search).get('tab'));
  return dashboardTabPath(tab === 'overview' ? 'daily' : tab);
};
