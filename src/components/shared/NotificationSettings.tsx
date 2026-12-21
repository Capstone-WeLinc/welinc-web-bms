import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, RotateCcw } from 'lucide-react';
import { api } from '../../lib/api';
import { desktopNotificationState, setDesktopNotifications, type DesktopNotificationState } from '../../lib/desktopPopups';

/** Notification settings inside the bell (spec bms/0077), laid out like the VMMMS panel. */
type Category = { key: string; group: string; label: string; description: string; required: boolean; enabled: boolean };
type Preferences = { categories: Category[] };

const RING = 'outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]';

const DESKTOP_NOTES: Record<DesktopNotificationState, string> = {
  unsupported: 'This browser cannot show desktop notifications.',
  denied: "Your browser blocks desktop notifications. Allow them in this site's browser settings, then turn this on again.",
  off: 'New BMS notifications appear on your desktop while this tab is in the background. This setting applies to this browser.',
  on: 'New BMS notifications appear on your desktop while this tab is in the background. This setting applies to this browser.',
};

function Switch({ checked, disabled, label, onChange }: { checked: boolean; disabled: boolean; label: string; onChange: (checked: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${RING} ${checked ? 'border-[#1a1f6e] bg-[#1a1f6e]' : 'border-[#e2e8f0] bg-[#f1f5f9]'}`}
    >
      <span className={`size-4 rounded-full bg-white shadow-sm transition-transform ${checked ? 'translate-x-6' : 'translate-x-1'}`} />
    </button>
  );
}

export default function NotificationSettings({ onBack, onChanged }: { onBack: () => void; onChanged: () => void }) {
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const [desktop, setDesktop] = useState<DesktopNotificationState>(desktopNotificationState);

  const load = useCallback(() => {
    setError('');
    api.get<Preferences>('/notifications/preferences')
      .then(({ data }) => setCategories(data.categories))
      .catch(() => setError('Notification settings could not be loaded.'));
  }, []);
  useEffect(load, [load]);

  const save = async (request: () => Promise<{ data: Preferences }>, message: string) => {
    setSaving(true);
    setError('');
    setSaved('');
    try {
      const { data } = await request();
      setCategories(data.categories);
      setSaved(message);
      onChanged();
    } catch {
      setError('Notification setting could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const toggleDesktop = (enabled: boolean) => {
    void setDesktopNotifications(enabled).then(setDesktop).catch(() => setDesktop(desktopNotificationState()));
  };

  const groups = [...new Set((categories ?? []).map((item) => item.group))];

  return (
    <section aria-label="Notification settings" className="flex h-full min-h-0 flex-col text-left">
      <header className="flex shrink-0 items-center gap-2 border-b border-[#eef1f6] px-3 py-3 pr-14 sm:pr-3">
        <button type="button" onClick={onBack} aria-label="Back to notifications" className={`inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-[#5b6779] hover:bg-[#eef1f6] ${RING}`}>
          <ArrowLeft aria-hidden="true" className="size-5" />
        </button>
        <h2 className="min-w-0 flex-1 text-lg font-semibold text-[#0f172a]">Notification settings</h2>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-1">
        {error && (
          <p role="alert" className="px-4 pt-3 text-sm text-[#b42318]">
            {error}{' '}
            <button type="button" className="font-semibold underline" onClick={load}>Try again</button>
          </p>
        )}
        {!categories && !error && <p role="status" className="px-4 pt-3 text-sm text-[#5b6779]">Loading notification settings...</p>}
        {groups.map((group) => (
          <div key={group} role="group" aria-label={group}>
            <div className="flex items-end gap-3 px-4 pb-1 pt-4 text-xs text-[#5b6779]">
              <h3 className="flex-1 font-semibold">{group}</h3>
              <span aria-hidden="true" className="w-11 text-center">Bell</span>
            </div>
            <ul>
              {categories!.filter((item) => item.group === group).map((item) => (
                <li key={item.key} className="flex items-start gap-3 border-b border-[#eef1f6] px-4 py-3 last:border-b-0">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-[#0f172a]">{item.label}</p>
                    <p className="mt-0.5 text-xs leading-5 text-[#5b6779]">{item.description}{item.required && ' Always on.'}</p>
                  </div>
                  <Switch
                    checked={item.enabled}
                    disabled={item.required || saving}
                    label={`Bell for ${item.label.toLowerCase()}`}
                    onChange={(enabled) => void save(() => api.put<Preferences>(`/notifications/preferences/${item.key}`, { enabled }), 'Notification preference saved.')}
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}
        <div role="group" aria-label="This browser">
          <h3 className="px-4 pb-1 pt-4 text-xs font-semibold text-[#5b6779]">This browser</h3>
          <div className="flex items-start gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm text-[#0f172a]">Desktop notifications</p>
              <p className="mt-0.5 text-xs leading-5 text-[#5b6779]">{DESKTOP_NOTES[desktop]}</p>
            </div>
            <Switch checked={desktop === 'on'} disabled={desktop === 'unsupported' || desktop === 'denied'} label="Desktop notifications" onChange={toggleDesktop} />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#eef1f6] px-4 py-3">
          <p role="status" className="text-sm text-[#15803d]">{saved}</p>
          <button
            type="button"
            disabled={saving || !categories?.some((item) => !item.enabled)}
            onClick={() => void save(() => api.post<Preferences>('/notifications/preferences/reset'), 'Notification settings reset to defaults.')}
            className={`inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-[#1a1f6e] hover:bg-[#eef1f6] disabled:cursor-not-allowed disabled:opacity-50 ${RING}`}
          >
            <RotateCcw aria-hidden="true" className="size-4" />
            Reset to defaults
          </button>
        </div>
      </div>
    </section>
  );
}
