/** The system-wide status badge (same look as StatusBadge in StandardTable), with approval colours. */
export default function ApprovalStatusBadge({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  const tone = ['approved', 'verified', 'refunded', 'confirmed'].includes(normalized)
    ? 'border-green-400 bg-green-50 text-green-700'
    : ['pending', 'requested', 'verifying'].includes(normalized)
      ? 'border-yellow-400 bg-yellow-50 text-yellow-700'
      : ['rejected', 'cancelled'].includes(normalized)
        ? 'border-red-400 bg-red-50 text-red-700'
        : 'border-slate-400 bg-slate-50 text-slate-600';
  return <span className={`inline-flex min-w-24 justify-center rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-wide ${tone}`}>{['requested', 'verifying'].includes(normalized) ? 'Pending' : status}</span>;
}
