import axios from "axios";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../../lib/api";
import { useAuthStore } from "../../store/authStore";

type Answer = { itemCode: string; passed: boolean; note?: string };
type Inspection = {
  id: string;
  revision: number;
  driverUserId: string;
  driverId: string;
  vehicleId: string;
  checklistVersion: string;
  checklistSnapshot: { code: string; description: string }[];
  answers: Answer[];
  attested: boolean;
  outcome: "PASS" | "FAIL";
  completedAt: string;
  hold: Hold | null;
  vmmsHandoff: VmmsHandoff | null;
};
type Hold = {
  id: string;
  failedInspectionId: string;
  status: "OPEN" | "CLEARED";
  raisedAt: string;
  clearedBy: string | null;
  clearedAt: string | null;
  clearReason: string | null;
  passingInspectionId: string | null;
};
type VmmsHandoff = {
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
  checklistItems: { code: string; description: string }[];
  assignment: { state: string; driverId: string | null; vehicleId: string | null } | null;
  readiness: "ON_HOLD" | "TRIP_STARTED" | "READY_FOR_START" | "INSPECTION_REQUIRED" | "CHECKLIST_INACTIVE";
  inspections: Inspection[];
  holds: Hold[];
  trip: { id: string; inspectionId: string; driverUserId: string; driverId: string; vehicleId: string; startedAt: string } | null;
};

const dateTime = (value: string) => new Date(value).toLocaleString();
const itemNames = (items: Review["checklistItems"]) => new Map(items.map((item) => [item.code, item.description]));

