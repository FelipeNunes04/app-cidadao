import NetInfo from '@react-native-community/netinfo';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { reportKeys } from '@/features/reports/queries';

import { requestSync } from './syncService';

type SyncContextValue = {
  isOnline: boolean;
  isSyncing: boolean;
  lastError: string | null;
  /** force: retry pending rows now, ignoring their backoff. */
  syncNow: (options?: { force?: boolean }) => Promise<void>;
};

const SyncContext = createContext<SyncContextValue | null>(null);

// Retry pending rows whose backoff has expired while the app stays open.
const RETRY_INTERVAL_MS = 30_000;

const SERVER_UNREACHABLE =
  'Não foi possível falar com o servidor. Seus registros estão salvos no aparelho e serão enviados automaticamente.';

export function SyncProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const queryClient = useQueryClient();
  const [isOnline, setIsOnline] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const onlineRef = useRef(true);

  const syncNow = useCallback(async ({ force = false }: { force?: boolean } = {}) => {
    if (!onlineRef.current) return;
    setIsSyncing(true);
    try {
      const result = await requestSync(userId, { force });
      setLastError(result.failed > 0 ? SERVER_UNREACHABLE : null);
    } catch (error) {
      // log, not warn: offline this fails on every retry and a warning would toast each time in dev.
      if (__DEV__) console.log('[sync] failed:', error instanceof Error ? error.message : error);
      setLastError(SERVER_UNREACHABLE);
    } finally {
      setIsSyncing(false);
      await queryClient.invalidateQueries({ queryKey: reportKeys.all });
    }
  }, [queryClient, userId]);

  useEffect(() => {
    // NetInfo reports the current state right after subscribing: that first event
    // runs the initial sync; later ones sync when the connection comes back.
    let first = true;
    const unsubscribeNet = NetInfo.addEventListener((state) => {
      const online = state.isConnected === true && state.isInternetReachable !== false;
      const cameBack = online && !onlineRef.current;
      onlineRef.current = online;
      setIsOnline(online);
      if (first || cameBack) void syncNow({ force: true });
      first = false;
    });
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') void syncNow({ force: true });
    });
    const timer = setInterval(() => void syncNow(), RETRY_INTERVAL_MS);
    return () => {
      unsubscribeNet();
      appState.remove();
      clearInterval(timer);
    };
  }, [syncNow]);

  const value = useMemo(() => ({ isOnline, isSyncing, lastError, syncNow }), [isOnline, isSyncing, lastError, syncNow]);
  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}

export function useSync(): SyncContextValue {
  const ctx = useContext(SyncContext);
  if (!ctx) throw new Error('useSync must be used inside SyncProvider');
  return ctx;
}
