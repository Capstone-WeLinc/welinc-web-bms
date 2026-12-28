import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertCircle, BarChart3, CalendarDays, CalendarX2, CheckCircle2, ChevronRight, CircleDollarSign, ClipboardList, IdCard, Inbox, LayoutDashboard, MessageSquareWarning, Truck, Wrench } from 'lucide-react';
import type { Driver, ScheduleEntry } from '../../lib/types';
import { subscribeToBookingStatusUpdates } from '../../lib/booking-sync';
import { api } from '../../lib/api';
import { jobsToShow, VISIBLE_TODAYS_JOBS } from '../../lib/dashboard-lists';
import KPICard from '../../components/shared/KpiCard';
import PageHeader from '../../components/pageheader/Pageheader';
import { ActionRow, ScheduleJobRow, SectionCard, WatchRow } from '../../components/shared/DashboardSections';
import RefreshButton from '../../components/shared/RefreshButton';
import { ScheduleStatusBadge } from '../../components/scheduling/ScheduleCalendar';
import { isPastScheduleTime, manilaNow, parseScheduleTime, toDateKey } from '../../components/scheduling/scheduleRules';
import { getLicenseExpiryStatus } from '../../lib/licenseExpiry';
import DashboardTabs from '../../components/dashboard/DashboardTabs';
import { dashboardTab, type DashboardTab } from '../../lib/dashboardTabs';
import Reports from './Reports';

const APPROVALS_PATH = '/admin/approvals';
const SCHEDULING_PATH = '/admin/scheduling';
const JOB_ORDER_PATH = '/admin/job-order';
const POST_SERVICE_PATH = '/admin/post-service';
const FLEET_PATH = '/admin/vehicle-availability';
const TREND_PERIODS = ['weekly', 'monthly', 'yearly'] as const;

type TrendPeriod = (typeof TREND_PERIODS)[number];
type ApprovalCounts = { total: number; booking: number; refund: number; overdue: number; refundAmount: number };
type FleetVehicle = { id: string; status: string; isAssigned?: boolean };
type DashboardSchedule = ScheduleEntry & { vehicle?: { plateNumber?: string } | null; assignedDriver?: { fullName?: string } | null; jobOrderTruck?: string | null };
// Spec bms/0033: the figures the services count in their databases for this dashboard
type BookingFigures = { trend: { counts: Record<string, number> } };
type SchedulingFigures = { todaysJobs: DashboardSchedule[]; unassigned: { beforeToday: number }; toDistribute: { total: number } };
type PostServiceFigures = { issues: number };
type Revenue = { today: number; month: number };
type DashboardData = {
  trendCounts: Record<string, number>;
  schedules: DashboardSchedule[];
  unassignedBeforeToday: number;
  toDistribute: number;
  vehicles: FleetVehicle[];
  drivers: Driver[];
  issues: number;
  revenue: Revenue;
  approvals: ApprovalCounts;
};

const EMPTY_DATA: DashboardData = {
  trendCounts: {}, schedules: [], unassignedBeforeToday: 0, toDistribute: 0, vehicles: [], drivers: [], issues: 0,
  revenue: { today: 0, month: 0 },
  approvals: { total: 0, booking: 0, refund: 0, overdue: 0, refundAmount: 0 },
};
const peso = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 0 });
const pickupValue = (schedule: ScheduleEntry) => schedule.pickupTime || schedule.time;
const keyToDate = (key: string) => new Date(`${key}T00:00:00Z`);
const dateToKey = (date: Date) => date.toISOString().slice(0, 10);
const formatUtc = (date: Date, options: Intl.DateTimeFormatOptions) => date.toLocaleDateString('en-US', { timeZone: 'UTC', ...options });

/**
 * Bookings by service date, across the week, month or year that today falls in. The server sends
 * the count per date, cancelled bookings left out (spec bms/0033).
 */
