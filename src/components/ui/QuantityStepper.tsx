import { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { clampQuantity, limitMessage } from '../../lib/quantity';

interface QuantityStepperProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  /** Names the stepper for screen readers, e.g. "Bubble Wrap quantity". */
  label?: string;
}

/** − qty + control. The number can be typed; it always lands inside min..max. */
export function QuantityStepper({ value, onChange, min = 1, max = 50, label = 'Quantity' }: QuantityStepperProps) {
  const [text, setText] = useState(String(value));
  const [typedOut, setTypedOut] = useState<number | undefined>();

  // Follows the value when the parent changes it (a button press, or a reset).
  useEffect(() => { setText(String(value)); }, [value]);

  const message = limitMessage(value, min, max, typedOut);

  function commit(raw: string) {
    const digits = raw.replace(/\D/g, '');
    if (digits === '') { setText(String(value)); setTypedOut(undefined); return; }
    const typed = Number(digits);
    const next = clampQuantity(typed, min, max);
    setTypedOut(typed < min || typed > max ? typed : undefined);
    setText(String(next));
    if (next !== value) onChange(next);
  }

  function step(delta: number) {
    setTypedOut(undefined);
    onChange(clampQuantity(value + delta, min, max));
  }

  const buttonClass = 'flex h-7 w-6 items-center justify-center text-[#1a1f6e] transition-colors hover:bg-[#f5f6fd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1a1f6e]/40 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent';

  return (
    <>
    {/* Stops the click here so a surrounding label does not toggle its checkbox. */}
    <span className="inline-flex shrink-0 items-center rounded-md border border-slate-300 bg-white" onClick={event => event.stopPropagation()}>
      <button type="button" aria-label={`Decrease ${label}`} disabled={value <= min} onClick={() => step(-1)} className={buttonClass}><Minus size={12} aria-hidden="true" /></button>
      <input
        type="text"
        inputMode="numeric"
        aria-label={label}
        value={text}
        onChange={event => setText(event.target.value.replace(/\D/g, '').slice(0, 3))}
        onBlur={event => commit(event.target.value)}
        onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); commit(event.currentTarget.value); } }}
        onFocus={event => event.currentTarget.select()}
        className="h-7 w-7 border-0 bg-transparent p-0 text-center text-[13px] font-medium text-slate-900 outline-none"
      />
      <button type="button" aria-label={`Increase ${label}`} disabled={value >= max} onClick={() => step(1)} className={buttonClass}><Plus size={12} aria-hidden="true" /></button>
    </span>
    {/* A flex-wrap parent drops this onto its own last line. */}
    {message && <span role="status" className="order-last basis-full text-xs text-slate-600">{message}</span>}
    </>
  );
}
