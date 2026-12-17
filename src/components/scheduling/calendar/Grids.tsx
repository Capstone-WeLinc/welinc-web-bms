import type { ScheduleEntry } from '../../../lib/types';
import { maintenanceLabel, type MaintenanceBlock } from '../ScheduleCalendar';
import { blocksOverlap, dateOf, HOUR_HEIGHT, hourRange, monthKeys, periodKeys, periodTitle } from './calendarLogic';
import { bookingLabel, startMinutes, statusLabel, timeLabel, toneOf } from './entries';

const MAX_SHOWN = 2;
const focusClass = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]/40';
const moreClass = `rounded px-1.5 py-0.5 text-left text-xs font-semibold text-[#1a1f6e] hover:underline ${focusClass}`;

type GridProps = {
  anchor: string;
  today: string;
  byDate: Map<string, ScheduleEntry[]>;
  getConflicts: (entry: ScheduleEntry) => string[];
  maintenanceBlocks: MaintenanceBlock[];
  onOpen: (entry: ScheduleEntry) => void;
  onMore: (date: string) => void;
  onSelectDate: (date: string) => void;
};

const blocksOn = (blocks: MaintenanceBlock[], key: string) => blocks.filter(block => block.startDate <= key && key <= block.endDate);

function Maintenance({ block }: { block: MaintenanceBlock }) {
  return (
    <span title={`${block.plateNumber}: ${maintenanceLabel(block)}`} className="block truncate rounded-md border-l-[3px] border-slate-500 bg-slate-100 px-1.5 py-1 text-[11px] font-semibold text-slate-700">
      {block.plateNumber} maintenance
    </span>
  );
}

