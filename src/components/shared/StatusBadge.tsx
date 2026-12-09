interface StatusBadgeProps {
  status: string;
  size?: 'default' | 'xs';
  variant?: 'default' | 'outline' | 'soft' | 'job-order' | 'job-order-payment' | 'job-order-status';
  showDot?: boolean;
}

// Spec bms/0076: one colour per meaning. Grey: not started or neutral. Blue: active or informational.
// Light blue: paused, so it looks switched off. Yellow: a warning or something waiting. Green: success
// or complete. Red: an error or a critical state.
type Tone = 'grey' | 'blue' | 'paused' | 'yellow' | 'green' | 'red';

const TONES: Record<Tone, { bg: string; text: string; dot: string; outline: string; solid: string }> = {
  grey:   { bg: 'bg-slate-100 dark:bg-slate-800',          text: 'text-slate-600 dark:text-slate-300',  dot: 'bg-slate-400',  outline: 'border-slate-400 bg-slate-50 text-slate-600 dark:border-slate-500 dark:bg-slate-800 dark:text-slate-300',      solid: 'border-slate-300 bg-slate-50 text-slate-600 dark:border-slate-500 dark:bg-slate-800 dark:text-slate-300' },
  blue:   { bg: 'bg-blue-100 dark:bg-blue-900/30',         text: 'text-blue-700 dark:text-blue-400',    dot: 'bg-blue-500',   outline: 'border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-400 dark:bg-blue-900/30 dark:text-blue-400',        solid: 'border-blue-500 bg-blue-100 text-blue-700 dark:border-blue-400 dark:bg-blue-900/30 dark:text-blue-400' },
  paused: { bg: 'bg-sky-50 dark:bg-sky-900/20',            text: 'text-sky-500 dark:text-sky-300',      dot: 'bg-sky-300',    outline: 'border-sky-300 bg-sky-50 text-sky-500 dark:border-sky-500 dark:bg-sky-900/20 dark:text-sky-300',              solid: 'border-sky-300 bg-sky-50 text-sky-500 dark:border-sky-500 dark:bg-sky-900/20 dark:text-sky-300' },
  yellow: { bg: 'bg-yellow-100 dark:bg-yellow-900/30',     text: 'text-yellow-700 dark:text-yellow-400', dot: 'bg-yellow-500', outline: 'border-yellow-400 bg-yellow-50 text-yellow-700 dark:border-yellow-400 dark:bg-yellow-900/30 dark:text-yellow-400', solid: 'border-yellow-400 bg-yellow-50 text-yellow-700 dark:border-yellow-400 dark:bg-yellow-900/30 dark:text-yellow-400' },
  green:  { bg: 'bg-green-100 dark:bg-green-900/30',       text: 'text-green-700 dark:text-green-400',  dot: 'bg-green-500',  outline: 'border-green-400 bg-green-50 text-green-700 dark:border-green-400 dark:bg-green-900/30 dark:text-green-400',  solid: 'border-green-400 bg-green-100 text-green-700 dark:border-green-400 dark:bg-green-900/30 dark:text-green-400' },
  red:    { bg: 'bg-red-100 dark:bg-red-900/30',           text: 'text-red-700 dark:text-red-400',      dot: 'bg-red-500',    outline: 'border-red-400 bg-red-50 text-red-700 dark:border-red-400 dark:bg-red-900/30 dark:text-red-400',              solid: 'border-red-400 bg-red-50 text-red-700 dark:border-red-400 dark:bg-red-900/30 dark:text-red-400' },
};

const STATUS_TONE: Record<string, Tone> = {
  // Booking
  'For Plotting': 'grey', 'Confirmed': 'blue', 'Scheduled': 'blue', 'Assigned': 'blue',
  'Needs Reschedule': 'yellow', 'For Verification': 'yellow', 'Rescheduled': 'blue',
  'Completed': 'green', 'Cancelled': 'red', 'Discrepancy': 'red',
  // Job order and payment
  'Pending': 'yellow', 'Distributed': 'green', 'Paid': 'green', 'Partial': 'yellow',
  // Fleet and crew
  'Available': 'green', 'In Transit': 'blue', 'On Duty': 'blue', 'Off Duty': 'grey',
  'Under Maintenance': 'yellow', 'Under Repair': 'red', 'On Leave': 'paused', 'Deactivated': 'grey',
  // Schedule
  'Unassigned': 'grey', 'In Progress': 'blue',
  // Arrival
  'On Time': 'green', 'Delayed': 'red',
  // Post-service
  'Pending Review': 'yellow', 'Finalized': 'green', 'Issue Reported': 'red',
  // User and daily sales
  'Active': 'blue', 'Approved': 'green', 'Rejected': 'red', 'Withdrawn': 'grey', 'Inactive': 'grey', 'Submitted': 'green', 'Draft': 'grey',
};

const LABELS: Record<string, string> = { Scheduled: 'Assigned' };

const toneOf = (status: string) => TONES[STATUS_TONE[status] ?? 'grey'];
const JOB_ORDER_FALLBACK = TONES.grey.solid;

export default function StatusBadge({ status, size = 'default', variant = 'default', showDot = false }: StatusBadgeProps) {
  const tone = toneOf(status);
  const cfg = { ...tone, label: LABELS[status] };
  const padding = size === 'xs' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs';
  if (variant === 'outline') {
    const outlineColor = tone.outline;
    return (
      <span className={`inline-flex items-center ${showDot ? 'gap-1.5' : ''} rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-wide whitespace-nowrap ${outlineColor}`}>
        {showDot && cfg.dot && <span className={`h-2 w-2 shrink-0 rounded-full ${cfg.dot}`} aria-hidden="true" />}
        {cfg.label ?? status}
      </span>
    );
  }
  if (variant === 'job-order' || variant === 'job-order-status' || variant === 'job-order-payment') {
    const jobOrderColor = status in STATUS_TONE ? tone.solid : JOB_ORDER_FALLBACK;
    return (
      <span className={`inline-flex items-center justify-center rounded-full border px-3 py-0.5 text-[10px] font-medium uppercase whitespace-nowrap ${jobOrderColor}`}>
        {cfg.label ?? status}
      </span>
    );
  }
  if (variant === 'soft') {
    return (
      <span className={`inline-flex items-center gap-1.5 rounded-full ${padding} font-semibold shadow-sm ${cfg.bg} ${cfg.text} whitespace-nowrap`}>
        {cfg.dot && <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${cfg.dot}`} />}
        {cfg.label ?? status}
      </span>
    );
  }
  return (
    <span className={`inline-flex items-center gap-1.5 ${padding} font-medium rounded-full ${cfg.bg} ${cfg.text} whitespace-nowrap`}>
      {cfg.dot && <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${cfg.dot}`} />}
      {cfg.label ?? status}
    </span>
  );
}
