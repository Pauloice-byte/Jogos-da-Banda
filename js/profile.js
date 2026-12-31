import { supabase, isSupabaseReady } from "./supabase-client.js";

const $ = id => document.getElementById(id);
const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
const dateText = value => value ? new Date(value).toLocaleDateString("pt-AO", {day:"2-digit", month:"short", year:"numeric"}) : "—";
const dateTimeLocal = date => {
  const d = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 16);
};
const statusText = status => ({active:"Activo", expired:"Expirado", cancelled:"Cancelado", pending:"Pendente", free:"Free"}[status] || status || "Free");
const feedback = (id, message, error = false) => {
  const node = $(id);
  if (node) { node.textContent = message; node.classList.toggle("error", error); }
};

let user = null;
let profile = null;
let admin = false;
let membership = null;

export async function loadAccount(nextUser) {
  user = nextUser || null;
  profile = null;
  membership = null;
  admin = false;
  if (user && isSupabaseReady) {
    const {data, error} = await supabase.from("profiles")
      .select("id,display_name,username,avatar_url,country,preferred_language,account_status,membership_tier,created_at,updated_at")
      .eq("id", user.id).maybeSingle();
    if (error) throw error;
    profile = data;
    if (data) {
      const result = await supabase.rpc("get_my_membership");
      if (!result.error && Array.isArray(result.data) && result.data[0]) membership = result.data[0];
    }
  }
  await loadGameAssets();
  renderAccount();
  return user ? {...(profile || {}), membership_tier: membership?.membership_tier || profile?.membership_tier || "free"} : null;
}

export function renderAccount() {
  const host = $("account-dashboard");
  const adminHost = $("admin-dashboard");
  if (!host) return;
  if (!user) {
    host.innerHTML = '<p class="account-hint">Inicia sessão para consultar o teu perfil, subscrição e actividade.</p>';
    if (adminHost) adminHost.innerHTML = "";
    return;
  }
  const p = profile || {};
  const name = p.display_name || user.user_metadata?.display_name || "Jogador";
  const tier = membership?.membership_tier || p.membership_tier || "free";
  const subStatus = membership?.status || (tier === "premium" ? "active" : "free");
  host.innerHTML = `
    <section class="account-panel">
      <div class="account-panel-head"><div class="profile-avatar account-avatar">${p.avatar_url ? `<img src="${esc(p.avatar_url)}" alt="Foto de perfil">` : esc(name.slice(0,1).toUpperCase())}</div>
      <div><span class="overline">PERFIL DO JOGADOR</span><h2>${esc(name)}</h2><small>@${esc(p.username || "sem-username")} · ${esc(user.email || "")}</small></div></div>
      <div class="account-facts"><div><small>CONTA CRIADA</small><b>${dateText(p.created_at || user.created_at)}</b></div><div><small>PAÍS</small><b>${esc(p.country || "AO")}</b></div><div><small>IDIOMA</small><b>${esc(p.preferred_language || "pt")}</b></div></div>
      <form id="profile-edit-form" class="account-form">
        <label for="profile-name-input">Nome de apresentação</label><input id="profile-name-input" maxlength="40" required value="${esc(name)}">
        <label for="profile-username-input">Username</label><input id="profile-username-input" maxlength="24" pattern="[A-Za-z0-9_]{3,24}" required value="${esc(p.username || "")}" placeholder="jogador_01">
        <label for="profile-avatar-input">URL da foto de perfil (opcional)</label><input id="profile-avatar-input" type="url" maxlength="500" value="${esc(p.avatar_url || "")}" placeholder="https://...">
        <button class="primary-button">Guardar alterações <b>→</b></button><small id="profile-feedback" class="account-feedback"></small>
      </form>
    </section>
    <section class="account-panel"><span class="overline">MEMBERSHIP ACTUAL</span><h2>${tier === "premium" ? "Banda Premium" : "Plano Free"}</h2>
      <div class="account-facts" id="membership-facts"><div><small>ESTADO</small><b>${statusText(subStatus)}</b></div><div><small>VÁLIDO ATÉ</small><b>${dateText(membership?.ends_at)}</b></div><div><small>PREÇO</small><b>${tier === "premium" ? "1.000 Kz/mês" : "Grátis"}</b></div></div>
      <p class="account-hint">${tier === "premium" ? "A tua membership é gerida pela administração." : "A activação Premium é feita pela administração. Pagamentos automáticos ainda não estão activos."}</p>
    </section>
    <section class="account-panel"><span class="overline">ACTIVIDADE</span><h2>Resumo de actividade</h2><div id="activity-summary" class="account-facts"><div><small>JOGOS INICIADOS</small><b>A carregar…</b></div><div><small>JOGOS DIFERENTES</small><b>—</b></div><div><small>ÚLTIMA ACTIVIDADE</small><b>—</b></div></div></section>`;
  $("profile-edit-form")?.addEventListener("submit", saveProfile);
  loadActivity();
  loadAdmin();
}

