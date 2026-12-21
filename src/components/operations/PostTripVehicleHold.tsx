import axios from "axios";
import { useCallback, useEffect, useState } from "react";
import { api } from "../../lib/api";
import {
  canRetryHandoff, clearState, hasNothingToShow, holdVehicleScope, shortReference, type PostTripVehicleHold as Hold,
} from "../../lib/post-trip-hold";
import { useAuthStore } from "../../store/authStore";

// Spec bms/0085: the post-trip inspection for this job order's trip, and any open post-trip hold on the
// vehicle. A hold blocks the vehicle's next trip start; VMMMS cannot clear it.
type Answer = { itemCode: string; passed: boolean; note?: string };
type Handoff = {
  eventId: string;
  status: "BLOCKED" | "PENDING" | "DELIVERED" | "FAILED";
  blockReason: string | null;
  attempts: number;
  lastStatusCode: number | null;
  lastError: string | null;
  deliveredAt: string | null;
  createdAt: string;
};
type Review = {
  checklist: { status: "DRAFT" | "ACTIVE"; version: string };
  assignedVehicleId: string | null;
  tripVehicleId: string | null;
  inspection: {
    id: string;
    tripId: string;
    vehicleId: string;
    checklistVersion: string;
    answers: Answer[];
    outcome: "PASS" | "FAIL";
    completedAt: string;
    vmmsHandoff: Handoff | null;
  } | null;
  vehicleHolds: Hold[];
};

const dateTime = (value: string) => new Date(value).toLocaleString();
const itemName = (code: string) => code.replace(/_/g, " ").toLowerCase();

