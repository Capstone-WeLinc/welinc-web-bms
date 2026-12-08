// The same page as VRMS "My profile" (spec bms/0070). Every call goes to the shared welinc-auth
// profile routes, so no BMS backend is involved.
import { useEffect, useState } from 'react';
import { toast } from '../lib/toast';
import { useAuthStore } from '../store/authStore';
import AccountSummary from './profile/AccountSummary';
import { getCurrentUser, type CurrentUser, type ManagedUser } from './profile/api';
import ChangePassword from './profile/ChangePassword';
import DeleteAccount from './profile/DeleteAccount';
import Devices from './profile/Devices';
import { apiMessage } from './profile/errors';
import { setOwnPhoto } from './profile/ownPhoto';
import PersonalDetails from './profile/PersonalDetails';
import RecentActivity from './profile/RecentActivity';
import { Button, Card, Skeleton } from './profile/ui';

type LoadState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; user: CurrentUser };

export default function ProfilePage() {
  const storeUser = useAuthStore((auth) => auth.user);
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getCurrentUser()
      .then((user) => {
        if (cancelled) return;
        setOwnPhoto(user.profilePicture);
        setState({ status: 'ready', user });
      })
      .catch((err) => {
        if (!cancelled) setState({ status: 'error', message: apiMessage(err, 'Your profile didn’t load.') });
      });
    return () => { cancelled = true; };
  }, [attempt]);

  const setPending = (pendingEmail: string | null) =>
    setState((current) => (current.status === 'ready' ? { ...current, user: { ...current.user, pendingEmail } } : current));

  // Suite spec 0009, AC-27: the new email is live; read /auth/me again so the page and the shell show it
  const emailChanged = (changed: ManagedUser) => {
    toast.success(`Your email is now ${changed.email}.`);
    const { user } = useAuthStore.getState();
    if (user) useAuthStore.setState({ user: { ...user, email: changed.email } });
    getCurrentUser()
      .then((fresh) => setState({ status: 'ready', user: fresh }))
      .catch(() => setState((current) => (current.status === 'ready' ? { ...current, user: { ...current.user, ...changed, pendingEmail: null } } : current)));
  };

  return (
    <div>
      <header className="mb-6 flex flex-col gap-1">
        <h1 className="text-2xl font-semibold leading-tight tracking-tight text-[#0f172a]">My profile</h1>
        <p className="text-xs text-[#5b6779]">Your account details, password and signed in devices.</p>
      </header>

      {state.status === 'loading' && (
        <div role="status" aria-label="Loading your profile" className="flex flex-col gap-6">
          <Skeleton className="h-28 w-full rounded-xl" />
          <div className="grid gap-6 lg:grid-cols-2"><Skeleton className="h-96 rounded-xl" /><Skeleton className="h-96 rounded-xl" /></div>
        </div>
      )}

      {state.status === 'error' && (
        <Card className="items-start p-6">
          <h2 className="text-base font-semibold">We couldn’t load your profile</h2>
          <p className="text-sm text-[#5b6779]">{state.message}</p>
          <Button onClick={() => { setState({ status: 'loading' }); setAttempt((n) => n + 1); }}>Try again</Button>
        </Card>
      )}

      {state.status === 'ready' && (
        <div className="flex flex-col gap-6">
          <AccountSummary name={storeUser?.name || state.user.name} email={storeUser?.email || state.user.email} roles={storeUser?.roles ?? []} />
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <PersonalDetails
              initialValues={{ name: state.user.name ?? '', contact: state.user.contact ?? '' }}
              email={{ address: state.user.email, verified: state.user.emailVerified, pending: state.user.pendingEmail }}
              onPendingEmailChange={setPending}
              onEmailChanged={emailChanged}
            />
            <ChangePassword />
          </div>
          <Devices />
          <RecentActivity />
          <DeleteAccount />
        </div>
      )}
    </div>
  );
}
