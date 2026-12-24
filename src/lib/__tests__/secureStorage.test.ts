import { CHUNK_SIZE, createChunkedSecureStorage } from '../secureStorage';

function fakeStore() {
  const data = new Map<string, string>();
  return {
    data,
    getItemAsync: jest.fn(async (k: string) => data.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => {
      data.set(k, v);
    }),
    deleteItemAsync: jest.fn(async (k: string) => {
      data.delete(k);
    }),
  };
}

describe('createChunkedSecureStorage', () => {
  it('round-trips a session larger than one Keychain item', async () => {
    const store = fakeStore();
    const storage = createChunkedSecureStorage(store);
    const session = JSON.stringify({ access_token: 'a'.repeat(3000), refresh_token: 'r'.repeat(500) });

    await storage.setItem('sb-proj-auth-token', session);

    expect(await storage.getItem('sb-proj-auth-token')).toBe(session);
    for (const value of store.data.values()) expect(value.length).toBeLessThanOrEqual(CHUNK_SIZE);
  });

  it('removes leftover chunks when the new value is shorter', async () => {
    const store = fakeStore();
    const storage = createChunkedSecureStorage(store);
    await storage.setItem('k', 'x'.repeat(CHUNK_SIZE * 3));
    await storage.setItem('k', 'short');

    expect(await storage.getItem('k')).toBe('short');
    expect([...store.data.keys()].sort()).toEqual(['k.0', 'k.n']);
  });

  it('removeItem deletes every chunk', async () => {
    const store = fakeStore();
    const storage = createChunkedSecureStorage(store);
    await storage.setItem('k', 'x'.repeat(CHUNK_SIZE * 2 + 1));
    await storage.removeItem('k');

    expect(store.data.size).toBe(0);
    expect(await storage.getItem('k')).toBeNull();
  });

  it('treats a partially written value as no session', async () => {
    const store = fakeStore();
    const storage = createChunkedSecureStorage(store);
    await storage.setItem('k', 'x'.repeat(CHUNK_SIZE * 2));
    store.data.delete('k.1');

    expect(await storage.getItem('k')).toBeNull();
  });

  it('sanitizes keys to the characters SecureStore accepts', async () => {
    const store = fakeStore();
    const storage = createChunkedSecureStorage(store);
    await storage.setItem('sb:proj/auth token', 'v');
    expect(store.setItemAsync).toHaveBeenCalledWith('sb_proj_auth_token.0', 'v', expect.anything());
  });
});
