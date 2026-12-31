import { CONFIG } from "./config.js";

const REMEMBER_SESSION_KEY = "jdb.remember-session";

function storagePair() {
  const remember = window.localStorage.getItem(REMEMBER_SESSION_KEY) === "true";
  return remember
    ? { preferred: window.localStorage, fallback: window.sessionStorage }
    : { preferred: window.sessionStorage, fallback: window.localStorage };
}

// Supabase stores its session through this adapter. The checkbox on the
// authentication form decides whether the session survives browser closure.
const authStorage = {
  getItem(key) {
    const { preferred, fallback } = storagePair();
    let value = preferred.getItem(key);
    if (value === null) {
      value = fallback.getItem(key);
      if (value !== null) {
        preferred.setItem(key, value);
        fallback.removeItem(key);
      }
    }
    return value;
  },
  setItem(key, value) {
    const { preferred, fallback } = storagePair();
    preferred.setItem(key, value);
    fallback.removeItem(key);
  },
  removeItem(key) {
    window.localStorage.removeItem(key);
    window.sessionStorage.removeItem(key);
  }
};

export function setRememberSession(remember) {
  if (remember) window.localStorage.setItem(REMEMBER_SESSION_KEY, "true");
  else window.localStorage.removeItem(REMEMBER_SESSION_KEY);
}

let client = null;
if (CONFIG.isConfigured && window.supabase?.createClient) {
  client = window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey, {
    auth: {
      storage: authStorage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  });
}

export const supabase = client;
export const isSupabaseReady = Boolean(client);
