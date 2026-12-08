import { useEffect, useId, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { OTPInput as InputOTP, REGEXP_ONLY_DIGITS } from 'input-otp';
import { cancelEmailChange, startEmailChange, verifyEmailChange, type ManagedUser } from './api';
import { emailChangeFailure } from './emailChange';
import { emailChangeSchema, emailCodeSchema, type EmailChangeValues, type EmailCodeValues } from './profileSchemas';
import { Button, Dialog, Field, FormAlert, Input, PasswordInput } from './ui';

type ChangeEmailDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentEmail: string;
  /** A change waiting for its code: the dialog opens on the code step (Enter code). */
  pendingEmail: string | null;
  /** The pending address after a start or a cancel, so the profile can show it. */
  onPendingChange: (pendingEmail: string | null) => void;
  /** The code was right: the answer is the profile with the new email. */
  onChanged: (user: ManagedUser) => void;
};

const CODE_LENGTH = 6;

/**
 * Give it a new `key` on each opening, so it starts from its props: on the code step for a
 * pending change, else on the details.
 *
 * Suite spec 0009, AC-27: change your own email. First the new address and your password, then
 * the code sent to it. Your email stays the same until the code is used; the old address is told
 * both times. The password is kept in memory while the dialog is open, only to resend.
 */