export function MonthGrid({ anchor, today, byDate, getConflicts, maintenanceBlocks, onOpen, onMore, onSelectDate }: GridProps) {
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[840px]">
        <div className="grid grid-cols-7 bg-[#1a1f6e]">
          {['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map(day => <div key={day} className="py-3 text-center text-xs font-semibold tracking-wide text-white">{day}</div>)}
        </div>
        <div className="grid auto-rows-fr grid-cols-7 border-l border-slate-200">
          {monthKeys(anchor).map(key => {
            const entries = byDate.get(key) ?? [];
            const inMonth = key.slice(0, 7) === anchor.slice(0, 7);
            const tones = entries.map(entry => toneOf(entry, getConflicts(entry)));
            const badge = tones.find(tone => tone.key === 'reschedule') ?? tones.find(tone => tone.key === 'unassigned') ?? tones[0];
            return (
              <div key={key} className="min-h-[150px] min-w-0 space-y-1 border-b border-r border-slate-200 p-1.5">
                <div className="flex items-center justify-between gap-1">
                  <button type="button" aria-label={periodTitle('day', key)} aria-current={key === today ? 'date' : undefined} onClick={() => onSelectDate(key)} className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold tabular-nums ${focusClass} ${key === today ? 'bg-[#1a1f6e] text-white' : inMonth ? 'text-slate-900' : 'text-slate-400'}`}>
                    {dateOf(key).getDate()}
                  </button>
                  {badge && <span title={`${entries.length} bookings`} className={`rounded-full px-2 text-xs font-semibold tabular-nums ${badge.badge}`}>{entries.length}</span>}
                </div>
                {blocksOn(maintenanceBlocks, key).map(block => <Maintenance key={block.id} block={block} />)}
                {entries.slice(0, MAX_SHOWN).map((entry, index) => (
                  <button key={entry.id} type="button" onClick={() => onOpen(entry)} title={`${timeLabel(entry)} · ${entry.client} (${statusLabel(entry)})`} aria-label={bookingLabel(entry, getConflicts(entry))} className={`block w-full truncate rounded-md border-l-[3px] px-1.5 py-1.5 text-left text-xs text-slate-800 hover:brightness-95 ${focusClass} ${tones[index].chip}`}>
                    <span className="font-semibold tabular-nums">{timeLabel(entry)}</span> · {entry.client}
                  </button>
                ))}
                {entries.length > MAX_SHOWN && <button type="button" onClick={() => onMore(key)} className={moreClass}>+{entries.length - MAX_SHOWN} more</button>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function TimeGrid({ view, anchor, today, byDate, getConflicts, maintenanceBlocks, onOpen, onMore, onSelectDate }: GridProps & { view: 'week' | 'day' }) {
  const days = periodKeys(view, anchor);
  const columns = days.map(key => {
    const entries = byDate.get(key) ?? [];
    const shown = entries.slice(0, MAX_SHOWN);
    return {
      key,
      timed: shown.filter(entry => startMinutes(entry) !== undefined),
      untimed: shown.filter(entry => startMinutes(entry) === undefined),
      hidden: entries.length - shown.length,
    };
  });
  const { start, end } = hourRange(columns.flatMap(column => column.timed.map(entry => startMinutes(entry)!)));
  const hours = Array.from({ length: end - start }, (_, index) => start + index);
  const template = { gridTemplateColumns: `72px repeat(${days.length}, minmax(0, 1fr))` };
  const hasTopRow = columns.some(column => column.untimed.length || blocksOn(maintenanceBlocks, column.key).length);

  const card = (entry: ScheduleEntry) => {
    const conflicts = getConflicts(entry);
    const tone = toneOf(entry, conflicts);
    return (
      <button type="button" onClick={() => onOpen(entry)} title={`${timeLabel(entry)} · ${entry.client} (${statusLabel(entry)})`} aria-label={bookingLabel(entry, conflicts)} className={`flex h-full w-full flex-col items-start overflow-hidden rounded-lg border-l-4 text-left hover:brightness-95 ${focusClass} ${tone.chip} ${view === 'day' ? 'gap-1 p-4' : 'gap-0.5 p-2'}`}>
        <span className={`line-clamp-3 w-full break-words font-semibold ${view === 'day' ? `text-base ${tone.text}` : 'text-xs text-slate-900'}`}>{entry.client}</span>
        <span className={`text-xs tabular-nums ${tone.text}`}>{timeLabel(entry)}{view === 'day' && ` · ${statusLabel(entry)}`}</span>
      </button>
    );
  };

  return (
    <div className="overflow-x-auto">
      <div className={view === 'week' ? 'min-w-[780px]' : 'min-w-[520px]'}>
        {view === 'week' && (
          <div className="mb-4 grid rounded-lg bg-[#1a1f6e] py-2 text-center text-white" style={template}>
            <span />
            {days.map(key => (
              <button key={key} type="button" aria-label={periodTitle('day', key)} aria-current={key === today ? 'date' : undefined} onClick={() => onSelectDate(key)} className={`rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e8b800] ${key === today ? 'text-[#e8b800]' : ''}`}>
                <span className="block text-xl font-bold tabular-nums">{dateOf(key).getDate()}</span>
                <span className="block text-sm">{dateOf(key).toLocaleDateString('en-US', { weekday: 'long' })}</span>
              </button>
            ))}
          </div>
        )}
        {hasTopRow && (
          <div className="mb-3 grid" style={template}>
            <span />
            {columns.map(column => (
              <div key={column.key} className="min-w-0 space-y-1 px-1">
                {blocksOn(maintenanceBlocks, column.key).map(block => <Maintenance key={block.id} block={block} />)}
                {column.untimed.map(entry => <div key={entry.id}>{card(entry)}</div>)}
              </div>
            ))}
          </div>
        )}
        <div className="grid pt-2" style={template}>
          <div>
            {hours.map(hour => (
              <div key={hour} className="relative text-xs text-slate-500" style={{ height: HOUR_HEIGHT }}>
                <span className="absolute -top-2">{`${hour % 12 || 12}:00 ${hour >= 12 ? 'PM' : 'AM'}`}</span>
              </div>
            ))}
          </div>
          {columns.map(column => {
            const times = column.timed.map(entry => startMinutes(entry)!);
            const shared = times.length === 2 && blocksOverlap(times[0], times[1]);
            const top = (minutes: number) => ((minutes - start * 60) / 60) * HOUR_HEIGHT;
            return (
              <div key={column.key} className={`relative min-w-0 ${view === 'week' ? 'border-l border-slate-200' : ''}`} style={{ height: hours.length * HOUR_HEIGHT }}>
                {hours.map(hour => <div key={hour} aria-hidden="true" className="border-t border-slate-200" style={{ height: HOUR_HEIGHT }} />)}
                {column.timed.map((entry, index) => (
                  <div key={entry.id} className="absolute p-1" style={{ top: top(times[index]), height: HOUR_HEIGHT, left: shared ? `${index * 50}%` : 0, width: shared ? '50%' : '100%' }}>
                    {card(entry)}
                  </div>
                ))}
                {view === 'week' && column.hidden > 0 && (
                  <button type="button" onClick={() => onMore(column.key)} className={`absolute left-1 ${moreClass}`} style={{ top: times.length ? top(Math.max(...times)) + HOUR_HEIGHT : 4 }}>
                    +{column.hidden} more
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
