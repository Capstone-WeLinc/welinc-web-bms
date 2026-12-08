import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { MailCheck, MailQuestion } from 'lucide-react';
import { toast } from '../../lib/toast';
import { useAuthStore } from '../../store/authStore';
import { cancelEmailChange, updateOwnProfile, type ManagedUser } from './api';
import ChangeEmailDialog from './ChangeEmailDialog';
import { emailChangeFailure } from './emailChange';
import { apiMessage } from './errors';
import { personalDetailsSchema, type PersonalDetailsValues } from './profileSchemas';
import { Button, Field, FormAlert, Input, Section } from './ui';

type EmailProps = {
  email: { address: string; verified: boolean; pending: string | null };
  onPendingEmailChange: (pending: string | null) => void;
  onEmailChanged: (user: ManagedUser) => void;
};

/** Your email, read only, with Change email; a change waiting for its code shows here. */
function EmailRow({ email, onPendingEmailChange, onEmailChanged }: EmailProps) {
  const [dialog, setDialog] = useState<'change' | 'code' | null>(null);
  // A fresh dialog on every opening
  const [opened, setOpened] = useState(0);
  const [cancelling, setCancelling] = useState(false);
  const openDialog = (kind: 'change' | 'code') => { setOpened((n) => n + 1); setDialog(kind); };

  const cancel = async () => {
    setCancelling(true);
    try {
      await cancelEmailChange();
      onPendingEmailChange(null);
      toast.success('Email change cancelled.');
    } catch (err) {
      toast.error(`Couldn’t cancel the change: ${emailChangeFailure(err).message}`);
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium">Email address</span>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="min-w-0 break-all text-sm">{email.address}</span>
          <Button variant="outline" onClick={() => openDialog('change')}>Change email</Button>
        </div>
        {!email.verified && (
          <p className="flex items-start gap-1.5 text-sm text-[#5b6779]">
            <MailQuestion aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            Not verified yet. You’ll confirm it the next time you sign in.
          </p>
        )}
      </div>
      {email.pending && (
        <div role="status" className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
          <p className="flex items-start gap-1.5">
            <MailCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#5b6779]" />
            <span className="min-w-0 break-all">Waiting for you to confirm {email.pending}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => openDialog('code')}>Enter code</Button>
            <Button variant="outline" loading={cancelling} onClick={() => void cancel()}>Cancel</Button>
          </div>
        </div>
      )}
      <ChangeEmailDialog key={opened} open={dialog !== null} onOpenChange={(next) => !next && setDialog(null)} currentEmail={email.address}
        pendingEmail={dialog === 'code' ? email.pending : null} onPendingChange={onPendingEmailChange} onChanged={onEmailChanged} />
    </div>
  );
}

export default function PersonalDetails({ initialValues, ...emailProps }: EmailProps & { initialValues: PersonalDetailsValues }) {
  const [error, setError] = useState<string | null>(null);
  const { control, handleSubmit, reset, formState: { isSubmitting, isDirty } } = useForm<PersonalDetailsValues>({
    resolver: zodResolver(personalDetailsSchema),
    defaultValues: initialValues,
  });

  const onSubmit = async (values: PersonalDetailsValues) => {
    setError(null);
    try {
      const updated = await updateOwnProfile({ name: values.name, contact: values.contact || undefined });
      // Keep the header in step with the new name (the store is memory only)
      const { user } = useAuthStore.getState();
      if (user) useAuthStore.setState({ user: { ...user, name: updated.name } });
      reset({ name: updated.name, contact: updated.contact ?? '' });
      toast.success('Your details are saved.');
    } catch (err) {
      setError(apiMessage(err, 'We couldn’t save your details. Try again.'));
    }
  };

  return (
    <Section title="Personal details" description="Your WeLinc account details, the same in every system you use.">
      <div className="flex flex-col gap-5">
        {/* Outside the form: the dialog's own form would otherwise bubble its submit up here */}
        <EmailRow {...emailProps} />
        <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-6">
          <div className="flex flex-col gap-5">
            <Controller control={control} name="name" render={({ field, fieldState }) => (
              <Field label="Full name" required error={fieldState.error?.message}>
                {(props) => <Input {...field} {...props} autoComplete="name" />}
              </Field>
            )} />
            <Controller control={control} name="contact" render={({ field, fieldState }) => (
              <Field label="Contact number" description="Optional." error={fieldState.error?.message}>
                {(props) => <Input {...field} {...props} type="tel" autoComplete="tel" placeholder="09171234567" />}
              </Field>
            )} />
          </div>
          {error && <FormAlert message={error} />}
          <div className="flex justify-end">
            <Button type="submit" className="w-full sm:w-auto" loading={isSubmitting} disabled={!isDirty}>{isSubmitting ? 'Saving' : 'Save changes'}</Button>
          </div>
        </form>
      </div>
    </Section>
  );
}
