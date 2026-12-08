import { useEffect, useState } from 'react';
import { Monitor, Smartphone } from 'lucide-react';
import { toast } from '../../lib/toast';
import { confirm } from '../shared/confirm/confirm';
import { endMySession, listMySessions, type SessionView } from './api';
import { apiMessage } from './errors';
import { formatDateTime, formatRelativeTime } from './format';
import { Button, Section, Skeleton } from './ui';

/** Suite spec 0003, AC-34: every live session of yours across WeLinc, with End on all but this device. */
export default function Devices() {
  const [sessions, setSessions] = useState<SessionView[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [endingSid, setEndingSid] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listMySessions()
      .then((list) => { if (!cancelled) setSessions(list); })
      .catch((err) => { if (!cancelled) setFailed(apiMessage(err, 'The sessions didn’t load.')); });
    return () => { cancelled = true; };
  }, [attempt]);

  const end = async (session: SessionView) => {
    const ok = await confirm({
      title: `Sign out ${session.device}?`,
      description: 'That device will be signed out of every WeLinc system. Anything unsaved there is lost.',
      confirmText: 'End session',
      tone: 'destructive',
    });
    if (!ok) return;
    setEndingSid(session.sid);
    try {
      await endMySession(session.sid);
      setSessions((current) => current?.filter((item) => item.sid !== session.sid) ?? null);
      toast.success(`${session.device} signed out.`);
    } catch (err) {
      toast.error(`Couldn’t end that session: ${apiMessage(err, 'check your connection and try again').replace(/\.$/, '')}.`);
    } finally {
      setEndingSid(null);
    }
  };

  return (
    <Section title="Signed in devices" description="Where your WeLinc account is signed in right now. End any device you don’t recognize, then change your password.">
      {failed ? (
        <div role="alert" className="flex flex-col items-start gap-2 text-sm">
          <p>We couldn’t load your devices. {failed}</p>
          <Button variant="outline" onClick={() => { setFailed(null); setSessions(null); setAttempt((n) => n + 1); }}>Try again</Button>
        </div>
      ) : !sessions ? (
        <Skeleton className="h-16 w-full" />
      ) : (
        <div className="flex flex-col gap-3">
          <ul className="divide-y divide-slate-200">
            {sessions.map((session) => {
              const Icon = session.kind === 'mobile' ? Smartphone : Monitor;
              return (
                <li key={session.sid} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                  <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[#5b6779]"><Icon className="size-4" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="truncate text-sm font-medium" title={session.device}>{session.device}</span>
                      {session.current && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">This device</span>}
                    </p>
                    <p className="truncate text-xs text-[#5b6779]">
                      {session.systems.length > 0 ? session.systems.join(', ') : 'No system opened yet'}, active{' '}
                      <time dateTime={session.lastActiveAt} title={formatDateTime(session.lastActiveAt)}>{formatRelativeTime(session.lastActiveAt)}</time>
                    </p>
                  </div>
                  {!session.current && (
                    <Button variant="outline" className="h-9 px-3" loading={endingSid === session.sid} disabled={endingSid != null && endingSid !== session.sid}
                      onClick={() => void end(session)} aria-label={`End the session on ${session.device}`}>End</Button>
                  )}
                </li>
              );
            })}
          </ul>
          {sessions.every((session) => session.current) && <p className="text-sm text-[#5b6779]">No other devices are signed in.</p>}
        </div>
      )}
    </Section>
  );
}
