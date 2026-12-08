import { toast as sonner, type ExternalToast } from 'sonner';
import type { ReactNode } from 'react';

// Spec bms/0070: VRMS keeps an error on screen until it is closed.
const error = (message: ReactNode, data?: ExternalToast) => sonner.error(message, { duration: Infinity, ...data });

export const toast = Object.assign((message: ReactNode, data?: ExternalToast) => sonner(message, data), sonner, { error });
