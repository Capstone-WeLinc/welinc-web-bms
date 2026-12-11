import { Fragment, useCallback, useEffect, useState } from 'react';
import { Check, RefreshCw, ShieldAlert, X } from 'lucide-react';
import { approveLicenseRenewal, listLicenseRenewals, rejectLicenseRenewal, type LicenseRenewalRequest } from '../../lib/api/crewService';
import { Textarea } from '../ui/Textarea';

function messageOf(error: unknown) {
  if (error && typeof error === 'object' && 'response' in error) {
    const data = (error as { response?: { data?: { message?: unknown } } }).response?.data;
    if (typeof data?.message === 'string') return data.message;
    if (Array.isArray(data?.message)) return data.message.filter((part): part is string => typeof part === 'string').join('\n');
  }
  return error instanceof Error ? error.message : 'The request could not be completed.';
}

function formatDay(value: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'Not on record';
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-PH', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatSubmitted(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Unknown' : date.toLocaleString('en-PH');
}

export default function LicenseRenewalsPanel() {
  const [items, setItems] = useState<LicenseRenewalRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setItems(await listLicenseRenewals());
    } catch (error) {
      setLoadError(messageOf(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const approve = async (item: LicenseRenewalRequest) => {
    setBusyId(item.id);
    setActionError(null);
    setNotice(null);
    try {
      await approveLicenseRenewal(item.id);
      setNotice(`Approved the renewal for ${item.driverName}.`);
      await load();
    } catch (error) {
      setActionError(messageOf(error));
    } finally {
      setBusyId(null);
    }
  };

  const reject = async (item: LicenseRenewalRequest) => {
    const trimmed = reason.trim();
    if (!trimmed || trimmed.length > 500) {
      setActionError('Enter a rejection reason (500 characters or fewer).');
      return;
    }
    setBusyId(item.id);
    setActionError(null);
    setNotice(null);
    try {
      await rejectLicenseRenewal(item.id, trimmed);
      setRejectingId(null);
      setReason('');
      setNotice(`Returned the renewal request to ${item.driverName}.`);
      await load();
    } catch (error) {
      setActionError(messageOf(error));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <div>
          <h2 className="text-base font-semibold text-[#0b0f4a]">Pending license renewals</h2>
          <p className="mt-0.5 text-sm text-slate-500">Review drivers' new expiry dates before updating the official record.</p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading || busyId !== null}
          aria-label="Refresh license renewal requests"
          className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Refresh
        </button>
      </header>

      {notice && <p role="status" className="border-b border-emerald-100 bg-emerald-50 px-4 py-2 text-sm text-emerald-800">{notice}</p>}
      {actionError && <p role="alert" className="border-b border-red-100 bg-red-50 px-4 py-2 text-sm text-red-700">{actionError}</p>}

      {loadError ? (
        <div className="flex min-h-36 flex-col items-center justify-center px-5 text-center">
          <ShieldAlert className="mb-2 h-7 w-7 text-amber-600" aria-hidden="true" />
          <p className="text-sm text-slate-700">Could not load license renewal requests: {loadError}</p>
          <button type="button" onClick={() => void load()} className="mt-3 rounded-lg bg-[#030848] px-4 py-2 text-sm font-medium text-white">Retry</button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                <th scope="col" className="px-4 py-3">Driver</th>
                <th scope="col" className="px-4 py-3">Current expiry</th>
                <th scope="col" className="px-4 py-3">Proposed expiry</th>
                <th scope="col" className="px-4 py-3">Submitted</th>
                <th scope="col" className="px-4 py-3 text-center">Review</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={5} className="px-4 py-12 text-center text-slate-500">Loading requests...</td></tr>
              ) : items.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-12 text-center text-slate-500">There are no license renewals awaiting review.</td></tr>
              ) : items.map(item => (
                <Fragment key={item.id}>
                  <tr className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 font-medium text-slate-900">{item.driverName}</td>
                    <td className="px-4 py-3 tabular-nums text-slate-700">{formatDay(item.currentExpiry)}</td>
                    <td className="px-4 py-3 tabular-nums font-semibold text-slate-900">{formatDay(item.proposedExpiry)}</td>
                    <td className="px-4 py-3 text-slate-600">{formatSubmitted(item.requestedAt)}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => void approve(item)}
                          disabled={busyId !== null}
                          aria-label={`Approve renewal for ${item.driverName}`}
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                        >
                          <Check className="h-4 w-4" aria-hidden="true" /> Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => { setRejectingId(item.id); setReason(''); setActionError(null); }}
                          disabled={busyId !== null}
                          aria-label={`Reject renewal for ${item.driverName}`}
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-200 px-3 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                        >
                          <X className="h-4 w-4" aria-hidden="true" /> Return
                        </button>
                      </div>
                    </td>
                  </tr>
                  {rejectingId === item.id && (
                    <tr>
                      <td colSpan={5} className="bg-slate-50 px-4 py-4">
                        <label htmlFor={`renewal-reason-${item.id}`} className="mb-1.5 block text-sm font-medium text-slate-800">Reason to return to {item.driverName}</label>
                        <Textarea
                          id={`renewal-reason-${item.id}`}
                          value={reason}
                          onChange={event => setReason(event.target.value)}
                          maxLength={500}
                          rows={3}
                          placeholder="Explain what needs to be corrected"
                          className="w-full rounded-lg border border-slate-300 text-sm focus-visible:ring-[#1a1f6e]/20"
                        />
                        <div className="mt-2 flex items-center justify-between gap-3">
                          <span className="text-xs text-slate-500">{reason.length}/500</span>
                          <div className="flex gap-2">
                            <button type="button" onClick={() => { setRejectingId(null); setReason(''); }} disabled={busyId !== null} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 disabled:opacity-50">Cancel</button>
                            <button type="button" onClick={() => void reject(item)} disabled={busyId !== null || !reason.trim()} className="rounded-lg bg-red-700 px-3 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-50">Return with reason</button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