export function PreTripInspectionReview({ bookingUuid, vehicleLabel, onReassign }: {
  bookingUuid: string;
  vehicleLabel?: string;
  onReassign: () => void;
}) {
  const role = useAuthStore((state) => state.user?.roles.find((item) => item.system === "BMS")?.role);
  const [review, setReview] = useState<Review | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [selectedPassingIds, setSelectedPassingIds] = useState<Record<string, string>>({});
  const [clearingId, setClearingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmCsFollowUpId, setConfirmCsFollowUpId] = useState<string | null>(null);
  const [requestingCsFollowUpId, setRequestingCsFollowUpId] = useState<string | null>(null);
  const [retryingHandoffId, setRetryingHandoffId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const response = await api.get<Review>(`/job-order/${encodeURIComponent(bookingUuid)}/pre-trip-inspections`);
      setReview(response.data);
    } catch (error) {
      setLoadError(
        axios.isAxiosError(error) && error.response?.status === 404
          ? "The local BMS API does not expose the 0070 inspection route. Restart the BMS dispatch service with the current workspace code."
          : error instanceof Error ? error.message : "Unable to load pre-trip inspection history.",
      );
    } finally {
      setLoading(false);
    }
  }, [bookingUuid]);

  useEffect(() => { void load(); }, [load]);

  const descriptions = useMemo(() => itemNames(review?.checklistItems ?? []), [review]);
  const passingInspections = useMemo(() => review?.inspections.filter((inspection) =>
    inspection.outcome === "PASS" && inspection.vehicleId === review.assignment?.vehicleId,
  ) ?? [], [review]);
  const openHolds = review?.holds.filter((hold) => hold.status === "OPEN") ?? [];

  const clearHold = async (hold: Hold, passingInspectionId: string) => {
    if (!reason.trim() || clearingId) return;
    setClearingId(hold.id);
    setActionError(null);
    setNotice(null);
    try {
      await api.post(
        `/job-order/${encodeURIComponent(bookingUuid)}/pre-trip-inspections/${encodeURIComponent(hold.failedInspectionId)}/clear-hold`,
        { passingInspectionId, reason: reason.trim() },
      );
      setReason("");
      setSelectedPassingIds((current) => ({ ...current, [hold.id]: "" }));
      setNotice("Trip-readiness hold cleared and audit details recorded.");
      await load();
    } catch (error) {
      setActionError(
        axios.isAxiosError(error) && error.response?.status === 404
          ? "The local BMS API does not expose the 0070 hold-clear route. Restart the BMS dispatch service with the current workspace code."
          : error instanceof Error ? error.message : "Unable to clear the trip-readiness hold.",
      );
    } finally {
      setClearingId(null);
    }
  };

  const requestCsFollowUp = async (hold: Hold) => {
    if (requestingCsFollowUpId) return;
    setRequestingCsFollowUpId(hold.id);
    setActionError(null);
    setNotice(null);
    try {
      await api.post(
        `/job-order/${encodeURIComponent(bookingUuid)}/pre-trip-inspections/${encodeURIComponent(hold.failedInspectionId)}/request-cs-follow-up`,
        { noReplacementAvailableConfirmed: true },
      );
      setConfirmCsFollowUpId(null);
      setNotice("Booking marked Needs Reschedule and Customer Service was notified internally. Any reschedule requires Admin approval; no customer message was sent and the trip-readiness hold remains open.");
    } catch (error) {
      setActionError(
        axios.isAxiosError(error) && error.response?.status === 404
          ? "The local BMS API does not expose the Customer Service follow-up route. Restart the BMS dispatch service with the current workspace code."
          : error instanceof Error ? error.message : "Unable to mark the booking for rescheduling and notify Customer Service.",
      );
    } finally {
      setRequestingCsFollowUpId(null);
    }
  };

  const retryVmmsHandoff = async (inspectionId: string) => {
    if (retryingHandoffId) return;
    setRetryingHandoffId(inspectionId);
    setActionError(null);
    setNotice(null);
    try {
      await api.post(
        `/job-order/${encodeURIComponent(bookingUuid)}/pre-trip-inspections/${encodeURIComponent(inspectionId)}/retry-vmms-handoff`,
      );
      setNotice("VMMMS handoff retry queued. Acceptance means VMMMS received the evidence, not that Operations resolved the defect.");
      await load();
    } catch (error) {
      setActionError(
        axios.isAxiosError(error) && error.response?.status === 404
          ? "The local BMS API does not expose the VMMMS handoff retry route. Restart the BMS dispatch service with the current workspace code."
          : error instanceof Error ? error.message : "Unable to retry the VMMMS handoff.",
      );
    } finally {
      setRetryingHandoffId(null);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm" aria-labelledby="pre-trip-review-title">
      <h3 id="pre-trip-review-title" className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#1a1f6e]">
        <span aria-hidden="true" className="h-4 w-[3px] rounded-full bg-[#e8b800]" />
        Pre-trip Inspection / Dispatch Readiness
      </h3>
      {loading ? <p className="mt-3 text-sm text-slate-500">Loading inspection history...</p> : null}
      {loadError ? <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{loadError}</p> : null}
      {review && !loading ? (
        <div className="mt-3 space-y-3">
          <div className={`rounded-lg p-3 text-sm ${review.readiness === "ON_HOLD" ? "border border-amber-200 bg-amber-50 text-amber-900" : "border border-slate-200 bg-slate-50 text-slate-700"}`}>
            <p className="font-bold">
              {review.readiness === "ON_HOLD" ? "Trip on hold — vehicle defect found" : `Readiness: ${review.readiness.replace(/_/g, " ").toLowerCase()}`}
            </p>
            <p className="mt-1">
              Trip-readiness holds are independent of booking status. Current vehicle: {vehicleLabel && vehicleLabel !== "Not set"
                ? vehicleLabel
                : review.assignment?.vehicleId ? "Assigned (vehicle details unavailable)" : "No confirmed vehicle assignment"}.
            </p>
            {review.checklist.status === "DRAFT" ? <p className="mt-1 font-semibold">Checklist is a draft and cannot be submitted or used to start a trip.</p> : null}
            {review.trip ? <p className="mt-1">Trip started {dateTime(review.trip.startedAt)}.</p> : null}
          </div>
          {notice ? <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{notice}</p> : null}
          {actionError ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{actionError}</p> : null}
          {openHolds.map((hold) => {
            const failedInspection = review.inspections.find((inspection) => inspection.id === hold.failedInspectionId);
            const eligiblePassing = passingInspections.filter((inspection) =>
              !!failedInspection && new Date(inspection.completedAt) > new Date(failedInspection.completedAt),
            );
            return (
              <article key={hold.id} className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                <p className="font-semibold text-amber-950">Open hold · raised {dateTime(hold.raisedAt)}</p>
                <p className="mt-1 text-sm text-slate-700">
                  {failedInspection
                    ? `Failed inspection recorded ${dateTime(failedInspection.completedAt)}. The trip remains on hold until clearance.`
                    : "Inspection details are unavailable. The trip remains on hold while this hold is reviewed."}
                </p>
                {failedInspection ? (
                  <ul className="mt-2 space-y-2 text-sm text-slate-800">
                    {failedInspection.answers.filter((answer) => !answer.passed).map((answer) => (
                      <li key={answer.itemCode} className="rounded-lg bg-white p-2">
                        <span className="font-semibold">{answer.itemCode.replace(/_/g, " ")}</span>
                        <span className="block text-slate-600">{descriptions.get(answer.itemCode) ?? "Checklist item"}</span>
                        {answer.note ? <span className="mt-1 block">Driver note: {answer.note}</span> : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
                <button
                  type="button"
                  onClick={onReassign}
                  className="mt-3 rounded-lg border border-[#1a1f6e] bg-white px-4 py-2 text-sm font-semibold text-[#1a1f6e] hover:bg-slate-50"
                >
                  Reassign vehicle
                </button>
                <button
                  type="button"
                  disabled={Boolean(requestingCsFollowUpId) || Boolean(clearingId)}
                  onClick={() => setConfirmCsFollowUpId((current) => current === hold.id ? null : hold.id)}
                  className="ml-2 mt-3 rounded-lg border border-amber-700 bg-white px-4 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Mark Needs Reschedule & notify Customer Service
                </button>
                {confirmCsFollowUpId === hold.id ? (
                  <div role="group" aria-label="Confirm Customer Service follow-up" className="mt-2 rounded-lg border border-amber-200 bg-white p-3">
                    <p className="text-sm text-slate-700">
                      Confirm no suitable replacement vehicle is available for this service date. This marks the booking Needs Reschedule and sends an internal notification only; it will not contact the customer or clear the trip hold.
                    </p>
                    <div className="mt-3 flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmCsFollowUpId(null)}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Not now
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(requestingCsFollowUpId)}
                        onClick={() => void requestCsFollowUp(hold)}
                        className="rounded-lg bg-[#1a1f6e] px-3 py-2 text-sm font-semibold text-white hover:bg-[#151b4f] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {requestingCsFollowUpId === hold.id ? "Sending..." : "Confirm and notify CS"}
                      </button>
                    </div>
                  </div>
                ) : null}
                <label className="mt-3 block text-sm font-medium text-slate-700">
                  Passing reinspection for current vehicle
                  <select
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    value={selectedPassingIds[hold.id] ?? ""}
                    onChange={(event) => setSelectedPassingIds((current) => ({ ...current, [hold.id]: event.target.value }))}
                  >
                    <option value="" disabled>
                      {eligiblePassing.length > 0 ? "Select a passing inspection" : "No passing reinspection available"}
                    </option>
                    {eligiblePassing.map((inspection) => (
                      <option key={inspection.id} value={inspection.id}>
                        Passed · Revision {inspection.revision} · {dateTime(inspection.completedAt)}
                      </option>
                    ))}
                  </select>
                  {eligiblePassing.length === 0 ? (
                    <span className="mt-1 block text-xs font-normal text-slate-500">
                      Submit a passing inspection for the currently assigned vehicle after the failed inspection.
                    </span>
                  ) : null}
                </label>
                <label className="mt-3 block text-sm font-medium text-slate-700">
                  Clearance reason<span className="text-red-600"> *</span>
                  <textarea
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    maxLength={1000}
                    rows={2}
                    aria-required="true"
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </label>
                <button
                  type="button"
                  disabled={!selectedPassingIds[hold.id] || !reason.trim() || clearingId !== null}
                  onClick={() => void clearHold(hold, selectedPassingIds[hold.id])}
                  className="mt-3 rounded-lg bg-[#1a1f6e] px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {clearingId === hold.id ? "Clearing..." : "Clear trip hold"}
                </button>
              </article>
            );
          })}
          {review.inspections.length === 0 ? <p className="text-sm text-slate-500">No inspections recorded for this job order.</p> : null}
          <div>
            <p className="mb-2 text-sm font-semibold text-slate-800">Inspection history</p>
            <div className="space-y-2">
              {review.inspections.map((inspection) => {
                const failedCount = inspection.answers.filter((answer) => !answer.passed).length;
                return (
                  <details key={inspection.id} className="overflow-hidden rounded-xl border border-slate-200">
                    <summary className="cursor-pointer bg-slate-50 p-3 text-sm text-slate-800 hover:bg-slate-100">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${inspection.outcome === "PASS" ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`}>
                            {inspection.outcome === "PASS" ? "Passed" : "Defect found"}
                          </span>
                          <span className="font-semibold">Revision {inspection.revision}</span>
                        </div>
                        <span className="text-xs text-slate-600">{dateTime(inspection.completedAt)}</span>
                      </div>
                      <p className="mt-2 text-xs text-slate-600">
                        {inspection.answers.length} checklist items · {failedCount} {failedCount === 1 ? "defect" : "defects"}
                      </p>
                    </summary>
                    <div className="border-t border-slate-200 p-3">
                      <p className="mb-3 text-sm text-slate-700">
                        Driver confirmation: <span className="font-semibold">{inspection.attested ? "Confirmed" : "Not confirmed"}</span>
                      </p>
                      <ul className="space-y-2">
                        {inspection.answers.map((answer) => {
                          const description = inspection.checklistSnapshot.find((item) => item.code === answer.itemCode)?.description;
                          return (
                            <li
                              key={answer.itemCode}
                              className={`rounded-lg border p-3 ${answer.passed ? "border-slate-200 bg-white" : "border-red-200 bg-red-50/60"}`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-semibold capitalize text-slate-800">{answer.itemCode.replace(/_/g, " ").toLowerCase()}</span>
                                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${answer.passed ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`}>
                                  {answer.passed ? "Passed" : "Defect found"}
                                </span>
                              </div>
                              {description ? <p className="mt-1 text-sm leading-5 text-slate-600">{description}</p> : null}
                              {answer.note ? (
                                <p className="mt-2 rounded-md bg-white/80 p-2 text-sm text-red-900">
                                  <span className="font-semibold">Driver note:</span> {answer.note}
                                </p>
                              ) : null}
                            </li>
                          );
                        })}
                      </ul>
                      {inspection.vmmsHandoff ? (
                        <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
                          <p className="font-semibold">VMMMS handoff: {inspection.vmmsHandoff.status}</p>
                          <p className="mt-1 break-all font-mono text-xs text-slate-600">Event {inspection.vmmsHandoff.eventId}</p>
                          {inspection.vmmsHandoff.status === "DELIVERED" ? (
                            <p className="mt-1 text-slate-600">VMMMS accepted the evidence; this is not a defect resolution decision.</p>
                          ) : null}
                          {inspection.vmmsHandoff.blockReason ? <p className="mt-1 text-slate-600">Blocked: {inspection.vmmsHandoff.blockReason}</p> : null}
                          {inspection.vmmsHandoff.lastError ? (
                            <p className="mt-1 text-rose-700">
                              Last delivery error{inspection.vmmsHandoff.lastStatusCode ? ` (${inspection.vmmsHandoff.lastStatusCode})` : ""}: {inspection.vmmsHandoff.lastError}
                            </p>
                          ) : null}
                          {role === "ADMIN" && inspection.vmmsHandoff.status === "FAILED" ? (
                            <button
                              type="button"
                              disabled={retryingHandoffId !== null}
                              onClick={() => void retryVmmsHandoff(inspection.id)}
                              className="mt-2 font-medium text-[#1a1f6e] underline disabled:opacity-50"
                            >
                              {retryingHandoffId === inspection.id ? "Retrying..." : "Retry VMMMS handoff"}
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                      {inspection.hold?.status === "CLEARED" ? (
                        <div className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                          <p className="font-semibold">Trip-readiness hold cleared</p>
                          {inspection.hold.clearedAt ? <p className="mt-1">{dateTime(inspection.hold.clearedAt)}</p> : null}
                          {inspection.hold.clearReason ? <p className="mt-1">Reason: {inspection.hold.clearReason}</p> : null}
                        </div>
                      ) : null}
                    </div>
                  </details>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
