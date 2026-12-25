import { CONFIG } from "./config.js";
let client = null;
if (CONFIG.isConfigured && window.supabase?.createClient) {
  client = window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
}
export const supabase = client;
export const isSupabaseReady = Boolean(client);
