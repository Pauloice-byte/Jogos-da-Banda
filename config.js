const raw = window.JDB_CONFIG || {};
export const CONFIG = {
  supabaseUrl: raw.supabaseUrl || "",
  supabaseAnonKey: raw.supabaseAnonKey || "",
  isConfigured: Boolean(raw.supabaseUrl && raw.supabaseAnonKey)
};
