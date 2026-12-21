import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Filter } from 'lucide-react';
import { DatePicker } from './DatePicker';

/**
 * The one Filters button for BMS list pages (spec bms/0084), laid out like the VMMMS fleet page:
 * a button with a count of active filters that opens a "Filters & sort" panel ending in Clear.
 * Pages put their existing filter values inside it, so filtering itself is unchanged.
 */
export function FilterPanel({ activeCount = 0, onClear, children, label = 'Filters', title = 'Filters & sort', className = '' }: {
  /** Filters currently applied; shown on the button. */
  activeCount?: number;
  onClear: () => void;
  children: ReactNode;
  label?: string;
  title?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number; maxHeight: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const panelId = useId();

  const place = () => {
    const button = buttonRef.current;
    if (!button) return;
    const rect = button.getBoundingClientRect();
    const width = Math.min(window.innerWidth * 0.92, 430);
    const left = Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12));
    const top = rect.bottom + 8;
    setPosition({ top, left, maxHeight: Math.max(240, window.innerHeight - top - 16) });
  };

  useLayoutEffect(() => {
    if (!open) { setPosition(null); return; }
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      const target = event.target as Element | null;
      // The date calendars and any open list render outside the panel; clicking them is still "inside"
      if (buttonRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      if (target?.closest?.('.date-picker-calendar, [data-radix-popper-content-wrapper], [role="listbox"]')) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <div className={`relative ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen(current => !current)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? panelId : undefined}
        aria-label={label}
        className={`inline-flex h-11 items-center gap-2 rounded-xl border px-3 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#070b45] ${open || activeCount > 0 ? 'border-[#070b45] bg-[#f6f8fc] text-[#070b45]' : 'border-[#d8dee8] bg-white text-[#344158] hover:border-[#070b45] hover:bg-slate-50'}`}
      >
        <Filter className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
        <span>{label}</span>
        {activeCount > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#070b45] px-1 text-xs text-white">{activeCount}</span>}
      </button>
      {open && createPortal(
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label="Filter options"
          className="fixed z-50 w-[min(92vw,430px)] overflow-y-auto rounded-xl border border-[#e0e5ee] bg-white p-5 shadow-[0_14px_36px_rgba(15,23,42,0.16)]"
          style={{ top: position?.top ?? 0, left: position?.left ?? 0, maxHeight: position?.maxHeight ?? 320, visibility: position ? 'visible' : 'hidden' }}
        >
          <h3 className="text-lg font-bold uppercase tracking-wide text-[#141827]">{title}</h3>
          <div className="my-4 h-px bg-[#dde3eb]" />
          <div className="space-y-5">{children}</div>
          <div className="mt-5">
            <button
              type="button"
              onClick={() => { setOpen(false); onClear(); }}
              className="h-10 w-full rounded-lg border-2 border-[#070b45] bg-white text-sm font-bold text-[#070b45] transition-colors hover:bg-[#f6f8fc] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#070b45]"
            >Clear</button>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

/** A titled block inside the panel. */
export function FilterSection({ title, children }: { title: string; children: ReactNode }) {
  return <div>
    <p className="text-sm font-semibold uppercase text-black">{title}</p>
    <div className="mt-3">{children}</div>
  </div>;
}

type Option<T extends string> = T | { value: T; label: string };

/**
 * Pick one value from a short list, drawn as the VMMMS checkboxes. Clicking the ticked one goes back to
 * `allValue` (no filter), so the page keeps its single-value filter state.
 */
export function FilterChoice<T extends string>({ options, value, onChange, allValue = 'All' as T, ariaLabel }: {
  options: readonly Option<NoInfer<T>>[];
  value: T;
  onChange: (value: NoInfer<T>) => void;
  allValue?: NoInfer<T>;
  ariaLabel: string;
}) {
  const items = options.map(option => typeof option === 'string' ? { value: option, label: option } : option).filter(item => item.value !== allValue);
  return <div role="group" aria-label={ariaLabel} className="grid gap-3 sm:grid-cols-3">
    {items.map(item => {
      const checked = value === item.value;
      return <label key={item.value} className="flex cursor-pointer items-center gap-2 text-sm text-[#141827] focus-within:rounded focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#070b45]">
        <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 ${checked ? 'border-[#2f7cff] bg-[#eaf2ff]' : 'border-[#cbd3df] bg-white'}`}>
          {checked && <Check className="h-4 w-4 text-[#2f7cff]" strokeWidth={3} aria-hidden="true" />}
        </span>
        <input type="checkbox" className="sr-only" checked={checked} onChange={() => onChange(checked ? allValue : item.value)} />
        {item.label}
      </label>;
    })}
  </div>;
}

/** Pick one value from a long list (garages, truck types, actions), as a dropdown that sits inside the panel. */
export function FilterSelect<T extends string>({ label, options, value, onChange, allValue = 'All' as T, allLabel = 'All' }: {
  label: string;
  options: readonly Option<NoInfer<T>>[];
  value: T;
  onChange: (value: NoInfer<T>) => void;
  allValue?: NoInfer<T>;
  allLabel?: string;
}) {
  const id = useId();
  const items = options.map(option => typeof option === 'string' ? { value: option, label: option } : option);
  return <label htmlFor={id} className="block">
    <span className="text-sm text-[#141827]">{label}</span>
    <span className="relative mt-2 block">
      <select
        id={id}
        value={value}
        onChange={event => onChange(event.target.value as T)}
        className="h-11 w-full appearance-none rounded-lg border border-slate-200 bg-white px-3 pr-9 text-sm font-medium text-slate-700 outline-none focus:ring-2 focus:ring-[#0a0f2e]/20"
      >
        {items.map(item => <option key={item.value} value={item.value}>{item.value === allValue ? allLabel : item.label}</option>)}
      </select>
      <ChevronDown size={16} aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
    </span>
  </label>;
}

/** The two date pickers, as in the VMMMS panel. */
export function FilterDateRange({ from, to, onFromChange, onToChange }: { from: string; to: string; onFromChange: (value: string) => void; onToChange: (value: string) => void }) {
  return <div role="group" aria-label="Date range" className="grid gap-4 sm:grid-cols-2">
    <label className="block">
      <span className="text-sm text-[#141827]">Date From</span>
      <DatePicker className="mt-2" value={from} onChange={onFromChange} max={to || undefined} placeholder="From" popover />
    </label>
    <label className="block">
      <span className="text-sm text-[#141827]">Date To</span>
      <DatePicker className="mt-2" value={to} onChange={onToChange} min={from || undefined} placeholder="To" popover />
    </label>
  </div>;
}
