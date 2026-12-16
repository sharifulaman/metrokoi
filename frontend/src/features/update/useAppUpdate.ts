import { useEffect } from 'react';
import { create } from 'zustand';

import { useT } from '@/i18n';
import { showAlert } from '@/lib/alert';
import { type AppUpdate, canSelfUpdate, checkForUpdate, downloadAndInstall } from './appUpdate';

type Status = 'idle' | 'checking' | 'downloading' | 'error';

interface UpdateState {
  status: Status;
  update: AppUpdate | null;
  progress: number;
  /** the last check finished and found nothing newer */
  upToDate: boolean;
  check(): Promise<AppUpdate | null>;
  install(): Promise<void>;
}

export const useAppUpdate = create<UpdateState>()((set, get) => ({
  status: 'idle',
  update: null,
  progress: 0,
  upToDate: false,
  async check() {
    if (!canSelfUpdate || get().status === 'checking' || get().status === 'downloading') return get().update;
    set({ status: 'checking', upToDate: false });
    try {
      const update = await checkForUpdate();
      set({ status: 'idle', update, upToDate: !update });
      return update;
    } catch {
      set({ status: 'error' });
      return null;
    }
  },
  async install() {
    const update = get().update;
    if (!update || get().status === 'downloading') return;
    set({ status: 'downloading', progress: 0 });
    try {
      await downloadAndInstall(update, (progress) => set({ progress }));
      set({ status: 'idle' });
    } catch {
      set({ status: 'error' });
    }
  },
}));

/** Checks for a new version when the app opens and offers it in a popup (once per launch). Mount once at the root. */
export function useAutoUpdatePrompt() {
  const { t } = useT();
  useEffect(() => {
    if (!canSelfUpdate) return;
    void useAppUpdate
      .getState()
      .check()
      .then((u) => {
        if (!u) return;
        showAlert(t('update.title'), `${u.name}\n\n${u.notes || t('update.body')}`, t('update.later'), {
          label: t('update.install'),
          onPress: () => void useAppUpdate.getState().install(),
        });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