export function PostTripVehicleHold({ bookingUuid, vehicleLabel }: { bookingUuid: string; vehicleLabel?: string }) {
  const role = useAuthStore((state) => state.user?.roles.find((item) => item.system === "BMS")?.role);
  const [review, setReview] = useState<Review | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [clearingId, setClearingId] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const response = await api.get<Review>(`/job-order/${encodeURIComponent(bookingUuid)}/post-trip`);
      setReview(response.data);
    } catch (error) {
      // An API without the post-trip routes simply has nothing to show here.
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        setReview(null);
        return;
      }
      setLoadError(error instanceof Error ? error.message : "Unable to load the post-trip inspection.");
    }
  }, [bookingUuid]);

  useEffect(() => { void load(); }, [load]);

  const clearHold = async (hold: Hold) => {
    const state = clearState(hold, reasons[hold.id] ?? "");
    if (!state.canClear || clearingId) return;
    setClearingId(hold.id);
    setActionError(null);
    setNotice(null);
    try {
      await api.post(`/job-order/post-trip-holds/${encodeURIComponent(hold.id)}/clear`, {
        passingInspectionId: state.passingInspectionId,
        reason: (reasons[hold.id] ?? "").trim(),
      });
      setReasons((current) => ({ ...current, [hold.id]: "" }));
      setNotice("Vehicle hold cleared and audit details recorded.");
      await load();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Unable to clear the vehicle hold.");
    } finally {
      setClearingId(null);
    }
  };

  const retryHandoff = async (inspectionId: string) => {
    if (retrying) return;
    setRetrying(true);
    setActionError(null);
    setNotice(null);
    try {
      await api.post(`/job-order/${encodeURIComponent(bookingUuid)}/post-trip-inspections/${encodeURIComponent(inspectionId)}/retry-vmms-handoff`);
      setNotice("VMMMS handoff retry queued. Acceptance means VMMMS received the evidence, not that Operations resolved the defect.");
      await load();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Unable to retry the VMMMS handoff.");
    } finally {
      setRetrying(false);
    }
  };

  if (loadError) {
    return <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{loadError}</p>;
  }
  if (!review || hasNothingToShow(review)) return null;

  const inspection = review.inspection;
  const failed = inspection?.answers.filter((answer) => !answer.passed) ?? [];

  return (
    <section className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm" aria-labelledby="post-trip-review-title">
      <h3 id="post-trip-review-title" className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#1a1f6e]">
        <span aria-hidden="true" className="h-4 w-[3px] rounded-full bg-[#e8b800]" />
        Post-trip Inspection / Vehicle Hold
      </h3>
      <div className="mt-3 space-y-3">
        {notice ? <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{notice}</p> : null}
        {actionError ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{actionError}</p> : null}

        {review.vehicleHolds.map((hold) => {
          const scope = holdVehicleScope(hold, review);
          const reason = reasons[hold.id] ?? "";
          const state = clearState(hold, reason);
          return (
            <article key={hold.id} className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
              <p className="font-semibold text-amber-950">Vehicle on hold — post-trip defect · raised {dateTime(hold.raisedAt)}</p>
              <p className="mt-1 text-sm text-slate-700">
                {scope === "ASSIGNED"
                  ? `This hold is on the assigned vehicle${vehicleLabel && vehicleLabel !== "Not set" ? ` (${vehicleLabel})` : ""}. It cannot start a trip until the hold is cleared.`
                  : scope === "TRIP"
                    ? "This hold is on the vehicle that made this trip, which is no longer the assigned vehicle."
                    : "This hold is on another vehicle."}{" "}
                The completed trip is not changed. Originating trip {shortReference(hold.tripId)}.
              </p>
              <ul className="mt-2 space-y-2 text-sm text-slate-800">
                {hold.failedItems.map((item) => (
                  <li key={item.itemCode} className="rounded-lg bg-white p-2">
                    <span className="font-semibold capitalize">{itemName(item.itemCode)}</span>
                    {item.note ? <span className="mt-1 block">Driver note: {item.note}</span> : null}
                  </li>
                ))}
              </ul>
              <p className={`mt-3 text-sm ${hold.clearingInspectionId ? "text-emerald-800" : "text-slate-600"}`}>
                {hold.clearingInspectionId
                  ? "A passing pre-trip inspection for this vehicle was submitted after the hold was raised."
                  : "Clearing needs a passing pre-trip inspection for this vehicle, submitted after the hold was raised and still the latest."}
              </p>
              <label className="mt-3 block text-sm font-medium text-slate-700">
                Clearance reason<span className="text-red-600"> *</span>
                <textarea
                  value={reason}
                  onChange={(event) => setReasons((current) => ({ ...current, [hold.id]: event.target.value }))}
                  maxLength={1000}
                  rows={2}
                  aria-required="true"
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </label>
              <button
                type="button"
                disabled={!state.canClear || clearingId !== null}
                onClick={() => void clearHold(hold)}
                className="mt-3 rounded-lg bg-[#1a1f6e] px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {clearingId === hold.id ? "Clearing..." : "Clear vehicle hold"}
              </button>
            </article>
          );
        })}

        {inspection ? (
          <details className="overflow-hidden rounded-xl border border-slate-200" open={inspection.outcome === "FAIL" && review.vehicleHolds.length === 0}>
            <summary className="cursor-pointer bg-slate-50 p-3 text-sm text-slate-800 hover:bg-slate-100">
              <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${inspection.outcome === "PASS" ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`}>
                {inspection.outcome === "PASS" ? "Passed" : "Defect found"}
              </span>
              <span className="ml-2 font-semibold">Post-trip inspection</span>
              <span className="ml-2 text-xs text-slate-600">{dateTime(inspection.completedAt)} · {inspection.answers.length} checks · {failed.length} {failed.length === 1 ? "defect" : "defects"}</span>
            </summary>
            <div className="border-t border-slate-200 p-3">
              {failed.length === 0 ? <p className="text-sm text-slate-600">No defects were found after this trip.</p> : (
                <ul className="space-y-2">
                  {failed.map((answer) => (
                    <li key={answer.itemCode} className="rounded-lg border border-red-200 bg-red-50/60 p-3 text-sm">
                      <span className="font-semibold capitalize text-slate-800">{itemName(answer.itemCode)}</span>
                      {answer.note ? <p className="mt-1 text-red-900"><span className="font-semibold">Driver note:</span> {answer.note}</p> : null}
                    </li>
                  ))}
                </ul>
              )}
              {inspection.vmmsHandoff ? (
                <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
                  <p className="font-semibold">VMMMS handoff: {inspection.vmmsHandoff.status}</p>
                  <p className="mt-1 text-slate-600">
                    Attempts: {inspection.vmmsHandoff.attempts}
                    {inspection.vmmsHandoff.lastStatusCode ? ` · last HTTP ${inspection.vmmsHandoff.lastStatusCode}` : ""}
                    {inspection.vmmsHandoff.deliveredAt ? ` · delivered ${dateTime(inspection.vmmsHandoff.deliveredAt)}` : ""}
                  </p>
                  {inspection.vmmsHandoff.status === "DELIVERED" ? (
                    <p className="mt-1 text-slate-600">VMMMS accepted the evidence; this is not a defect resolution decision and does not clear the vehicle hold.</p>
                  ) : null}
                  {inspection.vmmsHandoff.blockReason ? <p className="mt-1 text-slate-600">Blocked: {inspection.vmmsHandoff.blockReason}</p> : null}
                  {inspection.vmmsHandoff.lastError ? (
                    <p className="mt-1 text-rose-700">Last delivery error: {inspection.vmmsHandoff.lastError}</p>
                  ) : null}
                  {canRetryHandoff(role, inspection.vmmsHandoff.status) ? (
                    <button
                      type="button"
                      disabled={retrying}
                      onClick={() => void retryHandoff(inspection.id)}
                      className="mt-2 font-medium text-[#1a1f6e] underline disabled:opacity-50"
                    >
                      {retrying ? "Retrying..." : "Retry VMMMS handoff"}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          </details>
        ) : null}
      </div>
    </section>
  );
}
