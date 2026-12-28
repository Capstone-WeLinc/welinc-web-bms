import TotalRow from '../shared/TotalRow';
import { useEffect, useState } from 'react';
import type { Booking } from '../../lib/types';
import { PROTECTIVE_MATERIALS, buildCostLines, formatCost, loadMaterialPrices, parseAmount, type CostLine } from './costLines';

// Shared by the new booking wizard, the booking details modal, and the job order modal so their tallies stay identical.
export function CostSummary({ lines, total }: { lines: CostLine[]; total: string }) {
  return (
    <div className="space-y-1.5">
      {lines.map((line, index) => (
        <div key={`${line.label}-${index}`} className="flex justify-between gap-4 text-[14.5px] text-slate-700">
          <span className="min-w-0 break-words">{line.label}</span>
          <span className={`shrink-0 text-right tabular-nums ${line.muted ? 'text-slate-400' : ''}`}>{line.value}</span>
        </div>
      ))}
      <TotalRow value={total} />
    </div>
  );
}

/** Cost summary for a saved booking. Pass `total` when the caller has its own authoritative amount. */
export function BookingCostSummary({ booking, total }: { booking: Booking; total?: number }) {
  const [materials, setMaterials] = useState(PROTECTIVE_MATERIALS);
  const hasMaterials = !!booking.protectiveMaterials?.length;

  useEffect(() => {
    if (!hasMaterials) return;
    let cancelled = false;
    void loadMaterialPrices().then(prices => { if (!cancelled) setMaterials(prices); });
    return () => { cancelled = true; };
  }, [hasMaterials]);

  const amount = total ?? parseAmount(booking.totalAmount || booking.amount) ?? 0;
  return <CostSummary lines={buildCostLines(booking, amount, materials)} total={formatCost(amount)} />;
}
