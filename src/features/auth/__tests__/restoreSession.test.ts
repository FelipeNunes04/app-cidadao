import type { AuthError, Session } from '@supabase/supabase-js';

import { restoreSession } from '../restoreSession';

const session = {
  access_token: 'expired-access',
  refresh_token: 'refresh',
  expires_at: 1,
  user: { id: 'user-1' },
} as unknown as Session;

const networkError = { name: 'AuthRetryableFetchError', message: 'Network request failed' } as AuthError;
const isNetworkError = (e: unknown) => (e as AuthError)?.name === 'AuthRetryableFetchError';

function deps(result: { session: Session | null; error: AuthError | null }, stored: string | null) {
  return {
    getSession: jest.fn(async () => ({ data: { session: result.session }, error: result.error })),
    readStoredSession: jest.fn(async () => stored),
    isNetworkError,
  };
}

describe('restoreSession', () => {
  it('returns the session when the auth client has one', async () => {
    const d = deps({ session, error: null }, null);
    expect(await restoreSession(d)).toBe(session);
    expect(d.readStoredSession).not.toHaveBeenCalled();
  });

  it('keeps the stored session offline when the token refresh fails for lack of network', async () => {
    const d = deps({ session: null, error: networkError }, JSON.stringify(session));
    expect(await restoreSession(d)).toMatchObject({ user: { id: 'user-1' }, refresh_token: 'refresh' });
  });

  it('signs out when the server rejected the refresh token', async () => {
    const rejected = { name: 'AuthApiError', message: 'Invalid Refresh Token' } as AuthError;
    expect(await restoreSession(deps({ session: null, error: rejected }, JSON.stringify(session)))).toBeNull();
  });

  it('returns null when nothing is stored or the stored value is not a session', async () => {
    expect(await restoreSession(deps({ session: null, error: networkError }, null))).toBeNull();
    expect(await restoreSession(deps({ session: null, error: networkError }, '{"foo":1}'))).toBeNull();
    expect(await restoreSession(deps({ session: null, error: networkError }, 'not json'))).toBeNull();
  });

  it('returns null when there is simply no session', async () => {
    expect(await restoreSession(deps({ session: null, error: null }, JSON.stringify(session)))).toBeNull();
  });
});
