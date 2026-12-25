import { supabase, isSupabaseReady } from "./supabase-client.js";
export async function signIn(email, password) {
  if (!isSupabaseReady) throw new Error("Supabase ainda não está configurado. Usa o modo de demonstração ou configura js/config.js.");
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}
export async function signUp(email, password, displayName) {
  if (!isSupabaseReady) throw new Error("Configura primeiro o Supabase para criar uma conta real.");
  const { data, error } = await supabase.auth.signUp({
    email, password, options: { data: { display_name: displayName } }
  });
  if (error) throw error;
  return data;
}
export async function signOut() {
  if (isSupabaseReady) {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  }
}
export async function loadProfile(user) {
  if (!isSupabaseReady || !user) return null;
  const { data, error } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  if (error) throw error;
  return data;
}
export function onAuthChange(callback) {
  if (!isSupabaseReady) return () => {};
  const { data } = supabase.auth.onAuthStateChange((_event, session) => callback(session?.user || null));
  return () => data.subscription.unsubscribe();
}
export async function getCurrentUser() {
  if (!isSupabaseReady) return null;
  const { data, error } = await supabase.auth.getUser();
  if (error && error.name !== "AuthSessionMissingError") throw error;
  return data?.user || null;
}
