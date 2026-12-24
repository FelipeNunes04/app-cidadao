import { isAuthRetryableFetchError, type Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { getDb } from '@/data/db';
import { createLocalReports } from '@/data/localReports';
import { wipeLocalPhotos } from '@/lib/photos';
import { AUTH_STORAGE_KEY, authStorage, supabase } from '@/lib/supabase';

import { restoreSession } from './restoreSession';

type AuthContextValue = {
  session: Session | null;
  isLoading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<{ needsConfirmation: boolean }>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

/** Supabase errors are in English; show the common ones in Portuguese. */
export function authErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (/invalid login credentials/i.test(message)) return 'E-mail ou senha incorretos.';
  if (/already registered/i.test(message)) return 'Este e-mail já tem cadastro. Entre com sua senha.';
  if (/email not confirmed/i.test(message)) return 'Confirme seu e-mail antes de entrar.';
  if (/network|fetch/i.test(message)) return 'Sem conexão. Para entrar pela primeira vez é preciso internet.';
  return message;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Restores the session from the Keychain/Keystore, also offline with an expired token.
    restoreSession({
      getSession: () => supabase.auth.getSession(),
      readStoredSession: () => authStorage.getItem(AUTH_STORAGE_KEY),
      isNetworkError: isAuthRetryableFetchError,
    })
      .then((restored) => {
        if (restored) setSession(restored);
      })
      .finally(() => setIsLoading(false));
    // Only an explicit sign-out clears the session: a "no session" caused by a failed
    // refresh while offline must not lock the user out of their local reports.
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      if (next) setSession(next);
      else if (event === 'SIGNED_OUT') setSession(null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw new Error(authErrorMessage(error));
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
    if (error) throw new Error(authErrorMessage(error));
    return { needsConfirmation: !data.session };
  }, []);

  const signOut = useCallback(async () => {
    // Local sign-out works offline; then nothing of this user stays on the device.
    await supabase.auth.signOut({ scope: 'local' });
    const local = createLocalReports(await getDb());
    await local.wipe();
    wipeLocalPhotos();
    queryClient.clear();
  }, [queryClient]);

  const value = useMemo(
    () => ({ session, isLoading, signIn, signUp, signOut }),
    [session, isLoading, signIn, signUp, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