function buildTrend(byDate: Record<string, number>, period: TrendPeriod, today: string) {
  const counts = new Map<string, number>();
  Object.entries(byDate).forEach(([date, count]) => {
    counts.set(date, (counts.get(date) ?? 0) + count);
    counts.set(date.slice(0, 7), (counts.get(date.slice(0, 7)) ?? 0) + count);
  });
  const now = keyToDate(today);

  if (period === 'weekly') {
    const monday = new Date(now);
    monday.setUTCDate(now.getUTCDate() - ((now.getUTCDay() + 6) % 7));
    const days = Array.from({ length: 7 }, (_, index) => {
      const day = new Date(monday);
      day.setUTCDate(monday.getUTCDate() + index);
      return day;
    });
    return {
      data: days.map(day => ({ label: formatUtc(day, { weekday: 'short', day: 'numeric' }), value: counts.get(dateToKey(day)) ?? 0 })),
      range: `${formatUtc(days[0], { month: 'short', day: 'numeric' })} - ${formatUtc(days[6], { month: 'short', day: 'numeric', year: 'numeric' })}`,
    };
  }

  const year = now.getUTCFullYear();
  if (period === 'yearly') {
    return {
      data: Array.from({ length: 12 }, (_, index) => {
        const month = new Date(Date.UTC(year, index, 1));
        return { label: formatUtc(month, { month: 'short' }), value: counts.get(dateToKey(month).slice(0, 7)) ?? 0 };
      }),
      range: String(year),
    };
  }

  const daysInMonth = new Date(Date.UTC(year, now.getUTCMonth() + 1, 0)).getUTCDate();
  return {
    data: Array.from({ length: daysInMonth }, (_, index) => ({
      label: String(index + 1),
      value: counts.get(dateToKey(new Date(Date.UTC(year, now.getUTCMonth(), index + 1)))) ?? 0,
    })),
    range: formatUtc(now, { month: 'long', year: 'numeric' }),
  };
}

type RegisterRefresh = (refresh: () => Promise<void>) => void;

/** The Admin Dashboard: the overview and the four reports as tabs (spec bms/0076). Only the open tab loads. */
export default function AdminDashboard() {
  const [params, setParams] = useSearchParams();
  const tab = dashboardTab(params.get('tab'));
  const refreshTab = useRef<() => Promise<void>>(async () => {});
  const registerRefresh = useCallback<RegisterRefresh>((refresh) => { refreshTab.current = refresh; }, []);
  const openTab = (next: DashboardTab) => setParams(next === 'overview' ? {} : { tab: next }, { replace: true });

  return (
    <div className="space-y-6">
      <PageHeader
        icon={LayoutDashboard}
        title="DASHBOARD"
        subtitle={<>Monitor operations, reports, and system <span className="font-medium text-[#d4a72c]">activity.</span></>}
        subtitleClassName="mt-1 text-sm text-slate-500"
        action={<RefreshButton onRefresh={() => refreshTab.current()} />}
      />
      <DashboardTabs active={tab} onChange={openTab} />
      <div role="tabpanel" id="dashboard-tabpanel" aria-labelledby={`dashboard-tab-${tab}`}>
        {tab === 'overview'
          ? <DashboardOverview registerRefresh={registerRefresh} />
          : <Reports section={tab} registerRefresh={registerRefresh} />}
      </div>
    </div>
  );
}

