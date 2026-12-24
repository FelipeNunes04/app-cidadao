import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

import { createChunkedSecureStorage } from './secureStorage';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
// The publishable (anon) key is meant to ship in the app: what protects the data is RLS.
// Never put the service_role / secret key in the app.
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;

if (!url || !key) {
  throw new Error('Defina EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_KEY no arquivo .env (veja .env.example).');
}

/** Session persisted in the Keychain/Keystore under a fixed key (read directly when offline). */
export const authStorage = createChunkedSecureStorage();
export const AUTH_STORAGE_KEY = 'cidadao-auth';

export const supabase = createClient(url, key, {
  auth: {
    storage: authStorage,
    storageKey: AUTH_STORAGE_KEY,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});

// Refresh the access token only while the app is in the foreground.
AppState.addEventListener('change', (state) => {
  if (state === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});

export const PHOTO_BUCKET = 'report-photos';
