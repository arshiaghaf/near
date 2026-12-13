'use client';

import { useEffect, useSyncExternalStore } from 'react';

const subscribeToHydration = () => () => {};
const clientHydrated = () => true;
const serverHydrated = () => false;

export function useIdentityHydration() {
  // Server-rendered controls must wait until React attaches their handlers.
  const hydrated = useSyncExternalStore(subscribeToHydration, clientHydrated, serverHydrated);

  useEffect(() => {
    const reloadAfterHistoryRestore = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener('pageshow', reloadAfterHistoryRestore);
    return () => window.removeEventListener('pageshow', reloadAfterHistoryRestore);
  }, []);

  return hydrated;
}
