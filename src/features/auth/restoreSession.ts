import type { AuthError, Session } from '@supabase/supabase-js';

type GetSessionResult = { data: { session: Session | null }; error: AuthError | null };

type Deps = {
  getSession: () => Promise<GetSessionResult>;
  /** Raw session JSON as persisted by the auth client (Keychain/Keystore). */
  readStoredSession: () => Promise<string | null>;
  isNetworkError: (error: unknown) => boolean;
};

/**
 * Session to show on app start.
 *
 * When the stored access token has expired, the auth client tries to refresh it and,
 * if that fails, reports "no session", even when the failure is only the lack of
 * network. For an offline-first app that would lock the user out of the reports
 * saved on the device. On a network failure we keep the stored session, so the app
 * opens offline; the client refreshes the token by itself once the connection is back
 * (and a refresh the server rejects signs the user out as usual).
 */
export async function restoreSession({ getSession, readStoredSession, isNetworkError }: Deps): Promise<Session | null> {
  const { data, error } = await getSession();
  if (data.session) return data.session;
  if (!error || !isNetworkError(error)) return null;

  const raw = await readStoredSession();
  if (!raw) return null;
  try {
    const stored = JSON.parse(raw) as Partial<Session>;
    return stored.user?.id && stored.refresh_token ? (stored as Session) : null;
  } catch {
    return null;
  }
}
