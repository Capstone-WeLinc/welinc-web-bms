export type BookingTab = 'bookings' | 'archived';

export default function BookingTabs({ activeTab, onChange }: { activeTab: BookingTab; onChange: (tab: BookingTab) => void }) {
  const tabs: { value: BookingTab; label: string }[] = [
    { value: 'bookings', label: 'Bookings' },
    { value: 'archived', label: 'Archived Bookings' },
  ];

  return (
    <div role="tablist" aria-label="Bookings" className="!-mt-6 inline-flex rounded-2xl border border-slate-200 bg-slate-100 p-1.5">
      {tabs.map(({ value, label }) => (
        <button
          key={value}
          type="button"
          role="tab"
          aria-selected={activeTab === value}
          onClick={() => onChange(value)}
          className={`flex h-10 items-center rounded-xl px-4 py-2 text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]/30 ${activeTab === value ? 'bg-[#1a1f6e] text-white shadow-sm' : 'text-slate-600 hover:text-[#1a1f6e]'}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