/** Answers three questions for the Admin: what needs my decision, how is the business doing, and where is the team stuck? */
function DashboardOverview({ registerRefresh }: { registerRefresh: RegisterRefresh }) {
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardData>(EMPTY_DATA);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [trendPeriod, setTrendPeriod] = useState<TrendPeriod>('weekly');

  const load = useCallback(async () => {
    try {
      // Spec bms/0033: counted on the server; no list of every booking, schedule or sale comes here
      const [bookings, scheduling, vehicles, drivers, postService, revenue, approvals] = await Promise.all([
        api.get<BookingFigures>('/booking/dashboard'),
        api.get<SchedulingFigures>('/scheduling/dashboard'),
        api.get<FleetVehicle[]>('/bms/config/vehicles'),
        api.get<Driver[]>('/bms/config/drivers'),
        api.get<PostServiceFigures>('/post-service/dashboard'),
        api.get<Revenue>('/daily-sales/revenue'),
        api.get<ApprovalCounts>('/approvals/counts'),
      ]);
      setData({
        trendCounts: bookings.data?.trend?.counts ?? {},
        schedules: scheduling.data?.todaysJobs ?? [],
        unassignedBeforeToday: scheduling.data?.unassigned?.beforeToday ?? 0,
        toDistribute: scheduling.data?.toDistribute?.total ?? 0,
        vehicles: vehicles.data ?? [],
        drivers: drivers.data ?? [],
        issues: postService.data?.issues ?? 0,
        revenue: { today: revenue.data?.today ?? 0, month: revenue.data?.month ?? 0 },
        approvals: { ...EMPTY_DATA.approvals, ...approvals.data },
      });
      setFailed(false);
    } catch {
      // Keep the last good numbers on screen, and say they may be out of date.
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const refresh = () => { void load(); };
    const unsubscribe = subscribeToBookingStatusUpdates(refresh);
    window.addEventListener('focus', refresh);
    const refreshId = window.setInterval(refresh, 15000);
    return () => {
      unsubscribe();
      window.removeEventListener('focus', refresh);
      window.clearInterval(refreshId);
    };
  }, [load]);

  useEffect(() => { registerRefresh(load); }, [registerRefresh, load]);

  const today = manilaNow().dateKey;
  const { trendCounts, schedules, unassignedBeforeToday, toDistribute, issues, vehicles, drivers, revenue, approvals } = data;

  // Unassigned and its date or today's pickup time has passed: CS has to reschedule it, so it leaves Today's Jobs
  // and counts as "Past Date, Not Assigned" instead.
  const isPastUnassigned = (schedule: ScheduleEntry) => schedule.status === 'Unassigned' && isPastScheduleTime(schedule.date, pickupValue(schedule));

  const todaysJobs = useMemo(() => schedules
    .filter(schedule => toDateKey(schedule.date) === today && !isPastUnassigned(schedule))
    .sort((a, b) => (parseScheduleTime(pickupValue(a))?.minutes ?? Infinity) - (parseScheduleTime(pickupValue(b))?.minutes ?? Infinity)),
  [schedules, today]);

  // Spec bms/0064: the next 10 by pickup time are listed; the Jobs Today figure still counts them all
  const shownJobs = useMemo(
    () => jobsToShow(todaysJobs, schedule => isPastScheduleTime(schedule.date, pickupValue(schedule))),
    [todaysJobs]);

  const watch = useMemo(() => ({
    // Dates gone by are counted on the server; today's are decided here by pickup time
    pastDue: unassignedBeforeToday + schedules.filter(isPastUnassigned).length,
    toDistribute,
    issues,
    outOfService: vehicles.filter(vehicle => vehicle.status === 'UNDER_MAINTENANCE' || vehicle.status === 'UNDER_REPAIR').length,
    licenses: drivers.filter(driver => ['Expired', 'Expiring soon'].includes(getLicenseExpiryStatus(driver.licenseExpiry) ?? '')).length,
  }), [schedules, unassignedBeforeToday, toDistribute, issues, vehicles, drivers]);

  const trend = useMemo(() => buildTrend(trendCounts, trendPeriod, today), [trendCounts, trendPeriod, today]);
  const trendTotal = trend.data.reduce((sum, item) => sum + item.value, 0);
  const trucksAvailable = vehicles.filter(vehicle => vehicle.status === 'AVAILABLE' && !vehicle.isAssigned).length;

  // Saved job orders still know the plate after a truck leaves the fleet.
  const truckFor = (schedule: DashboardSchedule) => schedule.vehicle?.plateNumber ?? schedule.jobOrderTruck ?? undefined;

  const shown = (value: string | number) => (loading ? '-' : value);
  const watchItems = [
    { label: 'Past Date, Not Assigned', detail: 'Service date passed with no truck or team', value: watch.pastDue, icon: CalendarX2, tone: 'red' as const, onClick: () => navigate(SCHEDULING_PATH) },
    { label: 'Job Orders Not Distributed', detail: 'Not yet handed to drivers', value: watch.toDistribute, icon: ClipboardList, tone: 'blue' as const, onClick: () => navigate(JOB_ORDER_PATH) },
    { label: 'Issues Reported', detail: 'Problems reported after service', value: watch.issues, icon: MessageSquareWarning, tone: 'amber' as const, onClick: () => navigate(POST_SERVICE_PATH) },
    { label: 'Trucks Out of Service', detail: 'Under maintenance or repair', value: watch.outOfService, icon: Wrench, tone: 'orange' as const, onClick: () => navigate(FLEET_PATH) },
    { label: 'Driver Licenses', detail: 'Expired or expiring soon', value: watch.licenses, icon: IdCard, tone: 'violet' as const, onClick: () => navigate(FLEET_PATH) },
  ];
  const allClear = watchItems.every(item => item.value === 0);

  return (
    <div className="space-y-6">
      {failed && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <span className="flex items-start gap-2"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />Live data couldn't be loaded, so these numbers may be out of date.</span>
          <button type="button" onClick={() => { void load(); }} className="inline-flex h-9 w-fit items-center rounded-lg border border-red-300 bg-white px-3 font-medium text-red-700 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300">Retry</button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KPICard label="Daily Revenue" value={shown(peso.format(revenue.today))} icon={CircleDollarSign} iconColor="#10b981" variant="dashboard-compact" />
        <KPICard label="Monthly Revenue" value={shown(peso.format(revenue.month))} icon={BarChart3} iconColor="#0ea5e9" variant="dashboard-compact" />
        <KPICard label="Jobs Today" value={shown(todaysJobs.length)} icon={CalendarDays} iconColor="#1a1f6e" variant="dashboard-compact" />
        <KPICard label="Trucks Available Today" value={shown(`${trucksAvailable} of ${vehicles.length}`)} icon={Truck} iconColor="#8b5cf6" variant="dashboard-compact" />
      </div>

      <div className="grid min-w-0 grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(20rem,1fr)] xl:grid-rows-[auto_1fr]">
        <SectionCard title="Today's Jobs" action={(
          todaysJobs.length > VISIBLE_TODAYS_JOBS ? (
            <button type="button" onClick={() => navigate(SCHEDULING_PATH)} className="inline-flex h-9 w-fit items-center gap-1 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]/30">
              View all ({todaysJobs.length})<ChevronRight size={15} aria-hidden="true" />
            </button>
          ) : undefined
        )}>
          {loading ? (
            <p className="py-12 text-center text-sm text-slate-400">Loading...</p>
          ) : todaysJobs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <CalendarDays className="mb-2 h-6 w-6 text-slate-400" aria-hidden="true" />
              <p className="text-sm text-slate-600">No jobs scheduled today.</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {shownJobs.map(schedule => (
                <ScheduleJobRow
                  key={schedule.id}
                  time={parseScheduleTime(pickupValue(schedule))?.label ?? 'No time'}
                  client={schedule.client}
                  reference={schedule.bookingNo || schedule.bookingId}
                  isUnassigned={schedule.status === 'Unassigned'}
                  truck={truckFor(schedule)}
                  driver={schedule.assignedDriver?.fullName ?? schedule.assignedDriverName}
                  trailing={<ScheduleStatusBadge status={schedule.status} />}
                />
              ))}
            </ul>
          )}
        </SectionCard>

        <div className="order-last min-w-0 xl:order-none">
          <SectionCard
            title="Booking Trends"
            action={(
              <div className="inline-flex shrink-0 rounded-lg bg-slate-100 p-1" role="radiogroup" aria-label="Booking trend period">
                {TREND_PERIODS.map((period, index) => (
                  <button
                    key={period}
                    type="button"
                    role="radio"
                    aria-checked={trendPeriod === period}
                    tabIndex={trendPeriod === period ? 0 : -1}
                    onClick={() => setTrendPeriod(period)}
                    onKeyDown={event => {
                      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
                      event.preventDefault();
                      const next = (index + (event.key === 'ArrowRight' ? 1 : -1) + TREND_PERIODS.length) % TREND_PERIODS.length;
                      setTrendPeriod(TREND_PERIODS[next]);
                      event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
                    }}
                    className={`inline-flex h-9 w-fit shrink-0 items-center whitespace-nowrap rounded-md px-3 text-xs font-semibold capitalize transition-colors ${trendPeriod === period ? 'bg-[#1a1f6e] text-white shadow-sm' : 'text-slate-600'}`}
                  >
                    {period}
                  </button>
                ))}
              </div>
            )}
          >
            <p className="text-sm text-slate-600">Bookings by service date, {trend.range}</p>
            {!loading && trendTotal === 0 ? (
              <div className="mt-4 flex min-h-[220px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/80 px-4 text-center">
                <Inbox className="mb-2 h-6 w-6 text-slate-400" aria-hidden="true" />
                <p className="text-sm text-slate-600">No bookings in this period.</p>
              </div>
            ) : (
              <div className="mt-4 h-[220px]" role="img" aria-label={`${trendTotal} bookings by service date, ${trend.range}`}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={trend.data} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                    <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={{ stroke: '#e2e8f0' }} tickLine={false} minTickGap={8} />
                    <YAxis tick={{ fontSize: 12, fill: '#64748b' }} allowDecimals={false} axisLine={false} tickLine={false} />
                    <Tooltip cursor={{ fill: '#f1f4fa' }} contentStyle={{ borderRadius: '0.75rem', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                    <Bar dataKey="value" name="Bookings" fill="#1a1f6e" radius={[4, 4, 0, 0]} maxBarSize={40} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </SectionCard>
        </div>

        <div className="min-w-0 space-y-4 xl:col-start-2 xl:row-span-2 xl:row-start-1">
          <SectionCard title="Action Required">
            {!loading && approvals.total === 0 ? (
              <p className="flex items-center gap-2 py-4 text-sm text-emerald-700"><CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />No approvals waiting for you.</p>
            ) : (
              <div className="space-y-2.5">
                {approvals.booking > 0 && <ActionRow label="Reschedules & Cancellations" detail="Requests to approve or reject" value={approvals.booking} tone="blue" onClick={() => navigate(`${APPROVALS_PATH}?type=booking`)} />}
                {approvals.refund > 0 && <ActionRow label="Refunds to Approve" detail={`${peso.format(approvals.refundAmount)} requested`} value={approvals.refund} tone="emerald" onClick={() => navigate(`${APPROVALS_PATH}?type=refund`)} />}
                {approvals.overdue > 0 && <p className="flex items-center gap-2 pt-1 text-sm font-medium text-red-700"><AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />{approvals.overdue} waiting over 24 hours</p>}
              </div>
            )}
          </SectionCard>

          <SectionCard title="Keep an Eye On">
            {!loading && allClear ? (
              <p className="flex items-center gap-2 py-2 text-sm text-slate-600"><CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" aria-hidden="true" />Nothing to flag right now.</p>
            ) : (
              <ul className="-mx-2 space-y-0.5">
                {watchItems.filter(item => item.value > 0).map(item => <WatchRow key={item.label} {...item} />)}
              </ul>
            )}
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
