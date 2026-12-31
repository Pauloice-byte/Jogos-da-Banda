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
    <details class="account-panel account-disclosure" open>
      <summary class="account-disclosure-summary"><div class="account-panel-head"><div class="profile-avatar account-avatar">${p.avatar_url ? `<img src="${esc(p.avatar_url)}" alt="Foto de perfil">` : esc(name.slice(0,1).toUpperCase())}</div><div><span class="overline">PERFIL DO JOGADOR</span><h2>${esc(name)}</h2><small>@${esc(p.username || "sem-username")} · ${esc(user.email || "")}</small></div><span class="disclosure-chevron" aria-hidden="true">⌄</span></div></summary>
      <div class="account-disclosure-body"><div class="account-facts"><div><small>CONTA CRIADA</small><b>${dateText(p.created_at || user.created_at)}</b></div><div><small>PAÍS</small><b>${esc(p.country || "AO")}</b></div><div><small>IDIOMA</small><b>${esc(p.preferred_language || "pt")}</b></div></div>
      <form id="profile-edit-form" class="account-form"><label for="profile-name-input">Nome de apresentação</label><input id="profile-name-input" maxlength="40" required value="${esc(name)}"><label for="profile-username-input">Username</label><input id="profile-username-input" maxlength="24" pattern="[A-Za-z0-9_]{3,24}" required value="${esc(p.username || "")}" placeholder="jogador_01"><label for="profile-avatar-input">URL da foto de perfil (opcional)</label><input id="profile-avatar-input" type="url" maxlength="500" value="${esc(p.avatar_url || "")}" placeholder="https://..."><button class="primary-button">Guardar alterações <b>→</b></button><small id="profile-feedback" class="account-feedback"></small></form></div>
    </details>
    <details class="account-panel account-disclosure"><summary class="account-disclosure-summary"><div><span class="overline">MEMBERSHIP ACTUAL</span><h2>${tier === "premium" ? "Banda Premium" : "Plano Free"}</h2><small class="account-summary-note">${tier === "premium" ? "A tua subscrição e validade" : "Conhece o teu plano actual"}</small></div><span class="disclosure-chevron" aria-hidden="true">⌄</span></summary><div class="account-disclosure-body"><div class="account-facts" id="membership-facts"><div><small>ESTADO</small><b>${statusText(subStatus)}</b></div><div><small>VÁLIDO ATÉ</small><b>${dateText(membership?.ends_at)}</b></div><div><small>PREÇO</small><b>${tier === "premium" ? "1.000 Kz/mês" : "Grátis"}</b></div></div><p class="account-hint">${tier === "premium" ? "A tua membership é gerida pela administração." : "A activação Premium é feita pela administração. Pagamentos automáticos ainda não estão activos."}</p></div></details>
    <details class="account-panel activity-panel account-disclosure"><summary class="account-disclosure-summary"><div><span class="overline">ACTIVIDADE</span><h2>Resumo de actividade</h2><small class="account-summary-note">Jogos e participação na Banda</small></div><span class="disclosure-chevron" aria-hidden="true">⌄</span></summary><div class="account-disclosure-body"><div id="activity-summary" class="account-facts"><div><small>JOGOS INICIADOS</small><b>A carregar…</b></div><div><small>JOGOS DIFERENTES</small><b>—</b></div><div><small>ÚLTIMA ACTIVIDADE</small><b>—</b></div></div></div></details>`;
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
  host.innerHTML = `<details class="account-panel admin-panel account-disclosure"><summary class="account-disclosure-summary"><div><span class="overline">ADMINISTRAÇÃO</span><h2>Imagens e vídeos dos jogos</h2><small class="account-summary-note">Carregar ou substituir os conteúdos de cada jogo</small></div><span class="disclosure-chevron">⌄</span></summary><div class="account-disclosure-body"><p class="account-hint">Carrega ou substitui as imagens que aparecem na página inicial e na colecção Jogos. Os vídeos são usados na pré-visualização do jogo.</p>
    <div class="game-assets-admin">${["nante","sueca","pesca","dama","burro","queimess"].map(id=>`<div class="game-asset-upload"><b>${id[0].toUpperCase()+id.slice(1)}</b><label>Imagem<input type="file" accept="image/png,image/jpeg,image/webp,image/avif" data-upload-game="${id}"></label><label>Vídeo curto<input type="file" accept="video/mp4,video/webm,video/quicktime" data-upload-preview="${id}"></label><small id="asset-status-${id}">Escolher imagem ou vídeo</small></div>`).join("")}</div>
    <small id="game-assets-feedback" class="account-feedback" aria-live="polite"></small></div></details>
    <details class="account-panel admin-panel account-disclosure"><summary class="account-disclosure-summary"><div><span class="overline">ADMINISTRAÇÃO</span><h2>Carrossel da página inicial</h2><small class="account-summary-note">Gerir imagens, vídeos, ordem e duração</small></div><span class="disclosure-chevron">⌄</span></summary><div class="account-disclosure-body"><p class="account-hint">Adiciona imagens ou vídeos sem som. Define título, ordem e duração de cada destaque.</p><form id="carousel-upload-form" class="account-form"><label for="carousel-title">Título</label><input id="carousel-title" maxlength="80" required><label for="carousel-caption">Descrição curta</label><input id="carousel-caption" maxlength="160"><label for="carousel-order">Ordem</label><input id="carousel-order" type="number" min="1" value="1"><label for="carousel-duration">Duração (segundos)</label><input id="carousel-duration" type="number" min="2" max="30" value="2"><label for="carousel-media">Imagem ou vídeo</label><input id="carousel-media" type="file" accept="image/png,image/jpeg,image/webp,image/avif,video/mp4,video/webm,video/quicktime" required><button class="primary-button">Adicionar destaque</button><small id="carousel-feedback" class="account-feedback" aria-live="polite"></small></form><div id="carousel-admin-list" class="carousel-admin-list"></div></div></details>
    <details class="account-panel admin-panel account-disclosure"><summary class="account-disclosure-summary"><div><span class="overline">ADMINISTRAÇÃO</span><h2>Gestão de membros</h2><small class="account-summary-note">Pesquisar e gerir subscrições</small></div><span class="disclosure-chevron">⌄</span></summary><div class="account-disclosure-body"><form id="admin-search-form" class="admin-search"><input id="admin-search" placeholder="Pesquisar username, nome ou email"><button class="secondary-button">Pesquisar</button></form>
    <div id="admin-results" class="admin-results">A carregar utilizadores…</div></div></details>`;
  host.querySelectorAll("[data-upload-game]").forEach(input => input.addEventListener("change", uploadGameAsset));
  host.querySelectorAll("[data-upload-preview]").forEach(input => input.addEventListener("change", uploadGamePreview));
  $("carousel-upload-form").addEventListener("submit", uploadCarouselItem);
  loadCarouselAdmin();
  $("admin-search-form").addEventListener("submit", searchAdminUsers);
  await searchAdminUsers();
}

async function uploadGamePreview(event) {
  const input=event.currentTarget, gameId=input.dataset.uploadPreview, file=input.files?.[0];
  if(!file||!admin||!user) return;
  const status=$("asset-status-"+gameId), feedbackNode=$("game-assets-feedback");
  if(!["video/mp4","video/webm","video/quicktime"].includes(file.type)){feedbackNode.textContent="Formato de vídeo inválido. Usa MP4, WebM ou MOV.";return;}
  if(file.size>25*1024*1024){feedbackNode.textContent="O vídeo não pode ultrapassar 25 MB.";return;}
  status.textContent="A carregar vídeo…";
  try {
    const ext=({"video/mp4":"mp4","video/webm":"webm","video/quicktime":"mov"})[file.type];
    const path=`previews/${gameId}.${ext}`;
    const {error:upErr}=await supabase.storage.from("game-art").upload(path,file,{upsert:true,contentType:file.type,cacheControl:"3600"}); if(upErr) throw upErr;
    const {data}=supabase.storage.from("game-art").getPublicUrl(path);
    const {error}=await supabase.from("game_previews").upsert({game_id:gameId,storage_path:path,preview_url:data.publicUrl,updated_by:user.id,updated_at:new Date().toISOString()},{onConflict:"game_id"}); if(error) throw error;
    status.textContent="Vídeo actualizado"; feedbackNode.textContent=`Pré-visualização de ${gameId} actualizada.`;
  } catch(error){status.textContent="Falha no vídeo";feedbackNode.textContent=error.message||"Não foi possível carregar o vídeo.";}
}
async function uploadCarouselItem(event) {
  event.preventDefault(); if(!admin||!user) return;
  const file=$("carousel-media").files?.[0], feedbackNode=$("carousel-feedback"); if(!file) return;
  const imageTypes=["image/png","image/jpeg","image/webp","image/avif"], videoTypes=["video/mp4","video/webm","video/quicktime"];
  const mediaType=videoTypes.includes(file.type)?"video":imageTypes.includes(file.type)?"image":null;
  if(!mediaType){feedbackNode.textContent="Formato não suportado.";return;}
  if(file.size>(mediaType==="video"?35:8)*1024*1024){feedbackNode.textContent="Ficheiro demasiado grande.";return;}
  feedbackNode.textContent="A carregar…";
  try {
    const ext=file.name.split(".").pop().toLowerCase().replace(/[^a-z0-9]/g,"");
    const path=`carousel/${crypto.randomUUID()}.${ext}`;
    const {error:upErr}=await supabase.storage.from("home-carousel").upload(path,file,{upsert:false,contentType:file.type,cacheControl:"3600"}); if(upErr) throw upErr;
    const {data}=supabase.storage.from("home-carousel").getPublicUrl(path);
    const {error}=await supabase.from("home_carousel_items").insert({title:$("carousel-title").value.trim(),caption:$("carousel-caption").value.trim(),media_url:data.publicUrl,storage_path:path,media_type:mediaType,sort_order:Number($("carousel-order").value)||1,display_seconds:Number($("carousel-duration").value)||2,created_by:user.id,is_active:true}); if(error) throw error;
    feedbackNode.textContent="Destaque adicionado."; $("carousel-upload-form").reset(); await loadCarouselAdmin();
  } catch(error){feedbackNode.textContent=error.message||"Falha ao adicionar destaque.";}
}
async function loadCarouselAdmin(){
  const host=$("carousel-admin-list"); if(!host||!admin) return;
  const {data,error}=await supabase.from("home_carousel_items").select("id,title,sort_order,display_seconds,is_active").order("sort_order",{ascending:true});
  if(error){host.textContent="Não foi possível carregar os destaques.";return;}
  host.innerHTML=(data||[]).map(item=>`<div class="carousel-admin-row"><span><b>${esc(item.title)}</b><small>${item.is_active?"Activo":"Oculto"}</small></span><label>Ordem<input type="number" min="1" value="${item.sort_order}" data-carousel-order="${item.id}"></label><label>Segundos<input type="number" min="2" max="30" value="${item.display_seconds}" data-carousel-duration="${item.id}"></label><button type="button" class="secondary-button" data-carousel-save="${item.id}">Guardar</button><button type="button" class="secondary-button" data-carousel-toggle="${item.id}" data-active="${item.is_active}">${item.is_active?"Ocultar":"Activar"}</button></div>`).join("")||"Ainda não existem destaques.";
  host.querySelectorAll("[data-carousel-save]").forEach(button=>button.addEventListener("click",async()=>{const id=button.dataset.carouselSave;const sort=Number(host.querySelector(`[data-carousel-order="${id}"]`).value);const duration=Number(host.querySelector(`[data-carousel-duration="${id}"]`).value);if(!Number.isInteger(sort)||sort<1||!Number.isInteger(duration)||duration<2||duration>30){feedback("carousel-feedback","Ordem ou duração inválida.",true);return;}const {error}=await supabase.from("home_carousel_items").update({sort_order:sort,display_seconds:duration}).eq("id",id);if(error){feedback("carousel-feedback",error.message,true);return;}feedback("carousel-feedback","Destaque actualizado.");await loadCarouselAdmin();}));
  host.querySelectorAll("[data-carousel-toggle]").forEach(button=>button.addEventListener("click",async()=>{const {error}=await supabase.from("home_carousel_items").update({is_active:button.dataset.active!=="true"}).eq("id",button.dataset.carouselToggle);if(error){host.textContent=error.message;return;}await loadCarouselAdmin();}));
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
