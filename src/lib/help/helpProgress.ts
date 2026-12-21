/** Spec bms/0089: the person's help progress, as the booking service stores it. */
export type HelpProgress = { welcomeDismissedAt: string | null; stepsDone: string[]; tipsSeen: string[] };
export type HelpChange = { dismissWelcome: true } | { stepDone: string } | { tipSeen: string };

export const EMPTY_PROGRESS: HelpProgress = { welcomeDismissedAt: null, stepsDone: [], tipsSeen: [] };

/** Applies one change the way the server does: ids are added once, the dismissal keeps its first time. */
export function applyChange(progress: HelpProgress, change: HelpChange, now = new Date()): HelpProgress {
  if ('dismissWelcome' in change) return progress.welcomeDismissedAt ? progress : { ...progress, welcomeDismissedAt: now.toISOString() };
  if ('stepDone' in change) return progress.stepsDone.includes(change.stepDone) ? progress : { ...progress, stepsDone: [...progress.stepsDone, change.stepDone] };
  return progress.tipsSeen.includes(change.tipSeen) ? progress : { ...progress, tipsSeen: [...progress.tipsSeen, change.tipSeen] };
}

/** The Getting started dialog opens by itself only while it is not dismissed and a step is left. */
export function welcomeMayAutoOpen(progress: HelpProgress, stepIds: readonly string[]): boolean {
  return !progress.welcomeDismissedAt && stepIds.some((id) => !progress.stepsDone.includes(id));
}