export default function ChangeEmailDialog({
  open,
  onOpenChange,
  currentEmail,
  pendingEmail,
  onPendingChange,
  onChanged,
}: ChangeEmailDialogProps) {
  const formId = useId();
  const [step, setStep] = useState<'details' | 'code'>(pendingEmail ? 'code' : 'details');
  const [target, setTarget] = useState(pendingEmail ?? '');
  const [password, setPassword] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const details = useForm<EmailChangeValues>({
    resolver: zodResolver(emailChangeSchema),
    defaultValues: { newEmail: '', currentPassword: '' },
  });
  const codeForm = useForm<EmailCodeValues>({
    resolver: zodResolver(emailCodeSchema),
    defaultValues: { code: '' },
  });

  // The Resend countdown, from the last answer's resendAfter
  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setWait((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  const start = async (values: EmailChangeValues) => {
    setFormError(null);
    setNotice(null);
    setBusy(true);
    try {
      const pending = await startEmailChange({ newEmail: values.newEmail.trim().toLowerCase(), currentPassword: values.currentPassword });
      setTarget(pending.pendingEmail);
      setPassword(values.currentPassword);
      setWait(pending.resendAfter);
      setStep('code');
      codeForm.reset({ code: '' });
      onPendingChange(pending.pendingEmail);
    } catch (err) {
      const failure = emailChangeFailure(err);
      if (failure.kind === 'field' && failure.field !== 'code') {
        details.setError(failure.field, { message: failure.message }, { shouldFocus: true });
      } else {
        setFormError(failure.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const verify = async ({ code }: EmailCodeValues) => {
    if (busy) return;
    setFormError(null);
    setNotice(null);
    setBusy(true);
    try {
      const user = await verifyEmailChange(code);
      onPendingChange(null);
      onChanged(user);
      onOpenChange(false);
    } catch (err) {
      const failure = emailChangeFailure(err);
      if (failure.kind === 'expired') {
        // The change is gone (expired, 5 wrong tries, or cancelled elsewhere): start again
        onPendingChange(null);
        setStep('details');
        details.reset({ newEmail: target, currentPassword: '' });
        setFormError(failure.message);
      } else if (failure.kind === 'field' && failure.field === 'newEmail') {
        // Taken by someone else meanwhile: the server retired the change
        onPendingChange(null);
        setStep('details');
        details.reset({ newEmail: target, currentPassword: '' });
        details.setError('newEmail', { message: failure.message }, { shouldFocus: true });
      } else if (failure.kind === 'field') {
        codeForm.reset({ code: '' });
        codeForm.setError('code', { message: failure.message }, { shouldFocus: true });
      } else {
        setFormError(failure.message);
      }
    } finally {
      setBusy(false);
    }
  };

  // AC-19: resending is the same start call with the pending address
  const resend = async () => {
    if (busy || wait > 0) return;
    if (!password) {
      // Opened from Enter code: the password isn't known here, so ask for it again
      setStep('details');
      details.reset({ newEmail: target, currentPassword: '' });
      setNotice('Enter your password to get a new code.');
      return;
    }
    setFormError(null);
    setBusy(true);
    try {
      const pending = await startEmailChange({ newEmail: target, currentPassword: password });
      setWait(pending.resendAfter);
      codeForm.reset({ code: '' });
      setNotice('We sent a new code. The old one no longer works.');
    } catch (err) {
      setFormError(emailChangeFailure(err).message);
    } finally {
      setBusy(false);
    }
  };

  const cancelChange = async () => {
    setBusy(true);
    try {
      await cancelEmailChange();
      onPendingChange(null);
      onOpenChange(false);
    } catch (err) {
      setFormError(emailChangeFailure(err).message);
    } finally {
      setBusy(false);
    }
  };

  const onCodeStep = step === 'code';

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !busy && onOpenChange(next)}
      title={onCodeStep ? 'Confirm your new email' : 'Change email'}
      description={onCodeStep
        ? `We sent a 6 digit code to ${target}. It works for 10 minutes. Your email stays ${currentEmail} until you enter it.`
        : `You sign in with ${currentEmail} today. We’ll send a code to the new address, and tell this one.`}
      footer={onCodeStep ? (
        <>
          <Button variant="outline" disabled={busy} onClick={() => void cancelChange()}>Cancel change</Button>
          <Button type="submit" form={formId} loading={busy}>{busy ? 'Checking' : 'Confirm email'}</Button>
        </>
      ) : (
        <>
          <Button variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="submit" form={formId} loading={busy}>{busy ? 'Sending code' : 'Send code'}</Button>
        </>
      )}
    >
      {onCodeStep ? (
        <form id={formId} noValidate onSubmit={codeForm.handleSubmit(verify)} className="flex flex-col gap-5">
          {notice && <p className="text-sm text-[#5b6779]" role="status">{notice}</p>}
          <Controller control={codeForm.control} name="code" render={({ field, fieldState }) => (
            <Field label="Code" required error={fieldState.error?.message}>
              {(props) => (
                <InputOTP {...field} {...props} maxLength={CODE_LENGTH} pattern={REGEXP_ONLY_DIGITS} autoComplete="one-time-code" autoFocus disabled={busy}
                  // The sixth digit sends it, as in VRMS
                  onComplete={() => void codeForm.handleSubmit(verify)()}
                  containerClassName="flex items-center gap-2 has-[:disabled]:opacity-50"
                  render={({ slots }) => slots.map((slot, index) => (
                    <div key={index} className={`relative flex size-11 items-center justify-center rounded-lg border bg-white text-base font-medium tabular-nums md:size-10 ${fieldState.error ? 'border-[#b42318]' : slot.isActive ? 'border-[#1a1f6e] ring-1 ring-inset ring-[#1a1f6e]' : 'border-slate-300'}`}>
                      {slot.char}
                      {slot.hasFakeCaret && <span aria-hidden="true" className="pointer-events-none absolute h-4 w-px animate-pulse bg-[#0f172a]" />}
                    </div>
                  ))} />
              )}
            </Field>
          )} />
          <div>
            <Button variant="link" className="px-0 tabular-nums" disabled={busy || wait > 0} onClick={() => void resend()}>
              {wait > 0 ? `Resend code in ${wait} s` : 'Resend code'}
            </Button>
          </div>
          {formError && <FormAlert message={formError} />}
        </form>
      ) : (
        <form id={formId} noValidate onSubmit={details.handleSubmit(start)} className="flex flex-col gap-5">
          {notice && <p className="text-sm text-[#5b6779]" role="status">{notice}</p>}
          <Controller control={details.control} name="newEmail" render={({ field, fieldState }) => (
            <Field label="New email address" required error={fieldState.error?.message}>
              {(props) => <Input {...field} {...props} type="email" autoComplete="email" spellCheck={false} autoFocus />}
            </Field>
          )} />
          <Controller control={details.control} name="currentPassword" render={({ field, fieldState }) => (
            <Field label="Current password" required description="So a borrowed or stolen session can’t take your account." error={fieldState.error?.message}>
              {(props) => <PasswordInput {...field} {...props} autoComplete="current-password" />}
            </Field>
          )} />
          {formError && <FormAlert message={formError} />}
        </form>
      )}
    </Dialog>
  );
}
