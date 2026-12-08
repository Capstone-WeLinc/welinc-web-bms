import { useRef, useState } from 'react';
import { toast } from '../../lib/toast';
import { useSystemRoleLabel } from '../../lib/systemRoleNames';
import Avatar from './Avatar';
import { removeOwnPicture, uploadOwnPicture } from './api';
import { apiMessage } from './errors';
import { setOwnPhoto, useOwnPhoto } from './ownPhoto';
import { NOT_A_PHOTO, PHOTO_ACCEPT, squarePhoto } from './profilePhoto';
import { Button, Card } from './ui';

/** Suite spec 0021, AC-1 to AC-3: upload, change or remove your photo. */
function PhotoButtons() {
  const picture = useOwnPhoto();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<'upload' | 'remove' | null>(null);

  const save = async (kind: 'upload' | 'remove', action: () => Promise<string | null>, done: string, failed: string) => {
    setBusy(kind);
    try {
      setOwnPhoto(await action());
      toast.success(done);
    } catch (err) {
      toast.error(apiMessage(err, failed));
    } finally {
      setBusy(null);
    }
  };

  const upload = async (file: File | undefined) => {
    if (!file) return;
    let photo: File;
    try {
      photo = await squarePhoto(file);
    } catch {
      toast.error(NOT_A_PHOTO);
      return;
    }
    await save('upload', () => uploadOwnPicture(photo), 'Your photo is saved.', 'We couldn’t save your photo. Try again.');
  };

  return (
    <div className="flex flex-wrap gap-2">
      <input ref={input} type="file" accept={PHOTO_ACCEPT} className="sr-only" tabIndex={-1} aria-hidden="true"
        onChange={(event) => { void upload(event.target.files?.[0]); event.target.value = ''; }} />
      <Button variant="outline" className="h-9 px-3 max-sm:h-11" loading={busy === 'upload'} disabled={busy !== null} onClick={() => input.current?.click()}>
        {picture ? 'Change photo' : 'Upload photo'}
      </Button>
      {picture && (
        <Button variant="destructive" className="h-9 px-3 max-sm:h-11" loading={busy === 'remove'} disabled={busy !== null}
          onClick={() => void save('remove', removeOwnPicture, 'Your photo is removed.', 'We couldn’t remove your photo. Try again.')}>
          Remove photo
        </Button>
      )}
    </div>
  );
}

/** Who you are and what you can open across WeLinc. */
export default function AccountSummary({ name, email, roles }: { name: string; email: string; roles: { system: string; role: string }[] }) {
  const roleLabel = useSystemRoleLabel();
  const picture = useOwnPhoto();
  return (
    <Card className="gap-5 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6 md:p-6">
      <div className="flex min-w-0 items-start gap-4">
        <Avatar name={name || email} picture={picture} className="size-14 text-base" />
        <div className="min-w-0">
          <p className="truncate text-base font-semibold">{name || email}</p>
          <p className="truncate text-sm text-[#5b6779]">{email}</p>
          <div className="mt-3"><PhotoButtons /></div>
        </div>
      </div>
      {roles.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-slate-200 pt-4 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
          <p className="text-xs font-medium text-[#5b6779]">Access</p>
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            {roles.map(({ system, role }) => (
              <li key={`${system}-${role}`} className="flex items-center gap-2">
                <span className="text-sm font-medium">{system}</span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">{roleLabel(system, role)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
