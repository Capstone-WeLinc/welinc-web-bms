import { useEffect, useId, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { isAxiosError } from 'axios';
import { toast } from '../../lib/toast';
import { confirm } from '../shared/confirm/confirm';
import { cancelDeletionRequest, getOwnDeletionRequest, requestAccountDeletion, verifyPassword, type DeletionRequest } from './api';
import { DELETION_REASON_MAX, DELETION_STEPS, deleteAccountSchema, deletionCardState, formatManilaDay, type DeleteAccountValues } from './accountDeletion';
import { apiMessage as getApiErrorMessage } from './errors';
import { passwordCheckFailure } from './passwordCheck';
import { Button, Dialog, Field, FormAlert, PasswordInput, Section, Skeleton, Textarea } from './ui';

type DeleteAccountDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRequested: (request: DeletionRequest) => void;
};

/** Server codes the dialog explains in its own words (AC-5). */
function requestFailure(err: unknown): string {
  const code = isAxiosError<{ code?: string }>(err) ? err.response?.data?.code : undefined;
  if (code === 'DELETION_PENDING') return 'You already asked to delete your account. Reload the page to see it.';
  if (code === 'LAST_ADMIN') {
    return 'You are the last admin of one of your systems. Make someone else an admin first, then ask again.';
  }
  if (code === 'REAUTH_REQUIRED') return 'That took too long. Enter your password again.';
  return getApiErrorMessage(err, 'We couldn’t send your request. Try again.');
}

/**
 * Give it a new `key` on each opening. Suite spec 0012, AC-22: your password, an optional reason
 * with a counter, and what happens next. It checks the password first, then sends the request.
 */
function DeleteAccountDialog({ open, onOpenChange, onRequested }: DeleteAccountDialogProps) {
  const formId = useId();
  const [error, setError] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    setError: setFieldError,
    formState: { isSubmitting },
  } = useForm<DeleteAccountValues>({
    resolver: zodResolver(deleteAccountSchema),
    defaultValues: { password: '', reason: '' },
  });
  const reason = useWatch({ control, name: 'reason' });

  const onSubmit = async (values: DeleteAccountValues) => {
    setError(null);
    let token: string;
    try {
      token = (await verifyPassword(values.password)).reauthToken;
    } catch (err) {
      const password = passwordCheckFailure(err);
      if (password?.kind === 'wrong') {
        setFieldError('password', { message: password.message }, { shouldFocus: true });
      } else {
        setError(password?.message ?? getApiErrorMessage(err, 'We couldn’t check your password. Try again.'));
      }
      return;
    }
    try {
      onRequested(await requestAccountDeletion(token, values.reason));
    } catch (err) {
      setError(requestFailure(err));
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !isSubmitting && onOpenChange(next)}
      title="Delete your account?"
      description="This asks an admin to delete your WeLinc account in every system you use."
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>Keep my account</Button>
          <Button type="submit" form={formId} className="bg-red-700 hover:bg-red-800" loading={isSubmitting}>
            {isSubmitting ? 'Sending request' : 'Ask to delete'}
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
        <div>
          <h3 className="text-sm font-medium">What happens next</h3>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-[#5b6779]">
            {DELETION_STEPS.map((step) => <li key={step}>{step}</li>)}
          </ol>
        </div>
        <Controller control={control} name="password" render={({ field, fieldState }) => (
          <Field label="Your password" required error={fieldState.error?.message}>
            {(props) => <PasswordInput {...field} {...props} autoComplete="current-password" />}
          </Field>
        )} />
        <Controller control={control} name="reason" render={({ field, fieldState }) => (
          <Field label="Reason (optional)" description={`${reason.length} of ${DELETION_REASON_MAX} characters. Admins see what you write.`} error={fieldState.error?.message}>
            {(props) => <Textarea {...field} {...props} rows={3} maxLength={DELETION_REASON_MAX} />}
          </Field>
        )} />
        {error && <FormAlert message={error} />}
      </form>
    </Dialog>
  );
}

type LoadState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; request: DeletionRequest | null };

/** Suite spec 0012, AC-22: the danger zone at the bottom of My profile. */
export default function DeleteAccountCard() {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [dialog, setDialog] = useState({ open: false, session: 0 });
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getOwnDeletionRequest()
      .then((request) => {
        if (!cancelled) setState({ status: 'ready', request });
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'error' });
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const openDialog = () => setDialog((current) => ({ open: true, session: current.session + 1 }));

  const cancelRequest = async () => {
    const ok = await confirm({
      title: 'Cancel your deletion request?',
      description: 'Your account stays as it is. You can ask again later.',
      confirmText: 'Cancel request',
      cancelText: 'Keep request',
    });
    if (!ok) return;
    setCancelling(true);
    try {
      await cancelDeletionRequest();
      toast.success('Your deletion request is cancelled.');
      setState({ status: 'ready', request: await getOwnDeletionRequest() });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'We couldn’t cancel your request. Try again.'));
    } finally {
      setCancelling(false);
    }
  };

  const view = state.status === 'ready' ? deletionCardState(state.request) : null;

  return (
    <Section danger title="Delete account" description="Ask an admin to close your WeLinc account and erase your personal data.">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        {state.status === 'loading' && <Skeleton className="h-9 w-full sm:w-64" />}

        {state.status === 'error' && (
          <>
            <p className="text-sm text-[#5b6779]">We couldn’t check for a deletion request.</p>
            <Button variant="outline" onClick={() => { setState({ status: 'loading' }); setAttempt((n) => n + 1); }}>
              Try again
            </Button>
          </>
        )}

        {view?.kind === 'none' && (
          <>
            <p className="text-sm text-[#5b6779]">An admin reviews it first. Until then you can cancel.</p>
            <Button variant="destructive" className="w-full sm:w-auto" onClick={openDialog}>
              Delete account
            </Button>
          </>
        )}

        {view?.kind === 'pending' && (
          <>
            <p className="text-sm" role="status">
              You asked to delete your account on <strong>{formatManilaDay(view.requestedAt)}</strong>. An admin
              is reviewing it.
            </p>
            <Button variant="outline" className="w-full sm:w-auto" loading={cancelling} onClick={cancelRequest}>
              Cancel request
            </Button>
          </>
        )}

        {view?.kind === 'rejected' && (
          <>
            <div className="text-sm">
              <p>
                Your request was not approved
                {view.decidedAt ? ` on ${formatManilaDay(view.decidedAt)}` : ''}.
              </p>
              {view.note && (
                <p className="mt-1 text-[#5b6779]">
                  The admin’s note: <q className="break-words">{view.note}</q>
                </p>
              )}
            </div>
            <Button variant="destructive" className="w-full shrink-0 sm:w-auto" onClick={openDialog}>
              Ask again
            </Button>
          </>
        )}
      </div>

      <DeleteAccountDialog
        key={dialog.session}
        open={dialog.open}
        onOpenChange={(open) => setDialog((current) => ({ ...current, open }))}
        onRequested={(request) => {
          setDialog((current) => ({ ...current, open: false }));
          setState({ status: 'ready', request });
          toast.success('Your request is sent. An admin reviews it.');
        }}
      />
    </Section>
  );
}
