import { CONFIG } from "./config.js";

// Keep the Supabase session in durable storage. sessionStorage is cleared in
// some Android/PWA webview restore paths and caused refreshes to look like logouts.
const authStorage = {
  getItem(key) {
    let value = window.localStorage.getItem(key);
    if (value === null) {
      value = window.sessionStorage.getItem(key);
      if (value !== null) { window.localStorage.setItem(key, value); window.sessionStorage.removeItem(key); }
    }
    return value;
  },
  setItem(key, value) { window.localStorage.setItem(key, value); window.sessionStorage.removeItem(key); },
  removeItem(key) { window.localStorage.removeItem(key); window.sessionStorage.removeItem(key); }
};

export function setRememberSession(_remember) {
  // Session persistence is always enabled; refreshing or reopening the app
  // must not silently sign the player out. Explicit sign-out still clears it.
}

let client = null;
if (CONFIG.isConfigured && window.supabase?.createClient) {
  client = window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey, {
    auth: { storage: authStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
}

export const supabase = client;
export const isSupabaseReady = Boolean(client);
