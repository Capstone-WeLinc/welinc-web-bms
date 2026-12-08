// The VRMS card, button, field and dialog looks, for the profile page (spec bms/0070).
import { forwardRef, useId, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Eye, EyeOff, Loader2, X } from 'lucide-react';
import { cn } from '../../lib/utils';

const MUTED = 'text-[#5b6779]';
const RING = 'outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e] focus-visible:ring-offset-2';

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('flex flex-col gap-4 rounded-xl bg-white py-4 text-[#0f172a] shadow-[0_0_0_1px_rgba(15,20,69,0.08),0_1px_2px_rgba(15,20,69,0.06)] md:gap-5 md:py-5', className)}>{children}</div>;
}

export function Section({ title, description, danger = false, children }: { title: string; description: string; danger?: boolean; children: ReactNode }) {
  return (
    <Card className={cn(danger && 'border border-red-200')}>
      <div className="flex flex-col gap-1 px-4 md:px-5">
        <h2 className={cn('text-base font-semibold leading-snug', danger && 'text-red-700')}>{title}</h2>
        <p className={cn('text-xs', MUTED)}>{description}</p>
      </div>
      <div className="px-4 md:px-5">{children}</div>
    </Card>
  );
}

const VARIANTS = {
  primary: 'bg-[#030848] text-white hover:bg-[#141a6b]',
  outline: 'border border-slate-200 bg-white text-[#0f172a] hover:bg-slate-100',
  destructive: 'text-red-700 hover:bg-red-50',
  link: 'text-[#1a1f6e] underline-offset-4 hover:underline',
};

export function Button({ variant = 'primary', loading = false, disabled, className, children, ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANTS; loading?: boolean }) {
  return (
    <button type="button" {...props} disabled={disabled || loading} aria-busy={loading || undefined}
      className={cn('inline-flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 text-sm font-semibold transition disabled:pointer-events-none disabled:opacity-50', RING, VARIANTS[variant], className)}>
      {loading && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

const CONTROL = 'w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 text-base text-[#0f172a] outline-none placeholder:text-slate-400 focus-visible:border-[#1a1f6e] focus-visible:ring-2 focus-visible:ring-[#1a1f6e]/20 aria-[invalid=true]:border-red-600 md:text-sm';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...props }, ref) => (
  <input ref={ref} {...props} className={cn(CONTROL, 'h-11 md:h-10', className)} />
));
Input.displayName = 'Input';

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>((props, ref) => (
  <textarea ref={ref} {...props} className={cn(CONTROL, 'py-2')} />
));
Textarea.displayName = 'Textarea';

export const PasswordInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>((props, ref) => {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="relative">
      <Input ref={ref} {...props} type={visible ? 'text' : 'password'} className="pr-11" />
      <button type="button" onClick={() => setVisible((v) => !v)} aria-label={visible ? 'Hide password' : 'Show password'} aria-pressed={visible}
        className={cn('absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg hover:text-[#0f172a]', MUTED, RING)}>
        <Icon aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
});
PasswordInput.displayName = 'PasswordInput';

/** Label above, the control, then helper or error text below. */
export function Field({ label, required = false, description, error, children }: {
  label: string; required?: boolean; description?: string; error?: string;
  children: (control: { id: string; 'aria-invalid': boolean; 'aria-describedby': string | undefined }) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium">{label}{required && <span aria-hidden="true" className="ml-1 text-red-600">*</span>}</label>
      {children({ id, 'aria-invalid': Boolean(error), 'aria-describedby': description || error ? `${id}-note` : undefined })}
      {(error || description) && <p id={`${id}-note`} className={cn('text-xs', error ? 'text-red-700' : MUTED)}>{error || description}</p>}
    </div>
  );
}

export function FormAlert({ message }: { message: string }) {
  return <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{message}</p>;
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn('animate-pulse rounded-md bg-slate-200/80', className)} />;
}

/** A centred dialog, a bottom sheet on phones. */
export function Dialog({ open, onOpenChange, title, description, footer, children }: {
  open: boolean; onOpenChange: (open: boolean) => void; title: string; description: string; footer: ReactNode; children: ReactNode;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[90] bg-[#0f1445]/50" />
        <DialogPrimitive.Content className="fixed inset-x-0 bottom-0 z-[90] flex max-h-[92dvh] flex-col rounded-t-2xl bg-white text-[#0f172a] shadow-xl md:inset-auto md:left-1/2 md:top-1/2 md:w-full md:max-w-lg md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-xl">
          <div className="relative flex flex-col gap-2 p-6 pb-4 pr-16">
            <DialogPrimitive.Title className="text-base font-semibold">{title}</DialogPrimitive.Title>
            <DialogPrimitive.Description className={cn('text-sm', MUTED)}>{description}</DialogPrimitive.Description>
            <DialogPrimitive.Close aria-label="Close" className={cn('absolute right-4 top-4 flex size-9 items-center justify-center rounded-lg hover:bg-slate-100', MUTED, RING)}>
              <X aria-hidden="true" className="size-4" />
            </DialogPrimitive.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 md:px-6">{children}</div>
          <div className="flex flex-col-reverse gap-2 border-t border-slate-200 p-4 md:flex-row md:justify-end md:px-6">{footer}</div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
