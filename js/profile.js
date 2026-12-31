import { supabase, isSupabaseReady } from "./supabase-client.js";
const $ = id => document.getElementById(id);
const esc = v => String(v ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dateText = v => v ? new Date(v).toLocaleDateString("pt-AO",{day:"2-digit",month:"short",year:"numeric"}) : "—";
const dateInput = v => { const d = v ? new Date(v) : new Date(); const local = new Date(d.getTime()-d.getTimezoneOffset()*60000); return local.toISOString().slice(0,16); };
const plusDaysInput = days => { const d=new Date(); d.setDate(d.getDate()+days); return dateInput(d); };
let user=null, profile=null;
const statusText = s => ({active:"Activo",expired:"Expirado",cancelled:"Cancelado",pending:"Pendente",free:"Free"}[s] || s || "Free");
const feedback = (id,msg,error=false)=>{const e=$(id);if(e){e.textContent=msg;e.classList.toggle("error",error);}};

export async function loadAccount(nextUser){
  user=nextUser||null; profile=null;
  if(user&&isSupabaseReady){const {data,error}=await supabase.from("profiles").select("id,display_name,username,avatar_url,membership_tier,created_at,updated_at").eq("id",user.id).maybeSingle();if(error)throw error;profile=data;}
  renderAccount();
}

export function renderAccount(){
  const host=$("account-dashboard"),adminHost=$("admin-dashboard");if(!host)return;
  if(!user){host.innerHTML='<p class="account-hint">Inicia sessão para consultar o teu perfil, subscrição e actividade.</p>';if(adminHost)adminHost.innerHTML="";return;}
  const p=profile||{},name=p.display_name||user.user_metadata?.display_name||"Jogador",tier=p.membership_tier||"free";
  host.innerHTML=`<section class="account-panel"><div class="account-panel-head"><div class="profile-avatar account-avatar">${p.avatar_url?`<img src="${esc(p.avatar_url)}" alt="Foto de perfil">`:esc(name.slice(0,1).toUpperCase())}</div><div><span class="overline">PERFIL DO JOGADOR</span><h2>${esc(name)}</h2><small>@${esc(p.username||"sem-username")} · ${esc(user.email||"")}</small></div></div><div class="account-facts"><div><small>CONTA CRIADA</small><b>${dateText(p.created_at||user.created_at)}</b></div><div><small>MEMBERSHIP</small><b>${tier.toUpperCase()}</b></div><div><small>EMAIL</small><b>${esc(user.email||"—")}</b></div></div><form id="profile-edit-form" class="account-form"><label for="profile-name-input">Nome de apresentação</label><input id="profile-name-input" maxlength="40" required value="${esc(name)}"><label for="profile-username-input">Username</label><input id="profile-username-input" maxlength="24" pattern="[A-Za-z0-9_]{3,24}" required value="${esc(p.username||"")}" placeholder="jogador_01"><label for="profile-avatar-input">URL da foto de perfil (opcional)</label><input id="profile-avatar-input" type="url" maxlength="500" value="${esc(p.avatar_url||"")}" placeholder="https://..."><button class="primary-button">Guardar alterações <b>→</b></button><small id="profile-feedback" class="account-feedback"></small></form></section><section class="account-panel"><span class="overline">MEMBERSHIP ACTUAL</span><h2>${tier==='premium'?'Banda Premium':'Plano Free'}</h2><div class="account-facts" id="membership-facts"><div><small>ESTADO</small><b>A carregar…</b></div><div><small>VALIDADE ATÉ</small><b>—</b></div><div><small>PREÇO</small><b>${tier==='premium'?'1.000 Kz/mês':'Grátis'}</b></div></div><p class="account-hint">Pagamentos ainda não activos. A activação Premium é feita pela administração nesta fase.</p></section><section class="account-panel"><span class="overline">ACTIVIDADE</span><h2>Resumo de actividade</h2><div id="activity-summary" class="account-facts"><div><small>JOGOS INICIADOS</small><b>A carregar…</b></div><div><small>JOGOS DIFERENTES</small><b>—</b></div><div><small>ÚLTIMA ACTIVIDADE</small><b>—</b></div></div></section>`;
  $("profile-edit-form")?.addEventListener("submit",saveProfile);loadMembership();loadAdmin();
}

async function saveProfile(e){
  e.preventDefault();const button=e.currentTarget.querySelector("button");button.disabled=true;
  try{const patch={display_name:$("profile-name-input").value.trim(),username:$("profile-username-input").value.trim().toLowerCase(),avatar_url:$("profile-avatar-input").value.trim()||null};const {data,error}=await supabase.from("profiles").update(patch).eq("id",user.id).select("id,display_name,username,avatar_url,membership_tier,created_at,updated_at").single();if(error)throw error;profile=data;const head=$("account-dashboard").querySelector(".account-panel-head");if(head){head.querySelector("h2").textContent=data.display_name;head.querySelector("small").textContent=`@${data.username} · ${user.email||""}`;const avatar=head.querySelector(".account-avatar");avatar.innerHTML=data.avatar_url?`<img src="${esc(data.avatar_url)}" alt="Foto de perfil">`:esc(data.display_name.slice(0,1).toUpperCase());}feedback("profile-feedback","Perfil actualizado.");}
  catch(err){feedback("profile-feedback",err.message||"Falha ao guardar.",true);}finally{button.disabled=false;}
}

async function loadMembership(){
  try{const {data,error}=await supabase.from("subscriptions").select("status,starts_at,ends_at,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(1);if(error)throw error;const s=data?.[0],expired=s?.status==="active"&&s.ends_at&&new Date(s.ends_at)<=new Date(),status=expired?"expired":(s?.status||(profile?.membership_tier||"free"));$("membership-facts").innerHTML=`<div><small>ESTADO</small><b>${statusText(status)}</b></div><div><small>VALIDADE ATÉ</small><b>${dateText(s?.ends_at)}</b></div><div><small>INÍCIO</small><b>${dateText(s?.starts_at)}</b></div>`;const {data:a,error:ae}=await supabase.from("game_activity").select("game_id,played_at").eq("user_id",user.id).order("played_at",{ascending:false}).limit(500);if(ae)throw ae;$("activity-summary").innerHTML=`<div><small>JOGOS INICIADOS</small><b>${a?.length||0}</b></div><div><small>JOGOS DIFERENTES</small><b>${new Set((a||[]).map(x=>x.game_id)).size}</b></div><div><small>ÚLTIMA ACTIVIDADE</small><b>${dateText(a?.[0]?.played_at)}</b></div>`;}
  catch(err){$("membership-facts").innerHTML='<div><small>ESTADO</small><b>Indisponível</b></div>';$ ("activity-summary").innerHTML='<div><small>ACTIVIDADE</small><b>Indisponível</b></div>';console.warn("Account summary",err);}
}

export async function recordGameStart(gameId){if(!user||!isSupabaseReady)return;const {error}=await supabase.from("game_activity").insert({user_id:user.id,game_id:gameId});if(error)console.warn("Activity not recorded",error);}

async function loadAdmin(){
  const host=$("admin-dashboard");if(!host||!user||!isSupabaseReady)return;
  const {data,error}=await supabase.rpc("is_admin");if(error||data!==true){host.innerHTML="";return;}
  host.innerHTML='<section class="account-panel admin-panel"><span class="overline">ADMINISTRAÇÃO</span><h2>Gestão de membros</h2><form id="admin-search-form" class="admin-search"><input id="admin-search" placeholder="Pesquisar username, nome ou email"><button class="secondary-button">Pesquisar</button></form><div id="admin-results" class="admin-results">Pesquisa utilizadores para começar.</div></section>';
  $("admin-search-form").addEventListener("submit",searchAdmin);
}

async function searchAdmin(e){
  e?.preventDefault();const out=$("admin-results");if(!out)return;out.textContent="A pesquisar…";
  try{const {data,error}=await supabase.rpc("admin_search_users",{p_search:$("admin-search").value.trim()});if(error)throw error;out.innerHTML=data?.length?data.map(u=>`<article class="admin-user"><div><b>${esc(u.display_name)}</b><small>@${esc(u.username||"—")} · ${esc(u.email)}</small><small>${esc(u.membership_tier)} · ${esc(u.membership_status||"free")} · expira ${dateText(u.ends_at)}</small></div><button class="secondary-button" data-user="${esc(u.id)}" data-name="${esc(u.display_name)}" data-tier="${esc(u.membership_tier)}" data-status="${esc(u.membership_status||"free")}" data-ends="${esc(u.ends_at||"")}">Gerir</button></article>`).join(""):"Nenhum utilizador encontrado.";out.querySelectorAll("[data-user]").forEach(b=>b.addEventListener("click",()=>editMember(b.dataset.user,b.dataset.name,b.dataset.tier,b.dataset.status,b.dataset.ends)));}
  catch(err){out.textContent=err.message||"Pesquisa indisponível.";}
}

function editMember(id,name,tier="free",status="active",endsAt=""){
  const out=$("admin-results");out.innerHTML=`<h3>${esc(name)}</h3><form id="admin-member-form" class="account-form"><label for="admin-tier">Nível</label><select id="admin-tier"><option value="free">FREE</option><option value="premium">PREMIUM</option></select><label for="admin-status">Estado</label><select id="admin-status"><option value="active">Activo</option><option value="expired">Expirado</option><option value="cancelled">Cancelado</option></select><label for="admin-start">Início da subscrição</label><input id="admin-start" type="datetime-local"><label for="admin-end">Expiração</label><input id="admin-end" type="datetime-local"><button class="primary-button">Guardar membership</button><button type="button" id="admin-back" class="secondary-button">Voltar à pesquisa</button><small id="admin-feedback" class="account-feedback"></small></form>`;
  $("admin-tier").value=tier==="premium"?"premium":"free";$("admin-status").value=["active","expired","cancelled"].includes(status)?status:"active";$("admin-start").value=dateInput(new Date());$("admin-end").value=endsAt?dateInput(endsAt):plusDaysInput(30);
  $("admin-back").addEventListener("click",()=>searchAdmin());
  $("admin-member-form").addEventListener("submit",async e=>{e.preventDefault();const button=e.currentTarget.querySelector("button[type='submit'],button:not([type])");button.disabled=true;try{const selectedTier=$("admin-tier").value,selectedStatus=$("admin-status").value,iso=v=>v?new Date(v).toISOString():null;const {error}=await supabase.rpc("admin_set_membership",{p_user_id:id,p_tier:selectedTier,p_status:selectedStatus,p_starts_at:iso($("admin-start").value),p_ends_at:iso($("admin-end").value)});if(error)throw error;feedback("admin-feedback","Membership actualizada com sucesso.");await searchAdmin();if(id===user.id){const {data}=await supabase.from("profiles").select("id,display_name,username,avatar_url,membership_tier,created_at,updated_at").eq("id",user.id).maybeSingle();profile=data;renderAccount();}}catch(err){feedback("admin-feedback",err.message||"Falha ao actualizar.",true);}finally{button.disabled=false;}});
}
