import { useEffect, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router-dom';
import { TriangleAlert } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../../ui/Dialog';
import { confirmStore } from './confirm';

const BUTTON = 'inline-flex h-10 items-center justify-center rounded-lg px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e] focus-visible:ring-offset-2';

/** One confirmation queue, drawn like the VRMS confirm dialog (spec bms/0070). */
export function ConfirmProvider() {
  const request = useSyncExternalStore(confirmStore.subscribe, confirmStore.getCurrent, confirmStore.getCurrent);
  const location = useLocation();
  useEffect(() => confirmStore.attachProvider(), []);
  useEffect(() => { confirmStore.cancelAll(); }, [location.pathname, location.search]);
  if (!request) return null;
  const { id, options, opener } = request;
  const words = (
    <div className="flex flex-col gap-1.5 text-center sm:text-left">
      <DialogTitle className="text-base font-semibold leading-snug text-[#0f172a]">{options.title}</DialogTitle>
      <DialogDescription className={options.description ? 'text-sm text-[#475569]' : 'sr-only'}>{options.description ?? options.title}</DialogDescription>
    </div>
  );
  return (
    <Dialog key={id} open onOpenChange={(open) => { if (!open) confirmStore.settle(id, false); }}>
      <DialogContent hideCloseButton
        className="!z-[130] w-[calc(100%-2rem)] max-w-lg gap-4 !rounded-3xl border-0 bg-white p-6 shadow-[0_0_0_1px_rgba(15,20,69,0.08),0_24px_60px_rgba(15,20,69,0.24)]"
        onCloseAutoFocus={(event) => { event.preventDefault(); if (opener?.isConnected) opener.focus(); }}>
        {options.tone === 'warning' ? (
          <div className="flex items-start gap-4">
            <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#e8b800]/20 text-[#93370d]"><TriangleAlert className="size-5" /></span>
            {words}
          </div>
        ) : words}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className={`${BUTTON} border border-slate-200 bg-white text-[#0f172a] hover:bg-[#eef1f6]`} onClick={() => confirmStore.settle(id, false)}>{options.cancelText ?? 'Cancel'}</button>
          <button type="button" className={`${BUTTON} ${options.tone === 'destructive' ? 'text-[#b42318] hover:bg-[#fef3f2]' : 'bg-[#1a1f6e] text-white hover:bg-[#141a6b]'}`} onClick={() => confirmStore.settle(id, true)}>{options.confirmText ?? 'Confirm'}</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
