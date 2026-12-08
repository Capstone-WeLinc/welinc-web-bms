import { useEffect, useState, type ReactNode } from 'react';
import { Toaster } from 'sonner';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';

const tile = (tone: string, icon: ReactNode) => <span aria-hidden="true" className={`flex size-6 items-center justify-center rounded-full ${tone}`}>{icon}</span>;
const ICON = 'size-3.5';

function usePhone() {
  const [phone, setPhone] = useState(() => window.matchMedia('(max-width: 767px)').matches);
  useEffect(() => {
    const query = window.matchMedia('(max-width: 767px)');
    const change = () => setPhone(query.matches);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);
  return phone;
}

/** Spec bms/0070: the VRMS messages. Bottom right (top centre on phones), at most 3, 380px wide. */
export default function AppToaster() {
  const phone = usePhone();
  return (
    <Toaster
      position={phone ? 'top-center' : 'bottom-right'}
      visibleToasts={3}
      gap={8}
      offset={24}
      mobileOffset={{ top: 72, left: 8, right: 8 }}
      duration={5000}
      closeButton
      style={{ fontFamily: 'inherit', ['--width' as string]: '380px' }}
      icons={{
        success: tile('bg-[#ecfdf3] text-[#067647]', <CheckCircle2 className={ICON} strokeWidth={2.5} />),
        info: tile('bg-[#eef0f8] text-[#1a1f6e]', <Info className={ICON} strokeWidth={2.5} />),
        warning: tile('bg-[#fffaeb] text-[#93370d]', <AlertTriangle className={ICON} strokeWidth={2.5} />),
        error: tile('bg-[#fef3f2] text-[#b42318]', <XCircle className={ICON} strokeWidth={2.5} />),
      }}
      toastOptions={{ unstyled: true, classNames: { toast: 'app-toast', title: 'app-toast-title', description: 'app-toast-body', closeButton: 'app-toast-close' } }}
    />
  );
}
