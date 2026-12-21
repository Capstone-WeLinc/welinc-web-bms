import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/Dialog';
import { useHelp } from './helpContext';

/** Spec bms/0089: the first places to look, ticked as you open them. Got it puts it away for good. */
export default function GettingStartedDialog() {
  const help = useHelp();
  if (!help) return null;
  const { steps, progress, intro, welcomeOpen, closeWelcome, dismissWelcome } = help;
  const done = steps.filter((step) => progress.stepsDone.includes(step.id)).length;

  return (
    <Dialog open={welcomeOpen} onOpenChange={(open) => { if (!open) closeWelcome(); }}>
      <DialogContent aria-describedby="getting-started-intro" className="w-[calc(100%-2rem)] max-w-md rounded-2xl border-0 bg-white p-0 shadow-xl">
        <div className="space-y-1 px-5 pt-5">
          <DialogTitle className="text-lg font-semibold text-[#0f172a]">Getting started</DialogTitle>
          <DialogDescription id="getting-started-intro" className="text-sm text-[#5b6779]">{intro}</DialogDescription>
        </div>
        <ul className="divide-y divide-[#e2e8f0] px-5">
          {steps.map((step) => {
            const isDone = progress.stepsDone.includes(step.id);
            return (
              <li key={step.id} className="flex items-center gap-3 py-3">
                <span aria-hidden="true" className={`flex size-5 shrink-0 items-center justify-center rounded-full border ${isDone ? 'border-[#1a1f6e] bg-[#1a1f6e] text-white' : 'border-[#94a3b8]'}`}>
                  {isDone && <Check className="size-3" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-[#0f172a]">{step.title}{isDone && <span className="sr-only"> (done)</span>}</p>
                  <p className="text-xs text-[#5b6779]">{step.line}</p>
                </div>
                <Link to={step.to} onClick={closeWelcome} className="shrink-0 rounded-md px-2 py-1.5 text-sm font-medium text-[#1a1f6e] outline-none hover:bg-[#eef1f6] focus-visible:ring-2 focus-visible:ring-[#1a1f6e]">Open</Link>
              </li>
            );
          })}
        </ul>
        <div className="flex items-center justify-between gap-3 border-t border-[#e2e8f0] px-5 py-3">
          <p className="text-xs tabular-nums text-[#5b6779]">{done} of {steps.length} done</p>
          <button type="button" onClick={dismissWelcome} className="min-h-[44px] rounded-lg bg-[#1a1f6e] px-4 text-sm font-medium text-white outline-none hover:bg-[#141860] focus-visible:ring-2 focus-visible:ring-[#1a1f6e] focus-visible:ring-offset-2">Got it</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
