import { useEffect, useState } from 'react';
import { cn } from '../../lib/utils';
import { photoUrl } from './profilePhoto';

const initialsOf = (name: string | undefined) =>
  name ? name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase() : 'AD';

/** Your photo, or your initials. */
export default function Avatar({ name, picture, className }: { name: string | undefined; picture: string | null; className?: string }) {
  const src = photoUrl(picture);
  const [broken, setBroken] = useState(false);
  useEffect(() => { setBroken(false); }, [src]);
  return (
    <span aria-hidden="true" className={cn('flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#1a1f6e] text-xs font-semibold text-white', className)}>
      {src && !broken ? <img src={src} alt="" onError={() => setBroken(true)} className="size-full object-cover" /> : initialsOf(name)}
    </span>
  );
}