async function saveProfile(event) {
  event.preventDefault();
  const button = event.currentTarget.querySelector("button");
  button.disabled = true;
  try {
    const patch = {
      display_name: $("profile-name-input").value.trim(),
      username: $("profile-username-input").value.trim().toLowerCase(),
      avatar_url: $("profile-avatar-input").value.trim() || null,
      updated_at: new Date().toISOString()
    };
    const {data, error} = await supabase.from("profiles").update(patch).eq("id", user.id)
      .select("id,display_name,username,avatar_url,country,preferred_language,account_status,membership_tier,created_at,updated_at").single();
    if (error) throw error;
    profile = data;
    renderAccount();
    feedback("profile-feedback", "Perfil actualizado.");
  } catch (error) {
    feedback("profile-feedback", error.message || "Falha ao guardar o perfil.", true);
  } finally { button.disabled = false; }
}

async function loadActivity() {
  const host = $("activity-summary");
  if (!host || !user) return;
  try {
    const {data, error} = await supabase.from("game_activity").select("game_id,played_at")
      .eq("user_id", user.id).order("played_at", {ascending:false}).limit(500);
    if (error) throw error;
    host.innerHTML = `<div><small>JOGOS INICIADOS</small><b>${data?.length || 0}</b></div><div><small>JOGOS DIFERENTES</small><b>${new Set((data || []).map(item => item.game_id)).size}</b></div><div><small>ÚLTIMA ACTIVIDADE</small><b>${dateText(data?.[0]?.played_at)}</b></div>`;
  } catch (error) {
    host.innerHTML = '<div><small>ACTIVIDADE</small><b>Indisponível</b></div>';
    console.warn("Account activity", error);
  }
}

export async function recordGameStart(gameId) {
  if (!user || !isSupabaseReady || !/^[a-z0-9-]+$/.test(String(gameId))) return;
  const {error} = await supabase.from("game_activity").insert({user_id:user.id, game_id:gameId});
  if (error) console.warn("Activity not recorded", error);
}

async function loadAdmin() {
  const host = $("admin-dashboard");
  if (!host || !user || !isSupabaseReady) return;
  const {data, error} = await supabase.rpc("is_admin");
  if (error || data !== true) { admin = false; host.innerHTML = ""; return; }
  admin = true;
  host.innerHTML = `<section class="account-panel admin-panel"><span class="overline">ADMINISTRAÇÃO</span><h2>Imagens dos jogos</h2>
    <p class="account-hint">Carrega ou substitui as imagens que aparecem na página inicial e na colecção Jogos.</p>
    <div class="game-assets-admin">${["nante","sueca","pesca","dama","burro","queimess"].map(id=>`<label class="game-asset-upload"><span>${id[0].toUpperCase()+id.slice(1)}</span><input type="file" accept="image/png,image/jpeg,image/webp,image/avif" data-upload-game="${id}"><small id="asset-status-${id}">Escolher imagem</small></label>`).join("")}</div>
    <small id="game-assets-feedback" class="account-feedback" aria-live="polite"></small></section>
    <section class="account-panel admin-panel"><span class="overline">ADMINISTRAÇÃO</span><h2>Gestão de membros</h2>
    <form id="admin-search-form" class="admin-search"><input id="admin-search" placeholder="Pesquisar username, nome ou email"><button class="secondary-button">Pesquisar</button></form>
    <div id="admin-results" class="admin-results">A carregar utilizadores…</div></section>`;
  host.querySelectorAll("[data-upload-game]").forEach(input => input.addEventListener("change", uploadGameAsset));
  $("admin-search-form").addEventListener("submit", searchAdminUsers);
  await searchAdminUsers();
}

async function searchAdminUsers(event) {
  event?.preventDefault();
  if (!admin) return;
  const out = $("admin-results");
  if (!out) return;
  out.textContent = "A pesquisar…";
  try {
    const {data, error} = await supabase.rpc("admin_search_users", {p_search: $("admin-search")?.value.trim() || ""});
    if (error) throw error;
    out.innerHTML = data?.length ? data.map(member => `<article class="admin-user"><div><b>${esc(member.display_name)}</b><small>@${esc(member.username || "—")} · ${esc(member.email || "")}</small><small>${esc((member.membership_tier || "free").toUpperCase())} · ${esc(statusText(member.membership_status))} · expira ${dateText(member.ends_at)}</small></div><button type="button" class="secondary-button" data-user="${esc(member.id)}" data-name="${esc(member.display_name)}" data-tier="${esc(member.membership_tier || "free")}" data-status="${esc(member.membership_status || "free")}" data-ends="${esc(member.ends_at || "")}">Gerir</button></article>`).join("") : "Nenhum utilizador encontrado.";
    out.querySelectorAll("[data-user]").forEach(button => button.addEventListener("click", () => editMember(button.dataset.user, button.dataset.name, button.dataset.tier, button.dataset.status, button.dataset.ends)));
  } catch (error) { out.textContent = error.message || "Pesquisa indisponível."; }
}

