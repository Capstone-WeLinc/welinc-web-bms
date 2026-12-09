import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { weekBookingAxis } from '../../pages/customerservice/bookingsThisWeek';

export type WeeklyVolumePoint = { day: string; date: string; jobs: number };

/** Spec bms/0076: jobs per day, Monday to Sunday of this week (replaces the "Job Orders to Distribute" table). */
export default function WeeklyJobVolumeChart({ points, loading }: { points: WeeklyVolumePoint[]; loading: boolean }) {
  const axis = weekBookingAxis(Math.max(0, ...points.map(point => point.jobs)));
  const ariaLabel = `Weekly job volume. ${points.map(point => `${point.day}: ${point.jobs} ${point.jobs === 1 ? 'job' : 'jobs'}`).join('; ')}.`;
  return (
    <section className="min-w-0 overflow-hidden rounded-none border border-slate-200 bg-white px-5 pb-3 pt-4 shadow-sm" aria-labelledby="weekly-job-volume-title" data-testid="weekly-job-volume-chart">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="weekly-job-volume-title" className="text-lg font-medium text-slate-900">Weekly Job Volume</h2>
      </div>
      {loading ? (
        <p className="py-16 text-center text-sm text-slate-400">Loading...</p>
      ) : (
        <div className="h-[230px] w-full" role="img" aria-label={ariaLabel}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={points} margin={{ top: 22, right: 16, bottom: 0, left: 4 }}>
              <CartesianGrid vertical={false} stroke="#edf0f6" />
              <XAxis dataKey="day" interval={0} tickFormatter={(day: string) => day.toUpperCase()} tickLine stroke="#8980b8" axisLine={{ stroke: '#8980b8', strokeWidth: 1.5 }} tick={{ fill: '#0b0f4a', fontSize: 11, fontWeight: 600, letterSpacing: 1 }} />
              <YAxis domain={[0, axis.max]} ticks={axis.ticks} allowDecimals={false} tickLine stroke="#8980b8" axisLine={{ stroke: '#8980b8', strokeWidth: 1.5 }} tick={{ fill: '#0b0f4a', fontSize: 11, fontWeight: 600 }} width={42} />
              <Tooltip formatter={value => [`${Number(value)} ${Number(value) === 1 ? 'job' : 'jobs'}`, 'Jobs']} />
              <Line type="linear" dataKey="jobs" stroke="#06bfd8" strokeWidth={2.5} dot={false} activeDot={{ r: 4, fill: '#06bfd8' }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
