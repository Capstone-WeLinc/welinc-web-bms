import { createContext, useContext } from 'react';
import type { HelpStep } from '../../lib/help/helpContent';
import type { HelpProgress } from '../../lib/help/helpProgress';

export type Status = 'loading' | 'ready' | 'failed';
export type HelpState = {
  status: Status;
  progress: HelpProgress;
  steps: HelpStep[];
  intro: string;
  welcomeOpen: boolean;
  /** True from the moment the dialog opened by itself until the next page visit, so a tip waits its turn. */
  welcomeAutoOpened: boolean;
  /** Getting started is due to open by itself on this visit, so a tip waits for it. */
  welcomePending: boolean;
  openWelcome: () => void;
  closeWelcome: () => void;
  dismissWelcome: () => void;
  markTip: (id: string) => void;
};

export const HelpContext = createContext<HelpState | null>(null);
export const useHelp = () => useContext(HelpContext);
