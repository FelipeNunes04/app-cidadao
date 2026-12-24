import * as SecureStore from 'expo-secure-store';

/**
 * Storage adapter for the Supabase session backed by the iOS Keychain / Android Keystore.
 *
 * The session JSON (access + refresh token) can exceed the ~2 KB some Keychain
 * versions accept per item, so values are split into chunks.
 */

type KeyValueStore = {
  getItemAsync(key: string, options?: SecureStore.SecureStoreOptions): Promise<string | null>;
  setItemAsync(key: string, value: string, options?: SecureStore.SecureStoreOptions): Promise<void>;
  deleteItemAsync(key: string, options?: SecureStore.SecureStoreOptions): Promise<void>;
};

export const CHUNK_SIZE = 1800;

// Readable after the first unlock (so the token can refresh in the background)
// and never migrated to another device through a backup.
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

/** SecureStore keys only allow letters, digits, ".", "-" and "_". */
const safe = (key: string) => key.replace(/[^A-Za-z0-9._-]/g, '_');

export function createChunkedSecureStorage(store: KeyValueStore = SecureStore) {
  async function count(key: string): Promise<number> {
    const raw = await store.getItemAsync(`${safe(key)}.n`, OPTIONS);
    const n = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  async function removeChunks(key: string, from: number, to: number) {
    for (let i = from; i < to; i++) await store.deleteItemAsync(`${safe(key)}.${i}`, OPTIONS);
  }

  return {
    async getItem(key: string): Promise<string | null> {
      const n = await count(key);
      if (n === 0) return null;
      const parts: string[] = [];
      for (let i = 0; i < n; i++) {
        const part = await store.getItemAsync(`${safe(key)}.${i}`, OPTIONS);
        if (part === null) return null; // partial write: treat as no session
        parts.push(part);
      }
      return parts.join('');
    },

    async setItem(key: string, value: string): Promise<void> {
      const previous = await count(key);
      const chunks: string[] = [];
      for (let i = 0; i < value.length; i += CHUNK_SIZE) chunks.push(value.slice(i, i + CHUNK_SIZE));
      if (chunks.length === 0) chunks.push('');
      for (let i = 0; i < chunks.length; i++) {
        await store.setItemAsync(`${safe(key)}.${i}`, chunks[i], OPTIONS);
      }
      await store.setItemAsync(`${safe(key)}.n`, String(chunks.length), OPTIONS);
      await removeChunks(key, chunks.length, previous);
    },

    async removeItem(key: string): Promise<void> {
      const n = await count(key);
      await store.deleteItemAsync(`${safe(key)}.n`, OPTIONS);
      await removeChunks(key, 0, n);
    },
  };
}