function editMember(id, name, tier, status, endsAt) {
  const out = $("admin-results");
  const start = new Date();
  const end = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  const activeStart = membershipDateValue(status === "active" ? start : start);
  const storedEnd = endsAt ? new Date(endsAt) : null;
  const activeEnd = membershipDateValue(storedEnd && storedEnd > new Date() ? storedEnd : end);
  out.innerHTML = `<h3>${esc(name)}</h3><form id="admin-member-form" class="account-form">
    <label for="admin-tier">Nível</label><select id="admin-tier"><option value="free">FREE</option><option value="premium">PREMIUM</option></select>
    <label for="admin-status">Estado</label><select id="admin-status"><option value="active">Activo</option><option value="expired">Expirado</option><option value="cancelled">Cancelado</option></select>
    <label for="admin-start">Início da subscrição</label><input id="admin-start" type="datetime-local" value="${activeStart}">
    <label for="admin-end">Expiração</label><input id="admin-end" type="datetime-local" value="${activeEnd}">
    <button class="primary-button">Guardar membership</button><button type="button" class="secondary-button" id="admin-back">Voltar à lista</button><small id="admin-feedback" class="account-feedback"></small></form>`;
  $("admin-tier").value = tier === "premium" ? "premium" : "free";
  $("admin-status").value = ["active", "expired", "cancelled"].includes(status) ? status : "active";
  $("admin-tier").addEventListener("change", () => { if ($("admin-tier").value === "free") $("admin-status").value = "cancelled"; });
  $("admin-back").addEventListener("click", () => searchAdminUsers());
  $("admin-member-form").addEventListener("submit", async event => {
    event.preventDefault();
    const button = event.currentTarget.querySelector("button.primary-button");
    button.disabled = true;
    try {
      const toIso = value => value ? new Date(value).toISOString() : null;
      const selectedTier = $("admin-tier").value;
      const selectedStatus = selectedTier === "free" ? "cancelled" : $("admin-status").value;
      const {error} = await supabase.rpc("admin_set_membership", {
        p_user_id:id, p_tier:selectedTier, p_status:selectedStatus,
        p_starts_at:toIso($("admin-start").value), p_ends_at:toIso($("admin-end").value)
      });
      if (error) throw error;
      feedback("admin-feedback", "Membership actualizada.");
      await loadAccount(user);
    } catch (error) {
      feedback("admin-feedback", error.message || "Falha ao actualizar membership.", true);
    } finally { button.disabled = false; }
  });
}

function membershipDateValue(date) {
  return Number.isNaN(date.getTime()) ? "" : dateTimeLocal(date);
}

export async function loadGameAssets() {
  if (!isSupabaseReady) return;
  try {
    const {data,error}=await supabase.from("game_assets").select("game_id,public_url,updated_at");
    if(error) throw error;
    (data||[]).forEach(asset=>{
      document.querySelectorAll(`[data-game-image="${asset.game_id}"]`).forEach(img=>{img.src=asset.public_url;img.classList.add("has-image");});
    });
  } catch(error) { console.warn("Game images",error); }
}
async function uploadGameAsset(event) {
  const input=event.currentTarget; const gameId=input.dataset.uploadGame; const file=input.files?.[0];
  if(!file||!admin||!user) return;
  const status=$("asset-status-"+gameId); const feedbackNode=$("game-assets-feedback");
  if(!["image/png","image/jpeg","image/webp","image/avif"].includes(file.type)){feedbackNode.textContent="Formato inválido. Usa PNG, JPG, WebP ou AVIF.";return;}
  if(file.size>5*1024*1024){feedbackNode.textContent="A imagem não pode ultrapassar 5 MB.";return;}
  status.textContent="A carregar…";
  try {
    const ext=({"image/png":"png","image/jpeg":"jpg","image/webp":"webp","image/avif":"avif"})[file.type];
    const path=`${gameId}.${ext}`;
    const {error:uploadError}=await supabase.storage.from("game-art").upload(path,file,{upsert:true,contentType:file.type,cacheControl:"3600"});
    if(uploadError) throw uploadError;
    const {data:publicData}=supabase.storage.from("game-art").getPublicUrl(path);
    const publicUrl=`${publicData.publicUrl}?v=${Date.now()}`;
    const {error:dbError}=await supabase.from("game_assets").upsert({game_id:gameId,storage_path:path,public_url:publicUrl,updated_by:user.id,updated_at:new Date().toISOString()},{onConflict:"game_id"});
    if(dbError) throw dbError;
    document.querySelectorAll(`[data-game-image="${gameId}"]`).forEach(img=>{img.src=publicUrl;img.classList.add("has-image");});
    status.textContent="Imagem actualizada"; feedbackNode.textContent=`Imagem de ${gameId} actualizada.`;
  } catch(error) { status.textContent="Falha no envio"; feedbackNode.textContent=error.message||"Não foi possível carregar a imagem."; }
  finally { input.value=""; }
}
