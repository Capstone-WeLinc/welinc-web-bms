// Spec bms/0077, as VMMMS does it: desktop pop-ups are a choice of this browser, not of the account.
export type DesktopNotificationState = 'unsupported' | 'denied' | 'off' | 'on';

const STORAGE_KEY = 'bms.desktopNotifications';

const supported = () => typeof window !== 'undefined' && 'Notification' in window;

function storedOn() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'on';
  } catch {
    return false;
  }
}

function store(on: boolean) {
  try {
    if (on) window.localStorage.setItem(STORAGE_KEY, 'on');
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Without storage the choice stays off.
  }
}

export function desktopNotificationState(): DesktopNotificationState {
  if (!supported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return storedOn() && Notification.permission === 'granted' ? 'on' : 'off';
}

export async function setDesktopNotifications(on: boolean): Promise<DesktopNotificationState> {
  if (!supported()) return 'unsupported';
  if (!on) {
    store(false);
    return desktopNotificationState();
  }
  const permission = Notification.permission === 'default'
    ? await Notification.requestPermission()
    : Notification.permission;
  store(permission === 'granted');
  return desktopNotificationState();
}

export function showDesktopNotification(item: { id: string; title: string; message: string }, open: () => void) {
  if (desktopNotificationState() !== 'on') return;
  try {
    const popup = new Notification(item.title, { body: item.message, tag: `bms:${item.id}` });
    popup.onclick = () => {
      window.focus();
      open();
      popup.close();
    };
  } catch {
    // The bell still has it if this browser blocks page-made pop-ups.
  }
}
