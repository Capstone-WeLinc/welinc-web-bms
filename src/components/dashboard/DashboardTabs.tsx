import { useEffect, useRef, type KeyboardEvent } from 'react';
import { DASHBOARD_TABS, type DashboardTab } from '../../lib/dashboardTabs';

export default function DashboardTabs({ active, onChange }: { active: DashboardTab; onChange: (tab: DashboardTab) => void }) {
  const list = useRef<HTMLDivElement>(null);

  // On a narrow screen the bar scrolls sideways; a link to a later tab must still show it as selected.
  useEffect(() => {
    list.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [active]);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const count = DASHBOARD_TABS.length;
    const next = { ArrowRight: (index + 1) % count, ArrowLeft: (index - 1 + count) % count, Home: 0, End: count - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    onChange(DASHBOARD_TABS[next].id);
    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  };

  return (
    <div ref={list} role="tablist" aria-label="Dashboard sections" className="flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-2xl border border-slate-200 bg-slate-100 p-1.5 dark:border-slate-700 dark:bg-slate-800/60">
      {DASHBOARD_TABS.map((tab, index) => (
        <button
          key={tab.id}
          id={`dashboard-tab-${tab.id}`}
          type="button"
          role="tab"
          aria-selected={active === tab.id}
          aria-controls="dashboard-tabpanel"
          tabIndex={active === tab.id ? 0 : -1}
          onClick={() => onChange(tab.id)}
          onKeyDown={(event) => onKeyDown(event, index)}
          className={`shrink-0 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#d4a72c] ${active === tab.id ? 'bg-[#1a1f6e] text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
