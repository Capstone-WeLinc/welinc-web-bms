import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { weekBookingAxis, weekBookingPoints, type WeekBookings } from './bookingsThisWeek';

export default function BookingsThisWeekChart({ week }: { week: WeekBookings }) {
  const points = weekBookingPoints(week);
  const highest = Math.max(...points.map(point => point.count));
  const axis = weekBookingAxis(highest);
  const ariaLabel = `Bookings this week. ${points.map(point => `${point.day}: ${point.count} ${point.count === 1 ? 'booking' : 'bookings'}`).join('; ')}.`;

  return (
    <section className="overflow-hidden rounded-none border border-slate-200 bg-white px-5 pb-3 pt-4 shadow-sm" aria-labelledby="bookings-this-week-title" data-testid="bookings-this-week-chart">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="bookings-this-week-title" className="text-lg font-medium text-slate-900">Booking this week</h2>
      </div>
      <div className="h-[230px] w-full" role="img" aria-label={ariaLabel}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 22, right: 16, bottom: 0, left: 4 }}>
            <CartesianGrid vertical={false} stroke="#edf0f6" />
            <XAxis dataKey="day" interval={0} tickLine stroke="#8980b8" axisLine={{ stroke: '#8980b8', strokeWidth: 1.5 }} tick={{ fill: '#0b0f4a', fontSize: 11, fontWeight: 600, letterSpacing: 1 }} />
            <YAxis domain={[0, axis.max]} ticks={axis.ticks} allowDecimals={false} tickLine stroke="#8980b8" axisLine={{ stroke: '#8980b8', strokeWidth: 1.5 }} tick={{ fill: '#0b0f4a', fontSize: 11, fontWeight: 600 }} width={42} />
            <Tooltip formatter={value => [`${Number(value)} ${Number(value) === 1 ? 'booking' : 'bookings'}`, 'Bookings']} />
            <Line type="linear" dataKey="count" stroke="#06bfd8" strokeWidth={2.5} dot={false} activeDot={{ r: 4, fill: '#06bfd8' }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
