import { state, setLanguage } from "./state.js";
import { applyTranslations } from "./i18n.js";
import { signIn, signUp, signOut, loadProfile, onAuthChange, getCurrentUser } from "./auth.js";
import { supabase, isSupabaseReady } from "./supabase-client.js";
import { loadAccount, loadGameAssets, recordGameStart } from "./profile.js";
import { games, getGame } from "./games/registry.js";
import { createSuecaState, playSuecaCard, chooseSuecaAiCard, getSuecaCardLabel, getLegalSuecaCards } from "./games/engines/sueca.js";
import { createDamaState, getDamaLegalMoves, applyDamaMove, chooseDamaAiMove } from "./games/engines/dama.js";
import { createBurroState, playBurroCard, chupaBurroCards, getBurroLegalCards, chooseBurroAiAction, BURRO_SUITS } from "./games/engines/burro.js";
import { createNanteState, rollNanteDice, useNanteDie, combineNanteDice, passNanteDie, rerollNanteDice, applyNanteBonus, applyNanteFinishBonus, getNanteLegalPieces, getNanteCurrentPlayer, getPiecePosition, TRACK, TRACK_LENGTH, SAFE_INDICES, FICHA_INDICES, SECTION_LABELS, FINISH_LANES, ROMAN_NUMERALS, PLAYERS, BASE_POSITIONS } from "./games/engines/nante.js";
import { showModal, hideModal, bindModalClose } from "./ui/navigation.js";
import { toast } from "./ui/notifications.js";

const $ = id => document.getElementById(id);
const languageButton = $("language-toggle");
let deferredInstallPrompt = null;
let installPromptBusy = false;
let pendingGameId = null;
let selectedPreviewGameId = null;
let selectedPreviewRoom = null;
let activeTableNumber = null;
let carouselTimeout = null;
let pwaInstalled = false;
let featureCarouselItems = [];
let featureCarouselIndex = 0;
let featureCarouselTimer = null;
let suecaState = null;
let burroState = null;
let burroAiTimer = null;
let burroIsDealing = false;
let burroDealSoundTimer = null;
let suecaAiTimer = null;
let suecaIsDealing = false;
let suecaAudioContext = null;
let suecaDealSoundTimer = null;
let damaState = null;
let damaAiTimer = null;
let nanteState = null;
let nanteRolling = false;
let nanteHumanColor = "blue";
let nanteSelectedDie = null;
let nanteSelectedPiece = null;
let nanteAiTimer = null;
let nanteAudioContext = null;
let nanteAnimatedPiece = null;
let nantePendingMotion = null;
let nanteRoomId = null;
let nanteRoomRevision = -1;
let nanteRoomChannel = null;
let nanteViewer = false;
let nantePersistInFlight = false;
let nantePersistPending = false;
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
const isInstalled = () => pwaInstalled || isStandalone() || localStorage.getItem("jdb-pwa-installed") === "true";
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const translations = {
  pt: { guest:"jogador", home:"Início", gamePending:"Este jogo ainda está a ser preparado. Estamos a confirmar as regras e a desenvolver a experiência antes de abrir as partidas.", notify:"A lista de notificações será activada numa próxima versão.", premium:"A subscrição Premium é activada manualmente pela administração. Pagamentos automáticos ainda não estão disponíveis.", signedIn:"Sessão iniciada.", signedOut:"Sessão terminada.", loginLabel:"Entrar ou criar conta", logout:"Terminar sessão", visitor:"Visitante", emailHint:"Entra para sincronizar a tua conta", language:"Português", installApp:"Instalar aplicação", installAction:"Instalar", installCardTitle:"Leva a Banda contigo.", installCardText:"Instala a aplicação para abrir mais rápido, directamente do teu ecrã inicial.", installReady:"Disponível", installUnavailable:"Ver instruções", installDone:"Aplicação instalada", installModalTitle:"Instala a aplicação.", installModalText:"Adiciona Jogos da Banda ao teu ecrã inicial para uma experiência mais rápida e imersiva.", gotIt:"Entendi", iosInstall:"No Safari, toca em Partilhar e escolhe ‘Adicionar ao ecrã principal’. Depois confirma em ‘Adicionar’.", androidInstall:"Se a janela de instalação não aparecer, abre o menu do Chrome (⋮) e escolhe ‘Instalar aplicação’ ou ‘Adicionar ao ecrã inicial’.", desktopInstall:"Usa o ícone de instalação na barra de endereço do teu navegador, ou procura ‘Instalar Jogos da Banda’ no menu do navegador.", installedMessage:"Jogos da Banda já está instalado neste dispositivo.", installFailed:"Não foi possível abrir a instalação. Consulta as instruções.", about:"Jogos da Banda é uma plataforma de jogos criada para aproximar pessoas através dos clássicos que fazem parte da nossa cultura." },
  en: { guest:"player", home:"Home", gamePending:"This game is still in preparation. We are confirming the rules and building the experience before opening matches.", notify:"Notifications will be available in a future version.", premium:"Premium membership is currently activated manually by an administrator. Automatic payments are not available yet.", signedIn:"You are signed in.", signedOut:"You are signed out.", loginLabel:"Log in or create account", logout:"Sign out", visitor:"Guest", emailHint:"Log in to sync your account", language:"English", installApp:"Install app", installAction:"Install", installCardTitle:"Take the Banda with you.", installCardText:"Install the app for a faster launch, right from your home screen.", installReady:"Available", installUnavailable:"View instructions", installDone:"App installed", installModalTitle:"Install the app.", installModalText:"Add Jogos da Banda to your home screen for a faster, more immersive experience.", gotIt:"Got it", iosInstall:"In Safari, tap Share and choose ‘Add to Home Screen’. Then confirm by tapping ‘Add’. ", androidInstall:"If the install prompt does not appear, open the Chrome menu (⋮) and choose ‘Install app’ or ‘Add to Home screen’.", desktopInstall:"Use the install icon in your browser's address bar, or look for ‘Install Jogos da Banda’ in the browser menu.", installedMessage:"Jogos da Banda is already installed on this device.", installFailed:"The install prompt could not be opened. See the instructions.", about:"Jogos da Banda is a gaming platform created to bring people together through classics that are part of our culture." }
};
const t = key => translations[state.language]?.[key] || translations.pt[key] || key;

function renderLanguage() {
  setLanguage(state.language);
  applyTranslations(state.language);
  languageButton.textContent = state.language === "pt" ? "EN" : "PT";
  $("profile-language-value").textContent = t("language");
  const suecaStatus = state.language === "pt" ? "JOGÁVEL" : "PLAYABLE";
  const suecaCatalogStatus = state.language === "pt" ? "JOGÁVEL AGORA" : "PLAY NOW";
  const nanteStatus = state.language === "pt" ? "JOGÁVEL" : "PLAYABLE";
  const nanteCatalogStatus = state.language === "pt" ? "JOGÁVEL AGORA" : "PLAY NOW";
  const rowStatus = document.querySelector('[data-game="sueca"] .game-state');
  const catalogStatus = document.querySelector('[data-game="sueca"] .catalog-meta em');
  if (rowStatus) rowStatus.textContent = suecaStatus;
  if (catalogStatus) catalogStatus.textContent = suecaCatalogStatus;
  const burroRowStatus = document.querySelector('[data-game="burro"] .game-state');
  const burroCatalog = document.querySelector('[data-game="burro"] .catalog-meta em');
  if (burroRowStatus) burroRowStatus.textContent = state.language === "pt" ? "JOGÁVEL" : "PLAYABLE";
  if (burroCatalog) burroCatalog.textContent = state.language === "pt" ? "JOGÁVEL AGORA" : "PLAY NOW";
  const nanteRowStatus = document.querySelector('[data-game="nante"] .game-state');
  const nanteCatalog = document.querySelector('[data-game="nante"] .catalog-meta em');
  if (nanteRowStatus) nanteRowStatus.textContent = nanteStatus;
  if (nanteCatalog) nanteCatalog.textContent = nanteCatalogStatus;
  if (nanteState) renderNante();
}
function renderAuth() {
  const user = state.user;
  const displayName = state.profile?.display_name || user?.user_metadata?.display_name || user?.email?.split("@")[0] || t("guest");
  const initial = displayName.slice(0, 1).toUpperCase();
  const memberBadge = document.querySelector("#profile-card-membership");
  if (memberBadge) memberBadge.textContent = state.profile?.membership_tier === "premium" ? "PREMIUM" : "FREE";
  $("profile-button").textContent = initial;
  $("profile-avatar-large").textContent = initial;
  $("profile-display-name").textContent = user ? displayName : t("visitor");
  $("profile-email").textContent = user?.email || t("emailHint");
  $("welcome-name").textContent = user ? displayName.split(" ")[0] : t("guest");
  $("profile-login-label").textContent = user ? t("logout") : t("loginLabel");
  $("signout-button").classList.toggle("hidden", !user);
  $("profile-login").classList.toggle("hidden", Boolean(user));
  $("profile-button").setAttribute("aria-label", user ? `Perfil de ${displayName}` : "Perfil");

  const guestJoinCard = $("guest-join-card");
  if (guestJoinCard) {
    guestJoinCard.classList.toggle("hidden", Boolean(user));
    $("guest-join-kicker").textContent = state.language === "pt" ? "ENTRA NA BANDA" : "JOIN THE BANDA";
    $("guest-join-title").textContent = state.language === "pt"
      ? "Cria a tua conta gratuita para jogar."
      : "Create your free account to play.";
    $("guest-join-description").textContent = state.language === "pt"
      ? "Explora a plataforma e conhece os jogos à vontade. Para iniciar uma partida, cria uma conta ou entra na tua."
      : "Explore the platform and discover the games. Register or log in when you are ready to play.";
    $("home-signup-button").innerHTML = state.language === "pt"
      ? "Criar conta gratuita <b>→</b>"
      : "Create a free account <b>→</b>";
    $("home-login-button").textContent = state.language === "pt"
      ? "Já tenho conta? Entrar"
      : "Already have an account? Log in";
    $("keep-signed-in-label").textContent = state.language === "pt"
      ? "Manter sessão iniciada neste dispositivo"
      : "Keep me signed in on this device";
  }
}
const APP_SCREENS = ["home", "games", "play", "rewards", "profile"];
let navigatingFromHistory = false;
function renderScreen(screen, scroll = true) {
  const valid = APP_SCREENS.includes(screen) ? screen : "home";
  document.querySelectorAll("[data-screen]").forEach(section => section.classList.toggle("active", section.dataset.screen === valid));
  document.querySelectorAll("[data-tab]").forEach(button => button.classList.toggle("active", button.dataset.tab === valid));
  document.documentElement.dataset.appScreen = valid;
  if (scroll) window.scrollTo({ top: 0, behavior: "auto" });
}
function navigate(screen, options = {}) {
  const valid = APP_SCREENS.includes(screen) ? screen : "home";
  const current = document.documentElement.dataset.appScreen || "home";
  if (current === valid) return;
  renderScreen(valid, options.scroll !== false);
  try {
    if (!options.fromHistory && !navigatingFromHistory) history.pushState({ jdbScreen: valid }, "", `#${valid}`);
    localStorage.setItem("jdb-current-screen", valid);
  } catch (error) { console.warn("Navigation state", error); }
}
function restoreScreen() {
  const fromHash = location.hash.replace(/^#/, "");
  const stored = localStorage.getItem("jdb-current-screen");
  const screen = APP_SCREENS.includes(fromHash) ? fromHash : (APP_SCREENS.includes(stored) ? stored : "home");
  history.replaceState({ jdbScreen: screen }, "", `#${screen}`);
  renderScreen(screen, false);
  window.addEventListener("popstate", event => {
    const openModal = document.querySelector(".modal-backdrop:not(.hidden)");
    if (openModal) {
      hideModal(openModal.id);
      const current = document.documentElement.dataset.appScreen || "home";
      history.pushState({ jdbScreen: current }, "", `#${current}`);
      return;
    }
    const target = event.state?.jdbScreen || location.hash.replace(/^#/, "") || "home";
    navigatingFromHistory = true;
    renderScreen(APP_SCREENS.includes(target) ? target : "home", true);
    localStorage.setItem("jdb-current-screen", APP_SCREENS.includes(target) ? target : "home");
    navigatingFromHistory = false;
  });
  window.addEventListener("keydown", event => {
    if (event.key === "Escape" && !document.querySelector(".modal-backdrop:not(.hidden)")) {
      if (history.state?.jdbScreen && history.length > 1) history.back();
    }
  });
}
function openAuth(mode = "login") {
  state.authMode = mode;
  const signup = mode === "signup";
  $("auth-title").textContent = signup ? (state.language === "pt" ? "Cria a tua conta." : "Create your account.") : (state.language === "pt" ? "Bem-vindo de volta." : "Welcome back.");
  $("auth-subtitle").textContent = signup ? (state.language === "pt" ? "Junta-te à comunidade Jogos da Banda." : "Join the Jogos da Banda community.") : (state.language === "pt" ? "Entra na tua conta para continuares." : "Log in to continue.");
  $("name-label").classList.toggle("hidden", !signup);
  $("auth-name").classList.toggle("hidden", !signup);
  $("auth-password").autocomplete = signup ? "new-password" : "current-password";
  $("auth-submit").innerHTML = signup ? (state.language === "pt" ? "Criar conta <b>→</b>" : "Create account <b>→</b>") : (state.language === "pt" ? "Entrar <b>→</b>" : "Log in <b>→</b>");
  $("auth-feedback").textContent = "";
  $("keep-signed-in").checked = false;
  showModal("auth-modal");
}
function showGame(gameId) {
  const game = getGame(gameId);
  if (!game) return;
  selectedPreviewGameId = gameId;
  selectedPreviewRoom = null;
  activeTableNumber = null;
  showActiveTableNumber();
  const index = games.indexOf(game) + 1;
  $("game-modal-kicker").textContent = `${state.language === "pt" ? "JOGO" : "GAME"} / ${String(index).padStart(2, "0")}`;
  $("game-modal-title").textContent = game.name;
  $("game-modal-symbol").textContent = game.symbol;
  const descriptions = {nante:"Estratégia, sorte e tradição. Reúne a tua equipa e prepara o tabuleiro.",sueca:"Quatro jogadores, duas equipas e uma partida de cartas cheia de estratégia.",burro:"Um clássico de cartas para quatro jogadores.",dama:"O clássico jogo de tabuleiro: Cuca contra Eka.",pesca:"Um clássico de cartas com regras locais.",queimess:"Jogo de cartas tradicional."};
  $("game-modal-description").textContent = descriptions[gameId] || game.description || "Escolhe uma mesa e junta-te à diversão.";
  const image = document.querySelector(`[data-game-image="${gameId}"]`);
  const previewImage = $("game-preview-image");
  const imageUrl = image?.currentSrc || (image?.getAttribute("src") || "");
  if(imageUrl){previewImage.src=imageUrl;previewImage.classList.remove("hidden");}else{previewImage.removeAttribute("src");previewImage.classList.add("hidden");}
  $("game-preview-video").classList.add("hidden");
  $("game-feedback").textContent = "";
  loadGamePreview(gameId);
  loadGameTables(gameId);
  showModal("game-modal");
}
async function loadGamePreview(gameId) {
  if (!isSupabaseReady) return;
  try {
    const {data,error}=await supabase.from("game_previews").select("preview_url").eq("game_id",gameId).maybeSingle();
    if(error||!data?.preview_url||selectedPreviewGameId!==gameId||$("game-modal").classList.contains("hidden")) return;
    const video=$("game-preview-video"); video.src=data.preview_url; video.classList.remove("hidden"); $("game-preview-image").classList.add("hidden");
    video.muted=true; video.playsInline=true; video.play().catch(()=>{});
  } catch(error) { console.warn("Game preview",error); }
}
async function loadGameTables(gameId) {
  const host=$("game-tables-grid");
  selectedPreviewRoom=null;
  const maxPlayers={nante:4,sueca:4,burro:4,dama:2,pesca:4,queimess:4}[gameId]||4;
  const emptyCard=i=>`<button type="button" class="game-table-card is-selectable" data-table-create="${i+1}"><b>Mesa ${String(i+1).padStart(2,"0")}</b><small>Sem partida aberta</small><span>Disponível · criar mesa</span><em>Seleccionar</em></button>`;
  host.innerHTML=Array.from({length:4},(_,i)=>emptyCard(i)).join("");
  $("game-table-count").textContent="4 mesas";
  if(!isSupabaseReady) { bindTableSelection(host,[]); return; }
  try {
    const {data,error}=await supabase.from("game_rooms").select("id,room_code,status,max_players,created_by,created_at,game_players(user_id,seat,status)").eq("game_id",gameId).eq("visibility","public").in("status",["waiting","active"]).order("created_at",{ascending:false}).limit(60);
    if(error) throw error;
    const rooms=data||[];
    const visibleRooms=rooms.slice(0,4);
    const cards=visibleRooms.map((room,i)=>{
      const players=(room.game_players||[]).filter(player=>player.status!=="left");
      const count=players.length; const full=count>=room.max_players;
      const canJoin=room.status==="waiting"&&!full;
      const canWatch=gameId==="nante"&&room.status==="active";
      const tableNo=i+1;
      return `<button type="button" class="game-table-card ${canJoin||canWatch?"is-selectable":"is-full"}" data-room="${room.id}" data-table-number="${tableNo}" ${canJoin||canWatch?"":"disabled"}><b>Mesa ${String(tableNo).padStart(2,"0")}</b><small>${room.status==="active"?"Partida em curso":"À espera de jogadores"} · ${count}/${room.max_players}</small><span>${canWatch?"Assistir à partida":full?"Lotada":"Vaga disponível"}</span>${canJoin||canWatch?"<em>Seleccionar</em>":""}</button>`;
    });
    const allFourFull=visibleRooms.length>=4&&visibleRooms.every(room=>room.status!=="waiting"||(room.game_players||[]).filter(p=>p.status!=="left").length>=room.max_players);
    const visible=[...cards];
    while(visible.length<4) visible.push(emptyCard(visible.length));
    if(allFourFull) visible.push(emptyCard(visible.length));
    host.innerHTML=visible.join("");
    $("game-table-count").textContent=`${visible.length} ${visible.length===1?"mesa":"mesas"}`;
    bindTableSelection(host,rooms);
  } catch(error) {
    console.warn("Game tables",error);
    host.innerHTML=Array.from({length:4},(_,i)=>emptyCard(i)).join("");
    bindTableSelection(host,[]);
    $("game-feedback").textContent="Não foi possível carregar as mesas. Podes tentar novamente.";
  }
}
function bindTableSelection(host,rooms) {
  host.querySelectorAll("[data-room],[data-table-create]").forEach(card=>card.addEventListener("click",()=>{
    host.querySelectorAll(".game-table-card").forEach(item=>item.classList.remove("selected"));
    card.classList.add("selected");
    const room=rooms.find(item=>item.id===card.dataset.room);
    selectedPreviewRoom=room?{id:room.id,number:Number(card.dataset.tableNumber),room}:{id:null,number:Number(card.dataset.tableCreate),create:true};
    const launch=$('launch-preview-game');
    if(launch) launch.innerHTML=selectedPreviewRoom.room?.status==='active'&&selectedPreviewGameId==='nante'?'Assistir à mesa <b>→</b>':'Jogar agora <b>→</b>';
    $("game-feedback").textContent=`Mesa ${String(selectedPreviewRoom.number).padStart(2,"0")} seleccionada. ${selectedPreviewRoom.room?.status==='active'&&selectedPreviewGameId==='nante'?'Clica para assistir à partida.':'Clica em Jogar agora para entrar.'}`;
  }));
}
async function joinSelectedTable(gameId) {
  if(!state.user) throw new Error("Entra na tua conta para escolher uma mesa.");
  if(!selectedPreviewRoom) throw new Error("Selecciona primeiro uma mesa.");
  const roomMax={nante:4,sueca:4,burro:4,dama:2,pesca:4,queimess:4}[gameId]||4;
  if(selectedPreviewRoom.create) {
    const roomCode=`JDB-${crypto.randomUUID().replace(/-/g,"").slice(0,8).toUpperCase()}`;
    const {data:room,error}=await supabase.from("game_rooms").insert({game_id:gameId,created_by:state.user.id,room_code:roomCode,visibility:"public",status:"waiting",max_players:roomMax,points_entry:0}).select("id").single();
    if(error) throw error;
    const {error:playerError}=await supabase.from("game_players").insert({room_id:room.id,user_id:state.user.id,seat:1,status:"joined"});
    if(playerError) throw playerError;
    return {id:room.id,created:true};
  }
  const room=selectedPreviewRoom.room;
  if(room.status!=="waiting") throw new Error("Esta partida já começou e ainda não permite novas entradas.");
  const players=(room.game_players||[]).filter(player=>player.status!=="left");
  if(players.some(player=>player.user_id===state.user.id)) return {id:room.id,created:false};
  const occupied=new Set(players.map(player=>Number(player.seat)));
  let seat=1; while(occupied.has(seat)&&seat<=room.max_players) seat++;
  if(seat>room.max_players) throw new Error("Esta mesa acabou de ficar lotada. Escolhe outra mesa.");
  const {error}=await supabase.from("game_players").insert({room_id:room.id,user_id:state.user.id,seat,status:"joined"});
  if(error) throw error;
  return {id:room.id,created:false};
}
async function launchPreviewGame() {
  const gameId=selectedPreviewGameId;
  if(!gameId) return;
  const playable=["nante","sueca","burro","dama"];
  if(!state.user && playable.includes(gameId)) { pendingGameId=gameId; hideModal("game-modal"); openAuth("signup"); $("auth-feedback").textContent="Cria uma conta gratuita ou entra para começares a jogar."; return; }
  if(!selectedPreviewRoom) { $("game-feedback").textContent="Selecciona uma mesa antes de continuar."; return; }
  const button=$("launch-preview-game"); button.disabled=true;
  try {
    if(gameId==="nante") {
      let roomId=selectedPreviewRoom.id;
      let created=false;
      if(selectedPreviewRoom.create) {
        const result=await joinSelectedTable(gameId); roomId=result.id; created=true;
      } else if(selectedPreviewRoom.room.status==="waiting") {
        const result=await joinSelectedTable(gameId); roomId=result.id;
        created=selectedPreviewRoom.room.created_by===state.user.id;
      }
      activeTableNumber=selectedPreviewRoom.number;
      showActiveTableNumber();
      await recordGameStart(gameId);
      hideModal("game-modal");
      await startNanteRoom(roomId,activeTableNumber,created);
      return;
    }
    if(playable.includes(gameId)) {
      await joinSelectedTable(gameId);
      activeTableNumber=selectedPreviewRoom.number;
      showActiveTableNumber();
      await recordGameStart(gameId);
    }
    hideModal("game-modal");
    const game=getGame(gameId); state.selectedGame=game;
    if(gameId==="nante") startNante(); else if(gameId==="sueca") startSueca(); else if(gameId==="burro") startBurro(); else if(gameId==="dama") startDama();
    else { $("game-modal-description").textContent=t("gamePending"); showModal("game-modal"); }
  } catch(error) { $("game-feedback").textContent=error.message||"Não foi possível entrar nesta mesa."; }
  finally { button.disabled=false; }
}
function showActiveTableNumber() {
  document.querySelectorAll("[data-active-table]").forEach(node=>{node.textContent=activeTableNumber?`MESA ${String(activeTableNumber).padStart(2,"0")}`:"";node.classList.toggle("hidden",!activeTableNumber);});
}

async function loadFeatureCarousel() {
  if(!isSupabaseReady) { renderFeatureCarousel(); return; }
  try {
    const {data,error}=await supabase.from("home_carousel_items").select("id,title,caption,media_url,media_type,display_seconds,sort_order,game_id").eq("is_active",true).order("sort_order",{ascending:true}).order("created_at",{ascending:true});
    if(error) throw error;
    featureCarouselItems=data||[]; featureCarouselIndex=0; renderFeatureCarousel();
  } catch(error) { console.warn("Homepage carousel",error); featureCarouselItems=[]; renderFeatureCarousel(); }
}
function renderFeatureCarousel() {
  const media=$("feature-carousel-media"); if(!media) return;
  if(carouselTimeout) clearTimeout(carouselTimeout);
  if(!featureCarouselItems.length) {
    const gameImages=[...document.querySelectorAll("[data-game-image]")].filter((node,index,array)=>array.findIndex(x=>x.dataset.gameImage===node.dataset.gameImage)===index&&node.currentSrc);
    if(gameImages.length) { const image=gameImages[featureCarouselIndex%gameImages.length]; media.innerHTML=`<img src="${image.currentSrc}" alt="${image.dataset.gameImage}">`; carouselTimeout=setTimeout(()=>{featureCarouselIndex=(featureCarouselIndex+1)%gameImages.length;renderFeatureCarousel();},2000); }
    else media.innerHTML='<div class="feature-carousel-empty">Jogos da Banda</div>';
    return;
  }
  const item=featureCarouselItems[featureCarouselIndex%featureCarouselItems.length];
  const safeUrl=String(item.media_url||"").replace(/&/g,"&amp;").replace(/"/g,"&quot;");
  const safeTitle=String(item.title||"Destaque").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  media.innerHTML=item.media_type==="video"?`<video autoplay muted loop playsinline preload="metadata" src="${safeUrl}" aria-label="${safeTitle}"></video>`:`<img src="${safeUrl}" alt="${safeTitle}">`;
  $("feature-carousel-caption").textContent=item.caption||item.title||"Clássicos, amigos e bons momentos.";
  const seconds=Math.max(2,Math.min(30,Number(item.display_seconds)||2));
  carouselTimeout=setTimeout(()=>{featureCarouselIndex=(featureCarouselIndex+1)%featureCarouselItems.length;renderFeatureCarousel();},seconds*1000);
}
function openFeatureDetail() {
  const item=featureCarouselItems[featureCarouselIndex%Math.max(1,featureCarouselItems.length)];
  if(!item) { navigate("games"); return; }
  const host=$("feature-detail-content");
  host.innerHTML=`<div class="feature-detail-media">${item.media_type==="video"?`<video autoplay muted loop playsinline src="${item.media_url}"></video>`:`<img src="${item.media_url}" alt="${item.title||"Destaque"}">`}</div><span class="overline">DESTAQUE DA BANDA</span><h2>${item.title||"Jogos da Banda"}</h2><p>${item.caption||""}</p><button class="primary-button" id="feature-detail-games">Ver jogos <b>→</b></button>`;
  $("feature-detail-games").addEventListener("click",()=>{hideModal("feature-detail-modal");navigate("games");});
  showModal("feature-detail-modal");
}

function getSuecaAudio() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!suecaAudioContext) suecaAudioContext = new AudioContextClass();
  if (suecaAudioContext.state === "suspended") suecaAudioContext.resume();
  return suecaAudioContext;
}

function playSuecaSound(type = "play") {
  const ctx = getSuecaAudio();
  if (!ctx) return;
  const now = ctx.currentTime;
  const noise = (duration = .07, gain = .035, offset = 0, filterType = "highpass") => {
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const amp = ctx.createGain();
    source.buffer = buffer; filter.type = filterType; filter.frequency.value = 900;
    amp.gain.setValueAtTime(.0001, now + offset);
    amp.gain.exponentialRampToValueAtTime(gain, now + offset + .008);
    amp.gain.exponentialRampToValueAtTime(.0001, now + offset + duration);
    source.connect(filter); filter.connect(amp); amp.connect(ctx.destination);
    source.start(now + offset);
  };
  const tone = (frequency, duration, gain, wave = "sine", offset = 0) => {
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(frequency, now + offset);
    amp.gain.setValueAtTime(0.0001, now + offset);
    amp.gain.exponentialRampToValueAtTime(gain, now + offset + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + offset + duration);
    osc.connect(amp); amp.connect(ctx.destination);
    osc.start(now + offset); osc.stop(now + offset + duration + 0.02);
  };
  if (type === "shuffle") {
    for (let i = 0; i < 8; i++) noise(.085, .025, i * .09, "highpass");
    tone(310, .11, .018, "triangle", .12);
  } else if (type === "deal") {
    noise(.045, .045, 0, "highpass");
    tone(560, .045, .018, "triangle", .012);
  } else {
    noise(.055, .05, 0, "highpass");
    tone(235, .07, .025, "triangle", .005);
  }
}

function startSueca(newMatch = false, nextRound = false) {
  if (suecaAiTimer) window.clearTimeout(suecaAiTimer);
  if (newMatch || !suecaState || suecaState.phase === "match_end") suecaState = createSuecaState(null);
  else if (nextRound && suecaState.phase === "round_end") suecaState = createSuecaState(suecaState);
  suecaIsDealing = true;
  hideModal("game-modal");
  renderSueca();
  showModal("sueca-modal");
  playSuecaSound("shuffle");
  if (suecaDealSoundTimer) window.clearInterval(suecaDealSoundTimer);
  window.setTimeout(() => { playSuecaSound("deal"); suecaDealSoundTimer = window.setInterval(() => playSuecaSound("deal"), 205); }, 720);
  window.setTimeout(() => {
    if (suecaDealSoundTimer) window.clearInterval(suecaDealSoundTimer);
    suecaDealSoundTimer = null;
    suecaIsDealing = false;
    renderSueca();
    runSuecaAi();
  }, 2750);
}

function suecaCardMarkup(card, playable = false, extraClass = "") {
  const label = getSuecaCardLabel(card);
  const color = label.color === "red" ? "red" : "black";
  const face = ({ As: "A", Rei: "K", Jota: "J", Dama: "Q" })[label.rank] || label.rank;
  return `<button class="sueca-card ${color} ${playable ? "is-playable" : ""} ${extraClass}" ${playable ? `data-sueca-card="${card.id}"` : "disabled"} aria-label="${face} ${label.suit}"><span class="card-corner"><b>${face}</b><i>${label.symbol}</i></span><span class="card-center">${label.symbol}</span><span class="card-corner card-corner-bottom"><b>${face}</b><i>${label.symbol}</i></span></button>`;
}

function suecaPlayerName(index) {
  const names = state.language === "pt" ? ["Tu", "Rita", "Parceiro", "Mário"] : ["You", "Rita", "Partner", "Mario"];
  return names[index];
}

function renderSueca() {
  if (!suecaState) return;
  const s = suecaState;
  const suit = { copas: "♥", ouros: "♦", paus: "♣", espadas: "♠" }[s.trunfo];
  const suitName = { copas: "Copas", ouros: "Ouros", paus: "Paus", espadas: "Espadas" }[s.trunfo];
  const turnText = s.phase === "playing" ? (s.currentPlayer === 0 ? (state.language === "pt" ? "É a tua vez de jogar" : "Your turn to play") : `${suecaPlayerName(s.currentPlayer)} ${(state.language === "pt" ? "está a jogar" : "is playing")}`) : "";
  const visibleTrick = s.trick.length ? s.trick : (s.lastTrick?.plays || []);
  const newestTrickIndex = s.trick.length ? s.trick.length - 1 : -1;
  const trickCards = visibleTrick.map((play,index) => `<div class="trick-play trick-seat-${play.player}">${suecaCardMarkup(play.card, false, index === newestTrickIndex ? "is-new-play" : "")}<small>${suecaPlayerName(play.player)}</small></div>`).join("");
  const seats = [1, 2, 3].map(player => `<div class="sueca-player player-${player} ${s.currentPlayer === player && s.phase === "playing" ? "is-turn" : ""}"><span class="player-avatar">${player === 2 ? "" : suecaPlayerName(player).slice(0,1)}</span><span class="player-copy"><b>${suecaPlayerName(player)}</b><small>${player === 2 ? (state.language === "pt" ? "A tua equipa" : "Your team") : (state.language === "pt" ? "Adversário" : "Opponent")}</small></span>${s.dealer === player ? '<i class="dealer-chip">D</i>' : ""}<span class="back-cards" aria-label="10 cartas">${Array.from({length:s.hands[player].length},()=>'<i></i>').join("")}</span></div>`).join("");
  const isOver = s.phase !== "playing";
  const legalCards = new Set(getLegalSuecaCards(s, 0).map(card => card.id));
  const isHumanTurn = s.currentPlayer === 0 && !isOver && !suecaIsDealing;
  const hand = [...s.hands[0]].sort((a,b) => ["copas","ouros","paus","espadas"].indexOf(a.suit)-["copas","ouros","paus","espadas"].indexOf(b.suit) || a.strength-b.strength);
  const points = s.cardPoints;
  const gamePoints = s.gamePoints;
  const summary = s.phase === "round_end"
    ? `<div class="sueca-result"><span class="overline">${state.language === "pt" ? "FIM DA RONDA" : "ROUND COMPLETE"}</span><h3>${s.roundWinner === null ? (state.language === "pt" ? "Empate!" : "It's a draw!") : `${state.language === "pt" ? "Ronda ganha por" : "Round won by"} ${s.roundWinner === 0 ? (state.language === "pt" ? "a tua equipa" : "your team") : (state.language === "pt" ? "os adversários" : "the opponents")}`}</h3><p>${state.language === "pt" ? "Pontos das cartas" : "Card points"}: <b>${points[0]} – ${points[1]}</b></p><button class="primary-button" id="sueca-next-round">${state.language === "pt" ? "Próxima ronda" : "Next round"} <b>→</b></button></div>`
    : s.phase === "match_end"
      ? `<div class="sueca-result"><span class="overline">${state.language === "pt" ? "PARTIDA TERMINADA" : "MATCH COMPLETE"}</span><h3>${s.matchWinner === 0 ? (state.language === "pt" ? "Vitória! A tua equipa venceu." : "Victory! Your team wins.") : (state.language === "pt" ? "A outra equipa venceu." : "The other team wins.")}</h3><p>${state.language === "pt" ? "Resultado final" : "Final score"}: <b>${gamePoints[0]} – ${gamePoints[1]}</b></p><button class="primary-button" id="sueca-new-match">${state.language === "pt" ? "Nova partida" : "New match"} <b>↻</b></button></div>` : "";
  const dealCards = suecaIsDealing ? `<div class="sueca-deal-overlay" aria-label="A baralhar e distribuir as cartas"><div class="deal-deck"><i></i><i></i><i></i><b>♠</b></div>${Array.from({length:40},(_,i)=>`<i class="deal-fly-card deal-to-${i%4}" style="--deal-index:${Math.round(i*39/51)}"></i>`).join("")}<strong>${state.language === "pt" ? "A distribuir cartas…" : "Dealing cards…"}</strong></div>` : "";

  const fanOverlap = Math.min(44, (window.innerWidth <= 700 ? 36 : 44) * hand.length / 10);
  $("sueca-game-ui").innerHTML = `
    <div class="sueca-scorebar"><div><small>${state.language === "pt" ? "A TUA EQUIPA" : "YOUR TEAM"}</small><b>${gamePoints[0]} <i>/ 4</i></b><em>${points[0]} ${state.language === "pt" ? "pontos" : "points"}</em></div><div class="score-divider">VS</div><div><small>${state.language === "pt" ? "ADVERSÁRIOS" : "OPPONENTS"}</small><b>${gamePoints[1]} <i>/ 4</i></b><em>${points[1]} ${state.language === "pt" ? "pontos" : "points"}</em></div></div>
    <div class="sueca-table-wrap"><div class="sueca-table"><div class="sueca-table-felt"></div><div class="sueca-trunfo"><small>TRUNFO</small>${suecaCardMarkup(s.trunfoCard)}<b>${suit} ${suitName}</b></div>${seats}<div class="sueca-trick">${trickCards || `<span class="trick-empty">${state.language === "pt" ? "As cartas jogadas aparecem aqui" : "Played cards appear here"}</span>`}</div><div class="sueca-turn">${isOver ? (state.language === "pt" ? "Ronda concluída" : "Round complete") : turnText}</div>${dealCards}</div></div>
    <div class="sueca-hand-head"><b>${state.language === "pt" ? "As tuas cartas" : "Your hand"}</b><small>${hand.length} ${state.language === "pt" ? "cartas" : "cards"}</small></div>
    <div class="sueca-hand ${isHumanTurn ? "can-play" : ""} ${suecaIsDealing ? "is-dealing" : ""}" style="--hand-count:${hand.length};--fan-overlap:${fanOverlap}px">${hand.map((card,index) => { const legal = isHumanTurn && legalCards.has(card.id); return suecaCardMarkup(card, legal, `hand-card-${index} ${isHumanTurn && !legal ? "is-illegal" : ""}`).replace("class=\"sueca-card", `style=\"--hand-index:${index}\" class=\"sueca-card`); }).join("")}</div>
    ${summary || `<div class="sueca-footnote">${state.language === "pt" ? "Podes jogar qualquer carta. O trunfo vence os outros naipes." : "You may play any card. Trumps beat the other suits."}</div>`}
  `;
  $("sueca-game-ui").querySelectorAll("[data-sueca-card]").forEach(button => button.addEventListener("click", () => playHumanSuecaCard(button.dataset.suecaCard)));
  $("sueca-next-round")?.addEventListener("click", () => startSueca(false, true));
  $("sueca-new-match")?.addEventListener("click", () => startSueca(true));
}

function burroName(player) {
  const names = state.language === "pt" ? ["Tu", "Rita", "Paulo", "Mário"] : ["You", "Rita", "Paulo", "Mario"];
  return names[player] || `Player ${player + 1}`;
}
function burroCardMarkup(card, playable = false) {
  const suit = BURRO_SUITS.find(item => item.id === card.suit);
  return `<button class="sueca-card ${suit.color} ${playable ? "is-playable" : ""}" ${playable ? `data-burro-card="${card.id}"` : "disabled"} aria-label="${card.rank} ${suit.name}"><span class="card-corner"><b>${card.rank}</b><i>${suit.symbol}</i></span><span class="card-center">${suit.symbol}</span><span class="card-corner card-corner-bottom"><b>${card.rank}</b><i>${suit.symbol}</i></span></button>`;
}
function startBurro(nextRound = false) {
  if (burroAiTimer) clearTimeout(burroAiTimer);
  if (burroDealSoundTimer) clearInterval(burroDealSoundTimer);
  burroState = nextRound && burroState?.phase === "round_end" ? createBurroState(burroState) : createBurroState(null);
  burroIsDealing = true;
  hideModal("game-modal");
  renderBurro();
  showModal("burro-modal");
  playSuecaSound("shuffle");
  window.setTimeout(() => {
    playSuecaSound("deal");
    burroDealSoundTimer = window.setInterval(() => playSuecaSound("deal"), 205);
  }, 720);
  window.setTimeout(() => {
    if (burroDealSoundTimer) clearInterval(burroDealSoundTimer);
    burroDealSoundTimer = null;
    burroIsDealing = false;
    renderBurro();
    runBurroAi();
  }, 2750);
}

function renderBurro() {
  if (!burroState) return;
  const s = burroState;
  const human = s.players[0];
  const isHumanTurn = s.phase === "playing" && s.currentPlayer === 0 && !burroIsDealing;
  const legal = getBurroLegalCards(s, 0);
  const legalIds = new Set(legal.map(card => card.id));
  const needsChupa = isHumanTurn && s.table.length > 0 && legal.length === 0;
  const hand = [...human.hand];
  const played = s.table.map((play, index) => `<div class="trick-play trick-seat-${play.player}">${burroCardMarkup(play.card)}<small>${burroName(play.player)}</small></div>`).join("");
  const seats = [1,2,3].map(playerId => {
    const player = s.players[playerId];
    return `<div class="sueca-player player-${playerId} ${s.currentPlayer === playerId && s.phase === "playing" ? "is-turn" : ""} ${!player.active ? "burro-eliminated" : ""}"><span class="player-avatar">${burroName(playerId).slice(0,1)}</span><span class="player-copy"><strong class="burro-letters">${player.letters.split("").join(" ") || "&nbsp;"}</strong><b>${burroName(playerId)}</b><small>${player.active ? `${player.hand.length} ${state.language === "pt" ? "cartas" : "cards"}` : (state.language === "pt" ? "Eliminado" : "Eliminated")}</small></span><span class="back-cards">${Array.from({length:Math.min(player.hand.length,13)},()=>'<i></i>').join("")}</span></div>`;
  }).join("");
  const status = s.phase === "playing" ? (s.currentPlayer === 0 ? (state.language === "pt" ? "É a tua vez" : "Your turn") : `${burroName(s.currentPlayer)} ${(state.language === "pt" ? "está a jogar" : "is playing")}`) : (state.language === "pt" ? "Ronda concluída" : "Round complete");
  let result = "";
  if (s.phase === "round_end") {
    const loser = s.players[s.lastRoundLoser];
    result = `<div class="sueca-result"><span class="overline">${state.language === "pt" ? "FIM DA RONDA" : "ROUND COMPLETE"}</span><h3>${burroName(loser.id)} ${(state.language === "pt" ? "ficou com cartas e perdeu a ronda" : "had cards left and lost the round")}</h3><p>${burroName(loser.id)}: <b class="burro-result-letters">${loser.letters.split("").join(" ")}</b></p><button class="primary-button" id="burro-next-round">${state.language === "pt" ? "Próxima ronda" : "Next round"} <b>→</b></button></div>`;
  } else if (s.phase === "match_end") {
    const winner = s.players[s.matchWinner];
    result = `<div class="sueca-result"><span class="overline">${state.language === "pt" ? "PARTIDA TERMINADA" : "MATCH COMPLETE"}</span><h3>${burroName(winner.id)} ${state.language === "pt" ? "venceu o Burro!" : "wins Burro!"}</h3><p>${state.language === "pt" ? "Último jogador em jogo." : "Last player remaining."}</p><button class="primary-button" id="burro-new-match">${state.language === "pt" ? "Nova partida" : "New match"} <b>↻</b></button></div>`;
  }
  const fanOverlap = Math.min(44, (window.innerWidth <= 700 ? 36 : 44) * hand.length / 10);
  $("burro-game-ui").innerHTML = `
    <div class="sueca-scorebar burro-scorebar"><div><small>${state.language === "pt" ? "RONDA" : "ROUND"}</small><b>${s.round} <i>/ ∞</i></b><em>${s.players.filter(p=>p.active).length} ${state.language === "pt" ? "jogadores activos" : "active players"}</em></div><div class="score-divider">BURRO</div><div><small>${state.language === "pt" ? "CARTAS NA MESA" : "CARDS ON TABLE"}</small><b>${s.table.length}</b><em>${s.leadSuit ? `${BURRO_SUITS.find(x=>x.id===s.leadSuit).symbol} ${BURRO_SUITS.find(x=>x.id===s.leadSuit).name}` : (state.language === "pt" ? "Novo jogo" : "New lead")}</em></div></div>
    <div class="sueca-table-wrap"><div class="sueca-table burro-table"><div class="sueca-table-felt"></div>${seats}<div class="sueca-trick">${played || `<span class="trick-empty">${state.language === "pt" ? "As cartas jogadas aparecem aqui" : "Played cards appear here"}</span>`}</div><div class="sueca-turn">${status}</div>${burroIsDealing ? `<div class="sueca-deal-overlay" aria-label="A distribuir as cartas"><div class="deal-deck"><i></i><i></i><i></i><b>♣</b></div>${Array.from({length:52},(_,i)=>`<i class="deal-fly-card deal-to-${i%4}" style="--deal-index:${Math.round(i*39/51)}"></i>`).join("")}<strong>${state.language === "pt" ? "A distribuir cartas…" : "Dealing cards…"}</strong></div>` : ""}</div></div>
    <div class="burro-human-status"><div><strong class="burro-letters">${human.letters.split("").join(" ") || "&nbsp;"}</strong><b>${burroName(0)}</b></div><small>${human.hand.length} ${state.language === "pt" ? "cartas" : "cards"}</small></div>
    <div class="sueca-hand-head"><b>${state.language === "pt" ? "As tuas cartas" : "Your hand"}</b><small>${hand.length} ${state.language === "pt" ? "cartas" : "cards"}</small></div>
    <div class="sueca-hand ${isHumanTurn && !needsChupa ? "can-play" : ""}" style="--hand-count:${hand.length};--fan-overlap:${fanOverlap}px">${hand.map((card,index)=>burroCardMarkup(card,isHumanTurn && legalIds.has(card.id)).replace('class="sueca-card',`style="--hand-index:${index}" class="sueca-card`)).join("")}</div>
    ${needsChupa ? `<div class="burro-chupa-wrap"><p>${state.language === "pt" ? "Não tens uma carta deste naipe. Recolhe as cartas da mesa." : "You don't have this suit. Collect the cards on the table."}</p><button class="burro-chupa-button" id="burro-chupa">CHUPA</button></div>` : (result || `<div class="sueca-footnote">${state.language === "pt" ? "Segue o naipe da primeira carta. Se não tiveres, tens de CHUPA." : "Follow the first card's suit. If you cannot, you must CHUPA."}</div>`)}
  `;
  $("burro-game-ui").querySelectorAll("[data-burro-card]").forEach(button=>button.addEventListener("click",()=>playHumanBurroCard(button.dataset.burroCard)));
  $("burro-chupa")?.addEventListener("click",()=>{try{playSuecaSound("play");burroState=chupaBurroCards(burroState,0);renderBurro();runBurroAi();}catch(error){toast(error.message);}});
  $("burro-next-round")?.addEventListener("click",()=>startBurro(true));
  $("burro-new-match")?.addEventListener("click",()=>startBurro(false));
}
function playHumanBurroCard(cardId) {
  if (!burroState || burroState.currentPlayer !== 0 || burroState.phase !== "playing") return;
  try { playSuecaSound("play"); burroState = playBurroCard(burroState,0,cardId); renderBurro(); runBurroAi(); }
  catch(error) { toast(error.message); }
}
function runBurroAi() {
  if (!burroState || burroState.phase !== "playing" || burroState.currentPlayer === 0) return;
  if (burroAiTimer) clearTimeout(burroAiTimer);
  burroAiTimer = setTimeout(()=>{
    if (!burroState || burroState.phase !== "playing" || burroState.currentPlayer === 0) return;
    const player = burroState.currentPlayer;
    const action = chooseBurroAiAction(burroState,player);
    playSuecaSound("play");
    burroState = action.type === "chupa" ? chupaBurroCards(burroState,player) : playBurroCard(burroState,player,action.cardId);
    if (action.type === "chupa") toast(`${burroName(player)} chupou!`);
    renderBurro(); runBurroAi();
  },1100);
}

function playHumanSuecaCard(cardId) {
  if (!suecaState || suecaState.currentPlayer !== 0 || suecaState.phase !== "playing" || suecaIsDealing) return;
  try {
    playSuecaSound("play");
    suecaState = playSuecaCard(suecaState, 0, cardId);
    renderSueca();
    runSuecaAi();
  } catch (error) { toast(error.message); }
}

function runSuecaAi() {
  if (!suecaState || suecaState.phase !== "playing" || suecaState.currentPlayer === 0 || suecaIsDealing) return;
  if (suecaAiTimer) window.clearTimeout(suecaAiTimer);
  suecaAiTimer = window.setTimeout(() => {
    if (!suecaState || suecaState.phase !== "playing" || suecaState.currentPlayer === 0) return;
    const player = suecaState.currentPlayer;
    const cardId = chooseSuecaAiCard(suecaState, player);
    playSuecaSound("play");
    suecaState = playSuecaCard(suecaState, player, cardId);
    renderSueca();
    runSuecaAi();
  }, 2000);
}



let nanteWakeLock=null;
async function nanteKeepScreenAwake(){
  if(!('wakeLock' in navigator)||document.visibilityState!=='visible')return;
  try{if(!nanteWakeLock) nanteWakeLock=await navigator.wakeLock.request('screen');
    if(!$('nante-modal')||$('nante-modal').classList.contains('hidden')){await nanteWakeLock.release();nanteWakeLock=null;return;}
    nanteWakeLock.addEventListener('release',()=>{nanteWakeLock=null;});
  }catch(error){/* Wake Lock is optional; gameplay continues normally. */}
}
document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='visible'&&nanteState&&$('nante-modal')&&!$('nante-modal').classList.contains('hidden'))nanteKeepScreenAwake();
});
const nanteModalForWake=$('nante-modal');
if(nanteModalForWake&&'MutationObserver' in window){new MutationObserver(()=>{if(nanteModalForWake.classList.contains('hidden')&&nanteWakeLock){nanteWakeLock.release().catch(()=>{});nanteWakeLock=null;}}).observe(nanteModalForWake,{attributes:true,attributeFilter:['class']});}

function startNante(){
  if(nanteAiTimer)clearTimeout(nanteAiTimer);
  if(nanteRoomChannel){supabase?.removeChannel(nanteRoomChannel);nanteRoomChannel=null;}
  nanteRoomId=null;nanteRoomRevision=-1;nanteViewer=false;
  nanteState=null; nanteRolling=false; nanteSelectedDie=null; nanteSelectedPiece=null;
  hideModal("game-modal"); renderNanteSetup(); showModal("nante-modal"); nanteKeepScreenAwake();
}
function nantePlayerName(player){return state.language==='pt'?player.name:player.nameEn;}
function nantePlayerIsHuman(playerId){
  if(nanteRoomId) return Boolean(nanteState?.humanSeats?.[playerId]);
  return playerId===nanteHumanColor;
}
function nanteIsLocalPlayer(playerId){
  if(nanteRoomId) return Boolean(state.user?.id && nanteState?.humanSeats?.[playerId]===state.user.id);
  return playerId===nanteHumanColor;
}
function nanteIsViewer(){return Boolean(nanteRoomId && (!state.user?.id || !Object.values(nanteState?.humanSeats||{}).includes(state.user.id)));}
async function startNanteRoom(roomId,tableNumber,create=false){
  if(!isSupabaseReady||!state.user) throw new Error('É necessário iniciar sessão para jogar Nante online.');
  if(nanteAiTimer) clearTimeout(nanteAiTimer);
  if(nanteRoomChannel){await supabase.removeChannel(nanteRoomChannel);nanteRoomChannel=null;}
  nanteRoomId=roomId; nanteViewer=!create; nanteRoomRevision=-1;
  if(create){
    const initial=createNanteState(); initial.humanSeats={blue:state.user.id};
    const {data,error}=await supabase.rpc('nante_create_match',{p_room_id:roomId,p_state:initial});
    if(error) throw error;
    nanteState=data.state; nanteRoomRevision=Number(data.revision||0); nanteViewer=false;
  }else{
    const {data,error}=await supabase.from('nante_match_state').select('state,revision').eq('room_id',roomId).single();
    if(error) throw new Error('Esta mesa ainda não tem uma partida Nante inicializada. Actualiza a lista de mesas e tenta novamente.');
    nanteState=data.state; nanteRoomRevision=Number(data.revision||0);
    nanteViewer=nanteIsViewer();
  }
  const ownColour=Object.keys(nanteState.humanSeats||{}).find(id=>nanteState.humanSeats[id]===state.user.id);
  if(ownColour) nanteHumanColor=ownColour;
  nanteRolling=false; nanteSelectedDie=null; nanteSelectedPiece=null;
  nanteRoomChannel=supabase.channel(`nante-room-${roomId}`)
    .on('postgres_changes',{event:'UPDATE',schema:'public',table:'nante_match_state',filter:`room_id=eq.${roomId}`},payload=>{
      const row=payload.new;
      if(!row||Number(row.revision)<=nanteRoomRevision)return;
      nanteState=row.state; nanteRoomRevision=Number(row.revision); nanteViewer=nanteIsViewer();
      const colour=Object.keys(nanteState.humanSeats||{}).find(id=>nanteState.humanSeats[id]===state.user?.id);
      if(colour) nanteHumanColor=colour;
      nanteSelectedDie=null; nanteSelectedPiece=null; renderNante(); scheduleNanteAi();
    }).subscribe();
  renderNante(); showModal('nante-modal'); nanteKeepScreenAwake(); scheduleNanteAi();
}
async function joinNanteLiveMatch(){
  if(!nanteRoomId||!state.user)return;
  const button=$('nante-join-live'); if(button)button.disabled=true;
  try{
    const {data,error}=await supabase.rpc('nante_join_match',{p_room_id:nanteRoomId});
    if(error)throw error;
    nanteState=data.state; nanteRoomRevision=Number(data.revision||0); nanteViewer=false;
    const colour=Object.keys(nanteState.humanSeats||{}).find(id=>nanteState.humanSeats[id]===state.user.id);
    if(colour) nanteHumanColor=colour;
    nanteSelectedDie=null; nanteSelectedPiece=null; renderNante(); scheduleNanteAi();
    toast(state.language==='pt'?'Entraste na partida! Substituíste um computador.':'You joined the match and replaced a computer player.');
  }catch(error){toast(error.message||'Não foi possível entrar nesta partida.');if(button)button.disabled=false;}
}
async function persistNanteState(){
  if(!nanteRoomId||!nanteState||nanteRoomRevision<0||nanteViewer)return;
  if(nantePersistInFlight){nantePersistPending=true;return;}
  nantePersistInFlight=true;
  try{
    const {data,error}=await supabase.rpc('nante_save_match',{p_room_id:nanteRoomId,p_expected_revision:nanteRoomRevision,p_state:nanteState});
    if(error)throw error;
    if(!data?.ok){
      const fresh=await supabase.from('nante_match_state').select('state,revision').eq('room_id',nanteRoomId).single();
      if(!fresh.error&&Number(fresh.data.revision)>nanteRoomRevision){nanteState=fresh.data.state;nanteRoomRevision=Number(fresh.data.revision);renderNante();}
    }else nanteRoomRevision=Number(data.revision);
  }catch(error){console.warn('Nante multiplayer sync:',error);}
  finally{nantePersistInFlight=false;if(nantePersistPending){nantePersistPending=false;queueMicrotask(()=>void persistNanteState());}}
}

function nanteSound(kind='move'){
  try{
    const Ctx=window.AudioContext||window.webkitAudioContext;if(!Ctx)return;
    nanteAudioContext=nanteAudioContext||new Ctx();if(nanteAudioContext.state==='suspended')nanteAudioContext.resume();
    const ctx=nanteAudioContext,now=ctx.currentTime;
    if(kind==='roll'){
      for(let i=0;i<7;i++){const o=ctx.createOscillator(),g=ctx.createGain();o.type='triangle';o.frequency.setValueAtTime(180+Math.random()*420,now+i*.055);g.gain.setValueAtTime(.0001,now+i*.055);g.gain.exponentialRampToValueAtTime(.045,now+i*.055+.008);g.gain.exponentialRampToValueAtTime(.0001,now+i*.055+.045);o.connect(g).connect(ctx.destination);o.start(now+i*.055);o.stop(now+i*.055+.05);}
    }else{const o=ctx.createOscillator(),g=ctx.createGain();o.type='sine';o.frequency.setValueAtTime(kind==='capture'?260:420,now);o.frequency.exponentialRampToValueAtTime(kind==='capture'?110:220,now+.12);g.gain.setValueAtTime(.08,now);g.gain.exponentialRampToValueAtTime(.0001,now+.14);o.connect(g).connect(ctx.destination);o.start(now);o.stop(now+.15);}
  }catch(e){}
}
function renderNanteSetup(){
  const host=$('nante-game-ui');if(!host)return;
  const labels=state.language==='pt'?{title:'Escolhe a tua cor',sub:'Começas contra três computadores. Outros jogadores podem assistir e substituir um deles durante a partida.',start:'Começar partida'}:{title:'Choose your colour',sub:'Start against three computers. Other players can watch and take over a computer seat during the match.',start:'Start game'};
  host.innerHTML=`<section class="nante-setup"><span class="overline">NANTE · NÃO TE ERRITES</span><h3>${labels.title}</h3><p>${labels.sub}</p><div class="nante-colour-picker">${PLAYERS.map(p=>`<button type="button" class="nante-colour-choice ${p.id} ${nanteHumanColor===p.id?'chosen':''}" data-nante-colour="${p.id}"><i></i><b>${nantePlayerName(p)}</b>${nanteHumanColor===p.id?'<small>✓</small>':''}</button>`).join('')}</div><button class="primary-button" id="nante-start-match">${labels.start} ↗</button></section>`;
  host.querySelectorAll('[data-nante-colour]').forEach(b=>b.addEventListener('click',()=>{nanteHumanColor=b.dataset.nanteColour;renderNanteSetup();}));
  $('nante-start-match').addEventListener('click',()=>{
    nanteState=createNanteState();
    // Keep the traditional colour order around the board relative to the human seat.
    // The human is always at the front; the three opponents follow clockwise.
    const colourOrder=PLAYERS.map(p=>p.id);
    const humanIndex=colourOrder.indexOf(nanteHumanColor);
    const clockwiseColours=[0,1,2,3].map(offset=>colourOrder[(humanIndex+offset)%4]);
    const seatToColour={yellow:clockwiseColours[0],blue:clockwiseColours[1],green:clockwiseColours[2],red:clockwiseColours[3]};
    const clockwiseSeats=['yellow','blue','green','red'];
    nanteState.players=clockwiseSeats.map(seatId=>{
      const colourId=seatToColour[seatId],source=nanteState.players.find(p=>p.id===colourId),seat=PLAYERS.find(p=>p.id===seatId);
      // Keep the chosen player facing the user, but place their home base on the user's left.
      // The finish lane remains tied to the physical seat and does not move.
      const home=seatId==='yellow'?[15,3]:seatId==='red'?[15,15]:[...seat.home];
      const baseSeatId=seatId==='yellow'?'red':seatId==='red'?'yellow':seatId;
      return {...source,seatId,baseSeatId,start:PLAYERS.find(p=>p.id===baseSeatId).start,home,finishLane:FINISH_LANES[baseSeatId]};
    });
    nanteState.currentPlayerIndex=0;nanteSelectedDie=null;nanteSelectedPiece=null;nanteKeepScreenAwake();renderNante();scheduleNanteAi();
  });
}
function nanteTranslateMessage(message){
  if(state.language==='pt')return message;
  const player=nanteState?getNanteCurrentPlayer(nanteState):null;
  if(message==='O primeiro seis de cada jogador coloca duas peças em jogo.')return 'A first six brings two pieces into play.';
  if(message==='Primeiro seis! Duas peças entram em jogo. Usa o outro dado.')return 'First six! Two pieces enter the board.';
  if(message==='Primeiro seis! Duas peças entram em jogo. Lança novamente o dado que mostrou seis.')return 'First six! Two pieces enter the board. Reroll the die that showed six.';
  if(message==='Movimento realizado.')return 'Move completed.';
  if(message==='Peça chegou à FICHA!')return 'Piece reached FICHA!';
  if(message==='Bónus de 20 aplicado.')return '20-space bonus applied.';
  if(message==='Não existe movimento possível com este dado.')return 'No legal move with this die.';
  if(message==='Números iguais! Lança novamente os dois dados.')return 'Matching dice! Roll both dice again.';
  if(message.startsWith('Dados: '))return message.replace('Dados: ','Dice: ').replace(' e ',' and ');
  if(message.startsWith('É a vez de '))return `It is ${player?nantePlayerName(player):'the next player'}'s turn.`;
  if(message.includes('venceu!'))return `${player?nantePlayerName(player):'Player'} wins!`;
  if(message.startsWith('Captura!'))return 'Capture! Choose one of your pieces for the 20-space bonus.';
  return message;
}
function nanteBuildBoard(){
  const host=$('nante-game-ui');
  host.innerHTML=`<div class="nante-player-strip" id="nante-player-strip"></div><div class="nante-board-frame"><div class="nante-board" id="nante-board"></div><button type="button" class="nante-zoom-out" id="nante-zoom-out" hidden>↙ Zoom out</button></div><div class="nante-controls" id="nante-controls"></div><div class="nante-message" id="nante-message" aria-live="polite"></div><div class="nante-choice-layer hidden" id="nante-choice-layer"><div class="nante-choice-card"><span class="overline" id="nante-choice-kicker">ESCOLHE A TUA JOGADA</span><h3 id="nante-choice-title">Escolhe uma peça</h3><div id="nante-choice-options"></div><button class="secondary-button" id="nante-choice-cancel">Cancelar</button></div></div>`;
  const board=$('nante-board');
  TRACK.forEach(([r,c],index)=>{const cell=document.createElement('div'),label=SECTION_LABELS[index%20],safe=SAFE_INDICES.includes(index),ficha=FICHA_INDICES.includes(index);cell.className=`nante-cell track-cell ${safe?'safe-cell':''} ${ficha?'ficha-cell':''} ${label==='FICHA'?'ficha-wide-label':''} ${index===60?'ficha-left-rotated':''} ${index===20?'ficha-right-rotated':''} ${(r===10||r===12)?'label-rotated':''}`;cell.style.gridRow=`${r+1}`;cell.style.gridColumn=`${c+1}`;cell.style.setProperty('--board-out-x',`${(c-11)*8}%`);cell.style.setProperty('--board-out-y',`${(r-11)*8}%`);cell.dataset.nanteCell=`${r},${c}`;cell.dataset.trackIndex=index;const span=document.createElement('span');span.className='nante-cell-label';span.textContent=label;cell.append(span);const layer=document.createElement('div');layer.className='nante-piece-layer';cell.append(layer);board.append(cell);});
  Object.entries(FINISH_LANES).forEach(([seatId,lane])=>{
    const player=nanteState.players.find(p=>p.seatId===seatId),colour=player?.id||seatId;
    lane.forEach(([r,c],i)=>{const cell=document.createElement('div');cell.className=`nante-cell nante-finish-cell finish-${colour} ${`label-facing-${({blue:'left',green:'top',yellow:'right',red:'bottom'})[seatId]||'bottom'}`}`;cell.style.gridRow=`${r+1}`;cell.style.gridColumn=`${c+1}`;cell.style.setProperty('--board-out-x',`${(c-11)*8}%`);cell.style.setProperty('--board-out-y',`${(r-11)*8}%`);cell.dataset.nanteCell=`${r},${c}`;const span=document.createElement('span');span.className='nante-cell-label';span.textContent=ROMAN_NUMERALS[i];cell.append(span);const layer=document.createElement('div');layer.className='nante-piece-layer';cell.append(layer);board.append(cell);});
  });
  nanteState.players.forEach(player=>{const home=document.createElement('section');home.className=`nante-home home-${player.id}`;const [r,c]=player.home;home.style.gridRow=`${r+1} / span 5`;home.style.gridColumn=`${c+1} / span 5`;home.innerHTML=`<b>${nantePlayerName(player).toUpperCase()}</b><small>BASE</small><div class="nante-home-pieces" data-nante-home="${player.id}"></div><div class="nante-finished-pieces" data-nante-finished="${player.id}"></div>`;board.append(home);});
  const centre=document.createElement('div');centre.className='nante-centre';centre.style.gridRow='12';centre.style.gridColumn='12';centre.setAttribute('aria-label','Casa final');centre.innerHTML='<div class="nante-piece-layer"></div>'; board.append(centre);
  board.addEventListener('click',e=>{const target=e.target.closest('.move-preview');if(target){handleNantePreviewClick(target.dataset.previewDie,target.dataset.previewRoute);return;}const piece=e.target.closest('[data-nante-piece]');if(piece)handleNantePieceClick(piece.dataset.nantePlayer,Number(piece.dataset.nantePiece));});
  $('nante-choice-cancel').addEventListener('click',()=>$('nante-choice-layer').classList.add('hidden'));$('nante-zoom-out').addEventListener('click',nanteResetBoardZoom);
}
function nantePieceMarkup(player,piece){return `<button type="button" class="nante-piece ${player.id}" data-nante-piece="${piece.id}" data-nante-player="${player.id}" aria-label="${nantePlayerName(player)} — peça ${piece.id+1}"><i class="pawn-body"></i><b class="pawn-collar"></b><em class="pawn-head"></em></button>`;}
function nanteDieFace(value){
  const pipSets={1:[5],2:[1,9],3:[1,5,9],4:[1,3,7,9],5:[1,3,5,7,9],6:[1,3,4,6,7,9]};
  const faces=[['front',1],['back',6],['right',3],['left',4],['top',2],['bottom',5]];
  const rotations={1:'rotateX(0deg) rotateY(0deg) rotateZ(0deg)',2:'rotateX(-90deg) rotateY(0deg) rotateZ(0deg)',3:'rotateX(0deg) rotateY(-90deg) rotateZ(0deg)',4:'rotateX(0deg) rotateY(90deg) rotateZ(0deg)',5:'rotateX(90deg) rotateY(0deg) rotateZ(0deg)',6:'rotateX(0deg) rotateY(180deg) rotateZ(0deg)'};
  return `<span class="die-stage"><span class="die-cube" data-die-result="${value}" style="--cube-end:${rotations[value]||rotations[1]}">${faces.map(([side,n])=>`<span class="die-face die-face-${side}" aria-hidden="true"><span class="die-pips">${(pipSets[n]||pipSets[1]).map(pos=>`<i style="left:${((pos-1)%3)*33.333+16.667}%;top:${Math.floor((pos-1)/3)*33.333+16.667}%;"></i>`).join('')}</span></span>`).join('')}</span></span>`;
}
function nanteGetPreview(piece,value){
  if(piece.progress<0)return piece.progress===-1&&value===6?getPiecePosition(getNanteCurrentPlayer(nanteState),{...piece,progress:0}):null;
  const player=getNanteCurrentPlayer(nanteState),total=piece.progress+value;
  const lane=player.finishLane||FINISH_LANES[player.seatId||player.id];
  if(piece.route==='finish'&&total>75)return total<=85?(lane[total-76]||[11,11]):null;
  // One square before the large FICHA, a roll that passes the circuit's 16
  // square previews I; a roll landing on 16 remains on the outer circuit.
  if(piece.route!=='finish'&&piece.progress===74&&value>=2)return lane[0];
  return TRACK[(player.start+total)%TRACK_LENGTH];
}
function nanteRenderTokens(){
  const board=$('nante-board');if(!board)return;board.querySelectorAll('.nante-piece').forEach(el=>el.remove());
  const player=getNanteCurrentPlayer(nanteState),humanTurn=nanteIsLocalPlayer(player.id)&&!nanteRolling&&!nanteState.pendingBonus;
  const legalByDie=nanteState.dice?(nanteSelectedDie==='sum'?[{i:'sum',pieces:getNanteLegalPieces(nanteState,nanteState.dice[0]+nanteState.dice[1]).filter(p=>p.progress>=0)}]:[0,1].filter(i=>!nanteState.usedDice[i]&&(nanteSelectedDie===null||nanteSelectedDie===i)).map(i=>({i,pieces:getNanteLegalPieces(nanteState,nanteState.dice[i])}))):[];
  const selectable=new Set(nanteState.finishBonusPending?player.pieces.filter(p=>p.progress>=0&&!p.finished).map(p=>p.id):nanteState.pendingBonus?player.pieces.filter(p=>p.progress>=0&&p.progress<TRACK_LENGTH&&p.route!=='finish').map(p=>p.id):legalByDie.flatMap(x=>x.pieces.map(p=>p.id)));
  for(const p of nanteState.players)for(const piece of p.pieces){const temp=document.createElement('div');temp.innerHTML=nantePieceMarkup(p,piece);const token=temp.firstElementChild;
    if(nanteIsLocalPlayer(p.id)&&humanTurn&&selectable.has(piece.id)&&p.id===player.id)token.classList.add('is-legal');
    if(nanteIsLocalPlayer(p.id)&&piece.id===nanteSelectedPiece)token.classList.add('is-selected');
    if(piece.finished){board.querySelector('.nante-centre .nante-piece-layer')?.append(token);continue;}
    if(piece.progress<0){const home=board.querySelector(`[data-nante-home="${p.id}"]`),base=BASE_POSITIONS[p.baseSeatId||p.seatId||p.id][piece.id];token.style.gridRow=String(base[0]-p.home[0]+1);token.style.gridColumn=String(base[1]-p.home[1]+1);home?.append(token);continue;}
    const pos=getPiecePosition(p,piece);if(pos)board.querySelector(`[data-nante-cell="${pos[0]},${pos[1]}"] .nante-piece-layer`)?.append(token);
  }
  board.querySelectorAll('.nante-cell,.nante-centre').forEach(c=>{c.classList.remove('move-preview');delete c.dataset.previewDie;delete c.dataset.previewRoute;});
  if(nanteSelectedPiece!==null&&humanTurn&&nanteState.dice){
    const piece=player.pieces.find(x=>x.id===nanteSelectedPiece);
    const indices=nanteSelectedDie===null?[0,1].filter(i=>!nanteState.usedDice[i]):[nanteSelectedDie];
    for(const i of indices){
      const value=i==='sum'?nanteState.dice[0]+nanteState.dice[1]:nanteState.dice[i];
      if(!piece||!getNanteLegalPieces(nanteState,value).some(x=>x.id===piece.id))continue;
      const total=piece.progress+value;const routes=piece.route==='finish'?['finish']:(total>=75&&total<=85?['circuit','finish']:['circuit']);
      for(const route of routes){
        let pos=nanteGetPreview(piece,value);
        if(route==='finish'&&piece.route!=='finish'){
          const lane=player.finishLane||FINISH_LANES[player.seatId||player.id];
          const laneIndex=Math.max(0,piece.progress+value-76);
          pos=laneIndex>=0&&laneIndex<lane.length?lane[laneIndex]:(laneIndex>=lane.length?[11,11]:null);
        }
        const cell=pos&&(pos[0]===11&&pos[1]===11?board.querySelector('.nante-centre'):board.querySelector(`[data-nante-cell="${pos[0]},${pos[1]}"]`));
        if(cell){cell.classList.add('move-preview');cell.dataset.previewDie=String(i);cell.dataset.previewRoute=route;}
        if(route==='finish'&&piece.route!=='finish'){
          const centre=board.querySelector('.nante-centre');
          if(centre){centre.classList.add('move-preview');centre.dataset.previewDie=String(i);centre.dataset.previewRoute='finish';}
        }
      }
    }
  }
}
function nanteShowChoices(title,items,onChoose,kicker='ESCOLHE A TUA JOGADA'){
  $('nante-choice-kicker').textContent=state.language==='pt'?kicker:(kicker==='ESCOLHE A TUA JOGADA'?'CHOOSE YOUR MOVE':kicker==='PERCURSO'?'ROUTE':'CAPTURE BONUS');$('nante-choice-title').textContent=state.language==='en'?title.replace('Escolhe o percurso','Choose your route').replace('casas?','spaces?'):title;
  const host=$('nante-choice-options');host.innerHTML='';items.forEach(item=>{const b=document.createElement('button');b.type='button';b.className='nante-choice-option';b.textContent=item.label;b.disabled=Boolean(item.disabled);if(!item.disabled)b.addEventListener('click',()=>{$('nante-choice-layer').classList.add('hidden');onChoose(item.value);});host.append(b);});$('nante-choice-layer').classList.remove('hidden');
}
function nanteHandleError(error){toast(error.message||'Não foi possível realizar esta jogada.');}
function nantePassHumanUnavailable(){if(!nanteState||nanteState.pendingBonus||nanteState.finishBonusPending||!nanteState.dice||!nanteIsLocalPlayer(getNanteCurrentPlayer(nanteState).id))return;for(let i=0;i<2&&nanteState.dice&&nanteIsLocalPlayer(getNanteCurrentPlayer(nanteState).id);i++){if(!nanteState.usedDice[i]&&!getNanteLegalPieces(nanteState,nanteState.dice[i]).length)nanteState=passNanteDie(nanteState,i);}}
function handleNantePieceClick(playerId,pieceId){
  if(!nanteState||nanteState.phase!=='playing'||!nanteIsLocalPlayer(getNanteCurrentPlayer(nanteState).id)||nanteRolling)return;
  if(nanteState.finishBonusPending){
    const piece=getNanteCurrentPlayer(nanteState).pieces.find(p=>p.id===pieceId);
    if(!piece)return;
    const total=piece.progress+10;
    if(piece.route!=='finish'&&total>=75&&total<=85){
      nanteShowChoices(state.language==='pt'?'Escolhe o percurso':'Choose your route',[
        {value:'finish',label:state.language==='pt'?'Entrar no percurso final (I–IX)':'Enter the Roman finish lane (I–IX)'},
        {value:'circuit',label:state.language==='pt'?'Continuar a volta':'Continue around the circuit'}
      ],route=>nanteCommitFinishBonus(playerId,pieceId,route),'PERCURSO');
    }else{try{nanteCommitFinishBonus(playerId,pieceId,'circuit');}catch(e){nanteHandleError(e);}}
    return;
  }
  if(nanteState.pendingBonus){const p=getNanteCurrentPlayer(nanteState).pieces.find(x=>x.id===pieceId);if(p&&p.progress>=0&&p.progress<TRACK_LENGTH){try{nanteState=applyNanteBonus(nanteState,pieceId);animateNantePiece(playerId,pieceId);nanteSelectedPiece=null;nanteSound('move');nantePassHumanUnavailable();renderNante();void persistNanteState();scheduleNanteAi();}catch(e){nanteHandleError(e);}}return;}
  if(!nanteIsLocalPlayer(playerId))return;
  const player=getNanteCurrentPlayer(nanteState),piece=player.pieces.find(p=>p.id===pieceId);if(!piece)return;
  const available=nanteState.dice?(nanteSelectedDie==='sum'?(getNanteLegalPieces(nanteState,nanteState.dice[0]+nanteState.dice[1]).some(p=>p.id===pieceId)?['sum']:[]):[0,1].filter(i=>!nanteState.usedDice[i]&&(nanteSelectedDie===null||nanteSelectedDie===i)&&getNanteLegalPieces(nanteState,nanteState.dice[i]).some(p=>p.id===pieceId))):[];
  if(!available.length)return;
  nanteSelectedPiece=pieceId;renderNante();
}
function animateNantePiece(playerId,pieceId){
  const current=document.querySelector(`#nante-board [data-nante-player="${playerId}"][data-nante-piece="${pieceId}"]`);
  if(!current)return;
  const oldCell=current.closest('[data-nante-cell]');
  const oldCoord=oldCell?.dataset.nanteCell?.split(',').map(Number)||null;
  const oldTrackIndex=oldCoord?TRACK.findIndex(([r,c])=>r===oldCoord[0]&&c===oldCoord[1]):-1;
  const player=nanteState?.players.find(p=>p.id===playerId),piece=player?.pieces.find(p=>p.id===pieceId);
  nantePendingMotion={playerId,pieceId,oldTrackIndex,oldCoord,oldProgress:oldTrackIndex>=0?oldTrackIndex:null,newProgress:piece?.progress??null};
  if(piece?.finished) nanteCelebrateFinish();
}
function nanteCelebrateFinish(){
  const board=$('nante-board');if(!board)return;
  const burst=document.createElement('div');burst.className='nante-fireworks';burst.setAttribute('aria-hidden','true');
  burst.innerHTML=Array.from({length:28},(_,i)=>`<i style="--n:${i};--a:${i*12.85}deg"></i>`).join('');
  board.append(burst);window.setTimeout(()=>burst.remove(),2600);
}
function playNantePendingMotion(){
  const move=nantePendingMotion;if(!move)return;nantePendingMotion=null;
  requestAnimationFrame(()=>{
    const token=document.querySelector(`#nante-board [data-nante-player="${move.playerId}"][data-nante-piece="${move.pieceId}"]`);
    if(!token)return;
    const end=token.getBoundingClientRect(),endCell=token.closest('[data-nante-cell]');
    const keyframes=[];
    const addAt=(coord,scale=1)=>{
      const cell=coord&&document.querySelector(`#nante-board [data-nante-cell="${coord[0]},${coord[1]}"]`);
      if(!cell)return;
      const rect=cell.getBoundingClientRect();
      keyframes.push({transform:`translate(${rect.left-end.left}px,${rect.top-end.top}px) translateY(-7px) scale(${scale})`});
    };
    if(move.oldTrackIndex>=0&&move.newProgress!==null&&move.newProgress>=0){
      const newPlayer=nanteState.players.find(p=>p.id===move.playerId),newPiece=newPlayer?.pieces.find(p=>p.id===move.pieceId);
      const target=getPiecePosition(newPlayer,newPiece);
      const onFinishLane=newPiece?.route==='finish';
      const targetIndex=!onFinishLane&&move.newProgress<TRACK_LENGTH?(newPlayer.start+move.newProgress)%TRACK_LENGTH:-1;
      const steps=targetIndex>=0?(targetIndex-move.oldTrackIndex+TRACK_LENGTH)%TRACK_LENGTH:0;
      addAt(move.oldCoord,1.06);
      if(steps>0&&steps<TRACK_LENGTH){
        for(let step=1;step<=steps;step++)addAt(TRACK[(move.oldTrackIndex+step)%TRACK_LENGTH],1.04);
      }else if(target&&(onFinishLane||move.newProgress>=TRACK_LENGTH)){
        const entryIndex=(newPlayer.start+75)%TRACK_LENGTH;
        const toEntry=(entryIndex-move.oldTrackIndex+TRACK_LENGTH)%TRACK_LENGTH;
        for(let step=1;step<=toEntry;step++)addAt(TRACK[(move.oldTrackIndex+step)%TRACK_LENGTH],1.04);
        const lane=newPlayer.finishLane||FINISH_LANES[newPlayer.seatId||newPlayer.id];
        const laneIndex=onFinishLane?Math.min(lane.length,Math.max(0,move.newProgress-76+1)):lane.length;
        for(let i=0;i<laneIndex;i++)addAt(lane[i],1.04);
      }
      keyframes.push({transform:'translate(0,0) translateY(-2px) scale(1)'});
    }else{
      keyframes.push({transform:'translate(0,-10px) scale(1.12)'},{transform:'translate(0,0) scale(1)'});
    }
    token.style.zIndex='30';
    const distance=Math.max(1,keyframes.length-1),duration=Math.max(2100,Math.min(4600,distance*260));
    const animation=token.animate(keyframes,{duration,easing:'linear',fill:'both'});
    animation.onfinish=()=>{token.style.zIndex='';animation.cancel();};
  });
}
function commitNanteHumanMove(dieIndex,pieceId,route){
  nanteResetBoardZoom();const player=getNanteCurrentPlayer(nanteState);
  try{
    nanteState=dieIndex==='sum'?combineNanteDice(nanteState,pieceId,route):useNanteDie(nanteState,dieIndex,pieceId,route);
    animateNantePiece(player.id,pieceId);nanteSound(nanteState.pendingBonus?'capture':'move');
    nanteSelectedDie=null;nanteSelectedPiece=null;nantePassHumanUnavailable();renderNante();void persistNanteState();scheduleNanteAi();
  }catch(e){nanteHandleError(e);}
}
function handleNantePreviewClick(dieValue,routeChoice='circuit'){
  if(!nanteState||nanteSelectedPiece===null||nanteRolling)return;
  const dieIndex=dieValue==='sum'?'sum':Number(dieValue),player=getNanteCurrentPlayer(nanteState),piece=player.pieces.find(p=>p.id===nanteSelectedPiece),value=dieIndex==='sum'?nanteState.dice?.[0]+nanteState.dice?.[1]:nanteState.dice?.[dieIndex];
  if(!piece||value===undefined||(dieIndex!=='sum'&&nanteState.usedDice[dieIndex])||!getNanteLegalPieces(nanteState,value).some(p=>p.id===piece.id))return;
  commitNanteHumanMove(dieIndex,piece.id,routeChoice);
}

function nanteRandomInt(max){
  if(window.crypto?.getRandomValues){
    const range=0x100000000,limit=Math.floor(range/max)*max,buffer=new Uint32Array(1);
    do{window.crypto.getRandomValues(buffer);}while(buffer[0]>=limit);
    return buffer[0]%max;
  }
  return Math.floor(Math.random()*max);
}
function nanteRollValues(){return [nanteRandomInt(6)+1,nanteRandomInt(6)+1];}
const NANTE_DIE_ROTATIONS={
  // Bring the face carrying the rolled value squarely toward the player.
  1:{x:0,y:0,z:0},2:{x:-90,y:0,z:0},3:{x:0,y:-90,z:0},4:{x:0,y:90,z:0},5:{x:90,y:0,z:0},6:{x:0,y:180,z:0}
};
function animateNanteDice(values,duration=2900,indices=[0,1]){
  const dice=[...document.querySelectorAll('#nante-dice .nante-die')];
  if(!dice.length)return Promise.resolve();
  const spinPromises=indices.map(index=>{
    const die=dice[index],value=values[index]||1,face=NANTE_DIE_ROTATIONS[value];
    if(!die)return Promise.resolve();
    const cube=die.querySelector('.die-cube');if(!cube)return Promise.resolve();
    const end=`rotateX(${face.x}deg) rotateY(${face.y}deg) rotateZ(${face.z}deg)`;
    const spinsX=1080+nanteRandomInt(3)*360+face.x;
    const spinsY=1080+nanteRandomInt(3)*360+face.y;
    const spinsZ=720+nanteRandomInt(3)*360+face.z;
    die.classList.add('rolling');
    const tumble=cube.animate([
      {transform:'rotateX(0deg) rotateY(0deg) rotateZ(0deg)'},
      {transform:`rotateX(${spinsX*.24}deg) rotateY(${spinsY*.2}deg) rotateZ(${spinsZ*.2}deg)`,offset:.22},
      {transform:`rotateX(${spinsX*.56}deg) rotateY(${spinsY*.53}deg) rotateZ(${spinsZ*.55}deg)`,offset:.48},
      {transform:`rotateX(${spinsX*.82}deg) rotateY(${spinsY*.84}deg) rotateZ(${spinsZ*.86}deg)`,offset:.76},
      {transform:`rotateX(${spinsX}deg) rotateY(${spinsY}deg) rotateZ(${spinsZ}deg)`}
    ],{duration,easing:'cubic-bezier(.16,.78,.18,1)'});
    return tumble.finished.catch(()=>{}).then(()=>{
      tumble.cancel();
      cube.getAnimations().forEach(animation=>animation.cancel());
      cube.dataset.dieResult=String(value);
      cube.style.setProperty('--cube-end',end);
      cube.style.transition='none';
      cube.style.transform=end;
      die.style.transform='';
      die.classList.remove('rolling');
    });
  });
  return Promise.all(spinPromises);
}

async function nanteRerollPendingDice(){
  if(!nanteState?.rerollPending?.some(Boolean)||!nanteState.usedDice.every(Boolean)||nanteRolling)return;
  const indices=nanteState.rerollPending.map((pending,i)=>pending?i:-1).filter(i=>i>=0);
  const values=[...nanteState.dice];
  indices.forEach(i=>values[i]=1+nanteRandomInt(6));
  nanteRolling=true;nanteSound('roll');renderNante();
  nanteState=rerollNanteDice(nanteState,indices,values);
  await animateNanteDice(nanteState.dice,2900,indices);
  for(const index of indices){if(!nanteState.usedDice[index]&&!getNanteLegalPieces(nanteState,nanteState.dice[index]).length)nanteState=passNanteDie(nanteState,index);}
  nanteRolling=false;nanteSelectedDie=null;nanteSelectedPiece=null;renderNante();void persistNanteState();
}
async function nanteLaunchDice(){
  if(!nanteState||nanteState.dice||nanteRolling||nanteState.phase!=='playing'||!nanteIsLocalPlayer(getNanteCurrentPlayer(nanteState).id))return;
  nanteRolling=true;nanteSound('roll');renderNante();const values=[1+nanteRandomInt(6),1+nanteRandomInt(6)];
  try{nanteState=rollNanteDice(nanteState,values);await animateNanteDice(nanteState.dice);}catch(e){nanteHandleError(e);}
  finally{nanteRolling=false;nanteSelectedDie=null;nanteSelectedPiece=null;if(nanteState?.dice&&nanteIsLocalPlayer(getNanteCurrentPlayer(nanteState).id)){for(let i=0;i<2&&nanteState.dice&&nanteIsLocalPlayer(getNanteCurrentPlayer(nanteState).id);i++){if(!nanteState.usedDice[i]&&!getNanteLegalPieces(nanteState,nanteState.dice[i]).length)nanteState=passNanteDie(nanteState,i);}}renderNante();void persistNanteState();scheduleNanteAi();}
}
function nanteResolveAiFinishBonus(playerId){
  if(!nanteState?.finishBonusPending)return;
  const player=getNanteCurrentPlayer(nanteState);
  const piece=player.pieces.filter(p=>p.progress>=0&&!p.finished).sort((a,b)=>{
    const sa=(a.progress+10>=75&&a.progress+10<=85?10000:0)+a.progress;
    const sb=(b.progress+10>=75&&b.progress+10<=85?10000:0)+b.progress;return sb-sa;
  })[0];
  if(piece){const route=piece.route!=='finish'&&piece.progress+10>=75&&piece.progress+10<=85?'finish':'circuit';nanteState=applyNanteFinishBonus(nanteState,piece.id,route);animateNantePiece(playerId,piece.id);nanteSound('move');}
}
function nanteCommitFinishBonus(playerId,pieceId,route){
  nanteState=applyNanteFinishBonus(nanteState,pieceId,route);animateNantePiece(playerId,pieceId);nanteSelectedPiece=null;nanteSound('move');renderNante();void persistNanteState();scheduleNanteAi();
}
function nanteResolveAiBonus(playerId){while(nanteState?.pendingBonus){const p=getNanteCurrentPlayer(nanteState).pieces.find(x=>x.progress>=0&&x.progress<TRACK_LENGTH&&!x.finished);if(!p)break;nanteState=applyNanteBonus(nanteState,p.id);animateNantePiece(playerId,p.id);nanteSound('move');}}
function scheduleNanteAi(){
  if(nanteAiTimer)clearTimeout(nanteAiTimer);if(!nanteState||nanteViewer||nanteState.phase!=='playing'||nantePlayerIsHuman(getNanteCurrentPlayer(nanteState).id))return;
  nanteAiTimer=setTimeout(async()=>{
    const player=getNanteCurrentPlayer(nanteState);
    if(!nanteState.dice){
      nanteRolling=true;nanteSound('roll');renderNante();
      const vals=[1+nanteRandomInt(6),1+nanteRandomInt(6)];
      nanteState=rollNanteDice(nanteState,vals);
      await animateNanteDice(nanteState.dice);
      nanteRolling=false;renderNante();
      await new Promise(r=>setTimeout(r,650));
    }
    if(nanteState.finishBonusPending) nanteResolveAiFinishBonus(player.id);
    if(nanteState.pendingBonus) nanteResolveAiBonus(player.id);
    void persistNanteState();
    if(nanteState.dice){
      while(nanteState.dice&&!nantePlayerIsHuman(getNanteCurrentPlayer(nanteState).id)&&nanteState.phase==='playing'){
        const i=nanteState.usedDice.findIndex(used=>!used);
        if(i<0){
          if(nanteState.rerollPending?.some(Boolean)){
            await nanteRerollPendingDice();renderNante();void persistNanteState();
            await new Promise(r=>setTimeout(r,650));
            continue;
          }
          break;
        }
        const cp=getNanteCurrentPlayer(nanteState),legal=getNanteLegalPieces(nanteState,nanteState.dice[i]);
        if(!legal.length){nanteState=passNanteDie(nanteState,i);renderNante();continue;}
        const value=nanteState.dice[i];
        const scorePiece=piece=>{
          const total=piece.progress+value,canFinish=piece.progress>=0&&piece.progress<TRACK_LENGTH&&total>=75&&total<=85;
          const destination=(cp.start+total)%TRACK_LENGTH;
          const captures=!SAFE_INDICES.includes(destination)?nanteState.players.filter(op=>op.id!==cp.id).reduce((sum,op)=>sum+op.pieces.filter(ep=>ep.progress>=0&&ep.progress<TRACK_LENGTH&&((op.start+ep.progress)%TRACK_LENGTH)===destination).length,0):0;
          return (piece.route==='finish'?500+piece.progress:0)+(canFinish?10000:0)+captures*180+piece.progress;
        };
        const chosen=[...legal].sort((x,y)=>scorePiece(y)-scorePiece(x))[0];
        const total=chosen.progress+value;
        const route=chosen.route==='finish'?'circuit':(chosen.progress>=0&&total>=75&&total<=85?'finish':'circuit');
        nanteState=useNanteDie(nanteState,i,chosen.id,route);
        animateNantePiece(cp.id,chosen.id);
        nanteSound(nanteState.pendingBonus?'capture':'move');
        if(nanteState.finishBonusPending) nanteResolveAiFinishBonus(cp.id);
        if(nanteState.pendingBonus) nanteResolveAiBonus(cp.id);
        renderNante();void persistNanteState();
        await new Promise(r=>setTimeout(r,3800));
        if(nanteState.phase==='finished'||nantePlayerIsHuman(getNanteCurrentPlayer(nanteState).id))break;
      }
    }
    renderNante();void persistNanteState();scheduleNanteAi();
  },3800);
}

function nanteResetBoardZoom(){
  const board=$('nante-board'),button=$('nante-zoom-out');
  if(board){board.style.transform='';board.style.transformOrigin='';board.classList.remove('is-zoomed');}
  if(button)button.hidden=true;
}
function nanteZoomToSelectedPiece(){
  const board=$('nante-board'),button=$('nante-zoom-out');
  if(!board||nanteSelectedPiece===null||!nanteState?.dice)return;
  const piece=board.querySelector(`[data-nante-player="${getNanteCurrentPlayer(nanteState).id}"][data-nante-piece="${nanteSelectedPiece}"]`);
  if(!piece)return;
  const frame=board.parentElement;
  const previousTransition=board.style.transition;
  board.style.transition='none';board.style.transform='none';
  const br=board.getBoundingClientRect(),pr=piece.getBoundingClientRect();
  const scale=1.78;
  const pieceX=pr.left-br.left+pr.width/2,pieceY=pr.top-br.top+pr.height/2;
  const minX=Math.min(0,frame.clientWidth-br.width*scale),minY=Math.min(0,frame.clientHeight-br.height*scale);
  const dx=Math.max(minX,Math.min(0,frame.clientWidth*.5-pieceX*scale));
  const dy=Math.max(minY,Math.min(0,frame.clientHeight*.5-pieceY*scale));
  board.style.transformOrigin='0 0';board.classList.add('is-zoomed');
  void board.offsetWidth;
  requestAnimationFrame(()=>{board.style.transition=previousTransition;board.style.transform=`translate3d(${dx}px,${dy}px,0) scale(${scale})`;});
  if(button)button.hidden=false;
}
function renderNante(){
  if(!nanteState){renderNanteSetup();return;}if(!$('nante-board'))nanteBuildBoard();
  const player=getNanteCurrentPlayer(nanteState),isOver=nanteState.phase==='finished',humanTurn=nanteIsLocalPlayer(player.id);
  const nanteSubtitle=$('nante-modal')?.querySelector('.nante-heading small');if(nanteSubtitle) nanteSubtitle.textContent=nanteRoomId?(state.language==='pt'?'Multijogador · computadores ocupam os lugares livres':'Multiplayer · computers fill empty seats'):(state.language==='pt'?'1 jogador · 3 adversários IA · 3 peças cada':'1 player · 3 AI opponents · 3 pieces each');
  $('nante-player-strip').innerHTML=nanteState.players.map(p=>`<div class="nante-player-chip ${p.id} ${p.id===player.id&&!isOver?'active':''}"><i></i><span><b>${nantePlayerName(p)}${nanteIsLocalPlayer(p.id)?' · '+(state.language==='pt'?'TU':'YOU'):''}</b><small>${p.pieces.filter(x=>x.finished).length}/3 ${state.language==='pt'?'na Ficha':'home'}</small></span></div>`).join('');
  nanteRenderTokens();playNantePendingMotion();const dice=nanteState.dice;let controls='';
  if(isOver){controls=`<div class="nante-turn-copy"><span class="overline">${state.language==='pt'?'PARTIDA TERMINADA':'GAME OVER'}</span><b>${nantePlayerName(player)} venceu!</b></div><button class="primary-button" id="nante-restart">${state.language==='pt'?'Nova partida':'New game'} ↻</button>`;}
  else if(nanteState.pendingBonus){controls=`<div class="nante-turn-copy"><span class="overline">${state.language==='pt'?'BÓNUS DE CAPTURA':'CAPTURE BONUS'}</span><b>+20 ${state.language==='pt'?'casas':'spaces'}</b><small>${state.language==='pt'?'Toca numa das tuas peças iluminadas.':'Tap one of your highlighted pieces.'}</small></div>`;}
  else if(!humanTurn){controls=`<div class="nante-turn-copy"><span class="overline">${state.language==='pt'?'A JOGAR':'PLAYING'}</span><b>${nantePlayerName(player)} · ${state.language==='pt'?(nanteState.humanSeats?.[player.id]?'jogador online':'computador'):(nanteState.humanSeats?.[player.id]?'online player':'computer')}</b><small>${state.language==='pt'?'Aguarda a jogada…':'Thinking…'}</small></div><div class="nante-dice" id="nante-dice">${dice?dice.map((v,i)=>`<span class="nante-die die-3d ${nanteState.usedDice[i]?'used':''}">${nanteDieFace(v)}</span>`).join(''):`<span class="nante-die die-3d ${nanteRolling?'rolling':''}">${nanteDieFace((nanteState.lastDice||[1,1])[0])}</span><span class="nante-die die-3d ${nanteRolling?'rolling':''}">${nanteDieFace((nanteState.lastDice||[1,1])[1])}</span>`}</div><div class="nante-ai-indicator"><i></i><i></i><i></i></div>`;}
  else if(!dice){controls=`<div class="nante-turn-copy"><span class="overline">${state.language==='pt'?'A TUA VEZ':'YOUR TURN'}</span><b>${nantePlayerName(player)}</b><small>${state.language==='pt'?'Lança os dados para jogar.':'Roll to play.'}</small></div><div class="nante-dice" id="nante-dice"><span class="nante-die die-3d ${nanteRolling?'rolling':''}">${nanteDieFace((nanteState.lastDice||[1,1])[0])}</span><span class="nante-die die-3d ${nanteRolling?'rolling':''}">${nanteDieFace((nanteState.lastDice||[1,1])[1])}</span></div><button class="primary-button" id="nante-roll" ${nanteRolling?'disabled':''}>${state.language==='pt'?'Lançar':'Roll'} 🎲</button>`;}
  else{controls=`<div class="nante-turn-copy"><span class="overline">${state.language==='pt'?'A TUA VEZ':'YOUR TURN'}</span><b>${state.language==='pt'?'Toca numa peça iluminada e depois no destino marcado':'Tap a highlighted piece, then its marked destination'}</b><small>${nanteTranslateMessage(nanteState.message)}</small></div><div class="nante-dice" id="nante-dice">${dice.map((v,i)=>`<button type="button" class="nante-die die-3d ${nanteState.usedDice[i]?'used':''} ${nanteSelectedDie===i?'chosen':''} ${nanteRolling?'rolling':''} ${nanteState.rerollPending?.[i]?'reroll-target':(nanteRolling&&nanteState.rerollPending?.some(Boolean)?'reroll-dim':'')}" data-nante-die="${i}" ${nanteState.usedDice[i]||nanteState.rerollPending?.[i]||nanteRolling?'disabled':''} aria-label="Die ${i+1}: ${v}">${nanteDieFace(v)}</button>`).join('')}${nanteState.rerollPending?.some(Boolean)&&nanteState.usedDice.every(Boolean)?`<button type="button" class="nante-reroll-button" data-nante-reroll>${state.language==='pt'?'Lançar novamente':'Roll again'} ↻</button>`:''}${!nanteState.usedDice.some(Boolean)&&!nanteState.rerollPending?.some(Boolean)?`<button type="button" class="nante-die-sum ${nanteSelectedDie==='sum'?'chosen':''}" data-nante-combine title="${state.language==='pt'?'Juntar os dois dados':'Combine both dice'}">+</button>`:''}</div>`;}
  if(nanteViewer) controls=Object.keys(nanteState.humanSeats||{}).length<4&&nanteState.phase!=='finished'?`<div class="nante-turn-copy"><span class="overline">${state.language==='pt'?'A ASSISTIR':'SPECTATING'}</span><b>${state.language==='pt'?'Estás a assistir a esta mesa':'You are watching this table'}</b><small>${state.language==='pt'?'Podes substituir um dos computadores com um toque.':'Take over one of the computer players with one tap.'}</small></div><button class="primary-button" id="nante-join-live">${state.language==='pt'?'Jogar no lugar de um computador':'Take over a computer'} ↗</button>`:`<div class="nante-turn-copy"><span class="overline">${state.language==='pt'?'A ASSISTIR':'SPECTATING'}</span><b>${state.language==='pt'?'Não há lugares de computador disponíveis.':'No computer seats are available.'}</b></div>`;
  $('nante-controls').innerHTML=controls;$('nante-message').textContent=nanteTranslateMessage(nanteState.message);
  $('nante-join-live')?.addEventListener('click',joinNanteLiveMatch);
  $('nante-roll')?.addEventListener('click',nanteLaunchDice);$('nante-controls').querySelector('[data-nante-reroll]')?.addEventListener('click',nanteRerollPendingDice);$('nante-controls').querySelectorAll('[data-nante-die]').forEach(b=>b.addEventListener('click',()=>{nanteSelectedDie=Number(b.dataset.nanteDie);nanteSelectedPiece=null;renderNante();}));$('nante-controls').querySelector('[data-nante-combine]')?.addEventListener('click',()=>{nanteSelectedDie='sum';nanteSelectedPiece=null;renderNante();});$('nante-restart')?.addEventListener('click',startNante);
  if($('nante-new-game')){$('nante-new-game').textContent=state.language==='pt'?'Nova partida ↻':'New game ↻';$('nante-new-game').onclick=startNante;}if(nanteSelectedPiece!==null&&humanTurn&&dice)requestAnimationFrame(()=>nanteZoomToSelectedPiece());else nanteResetBoardZoom();
}

function startDama(){
  if(damaAiTimer) clearTimeout(damaAiTimer);
  damaState=createDamaState(); hideModal("game-modal"); renderDama(); showModal("dama-modal");
}
function damaPieceMarkup(piece){
  if(!piece) return "";
  const brand=piece.side==='cuca'?'CUCA':'EKA';
  return `<span class="dama-bottle-cap ${piece.side} ${piece.king?'king':''}" aria-label="${brand}${piece.king?' king':''}"><span class="cap-rim"><span class="cap-label">${brand}</span></span>${piece.king?'<i class="king-mark">♛</i>':''}</span>`;
}
function renderDama(){
  if(!damaState)return;
  const s=damaState, legal=getDamaLegalMoves(s,'cuca'), canHuman=s.turn==='cuca'&&s.phase==='playing';
  const selected=s.selected;
  const movesFrom=selected?legal.filter(m=>m.from.r===selected.r&&m.from.c===selected.c):[];
  const targets=new Set(movesFrom.map(m=>`${m.to.r}-${m.to.c}`));
  const board=Array.from({length:8},(_,r)=>Array.from({length:8},(_,c)=>{
    const p=s.board[r][c], isDark=(r+c)%2===1, isSelected=selected?.r===r&&selected?.c===c, isTarget=targets.has(`${r}-${c}`), last=s.lastMove&&(s.lastMove.to.r===r&&s.lastMove.to.c===c||s.lastMove.from.r===r&&s.lastMove.from.c===c);
    return `<button class="dama-square ${isDark?'dark':'light'} ${isSelected?'selected':''} ${isTarget?'valid-target':''} ${last?'last-move':''}" data-dama-square="${r}-${c}" ${!isDark||!canHuman?'disabled':''} aria-label="${r+1}, ${c+1}">${damaPieceMarkup(p)}${isTarget?'<i class="move-dot"></i>':''}</button>`;
  }).join('')).join('');
  const tray=(side)=>s.captured[side].map(p=>damaPieceMarkup(p)).join('');
  const status=s.phase==='finished'?(s.winner==='cuca'?'Vitória! A Cuca venceu.':'A Eka venceu.'):(s.turn==='cuca'?'A tua vez — joga com a Cuca':'A Eka está a jogar…');
  $('dama-game-ui').innerHTML=`<div class="dama-scoreline"><div><b>CUCA</b><span>${12-s.captured.eka.length} peças</span></div><strong>${status}</strong><div><b>EKA</b><span>${12-s.captured.cuca.length} peças</span></div></div><div class="dama-captured-row cuca-captured"><small>PEÇAS GANHAS PELA CUCA</small><div>${tray('cuca')||'<i class="captured-empty">—</i>'}</div></div><div class="dama-board-frame"><div class="dama-board">${board}</div></div><div class="dama-captured-row eka-captured"><small>PEÇAS GANHAS PELA EKA</small><div>${tray('eka')||'<i class="captured-empty">—</i>'}</div></div><div class="dama-controls">${s.phase==='finished'?`<button class="primary-button" id="dama-restart">Nova partida <b>↻</b></button>`:`<span>${s.forcedFrom?'Continua a captura!':(canHuman?'Selecciona uma peça para ver as jogadas possíveis.':'Aguarda a jogada da Eka.')}</span><button class="secondary-button" id="dama-restart">Recomeçar</button>`}</div>`;
  $('dama-game-ui').querySelectorAll('[data-dama-square]').forEach(btn=>btn.addEventListener('click',()=>handleDamaSquare(btn.dataset.damaSquare)));
  $('dama-restart')?.addEventListener('click',startDama);
}
function handleDamaSquare(key){
  if(!damaState||damaState.turn!=='cuca'||damaState.phase!=='playing')return;
  const [r,c]=key.split('-').map(Number), s=damaState, legal=getDamaLegalMoves(s,'cuca');
  if(s.selected){const move=legal.find(m=>m.from.r===s.selected.r&&m.from.c===s.selected.c&&m.to.r===r&&m.to.c===c);if(move){applyDamaTurn(move);return;}}
  const piece=s.board[r][c];
  if(piece?.side==='cuca'&&legal.some(m=>m.from.r===r&&m.from.c===c)){s.selected={r,c};renderDama();return;}
  if(!s.forcedFrom){s.selected=null;renderDama();}
}
function applyDamaTurn(move){
  try{playSuecaSound('play');damaState=applyDamaMove(damaState,move);renderDama();if(damaState.phase==='playing'&&damaState.turn==='eka')runDamaAi();}catch(e){toast(e.message);}
}
function runDamaAi(){
  if(damaAiTimer)clearTimeout(damaAiTimer);
  if(!damaState||damaState.phase!=='playing'||damaState.turn!=='eka')return;
  damaAiTimer=setTimeout(()=>{const move=chooseDamaAiMove(damaState);if(!move)return;playSuecaSound('play');damaState=applyDamaMove(damaState,move);renderDama();if(damaState.phase==='playing'&&damaState.turn==='eka')runDamaAi();},850);
}

async function handleAuthSubmit(event) {
  event.preventDefault();
  const button = $("auth-submit");
  button.disabled = true;
  $("auth-feedback").textContent = state.language === "pt" ? "A processar…" : "Working…";
  try {
    const email = $("auth-email").value.trim();
    const password = $("auth-password").value;
    const rememberMe = $("keep-signed-in").checked;

    if (state.authMode === "signup") {
      const name = $("auth-name").value.trim();
      if (!name) throw new Error(state.language === "pt" ? "Indica o teu nome de jogador." : "Enter a player name.");
      const data = await signUp(email, password, name, rememberMe);
      if (!data.session) {
        $("auth-feedback").textContent = state.language === "pt"
          ? "Conta criada. Confirma o teu email para activar a conta. Depois, entra para jogar."
          : "Account created. Confirm your email to activate it, then log in to play.";
        return;
      }
      state.user = data.user;
      state.profile = await loadProfile(state.user).catch(() => null);
      const account = await loadAccount(state.user).catch(error => { console.warn("Account profile:", error); return null; });
      if (state.profile && account) state.profile.membership_tier = account.membership_tier;
      renderAuth();
      hideModal("auth-modal");
      const gameId = pendingGameId;
      pendingGameId = null;
      if (gameId) showGame(gameId);
      else navigate("games");
      toast(state.language === "pt" ? "Conta criada com sucesso. Bem-vindo à Banda!" : "Account created. Welcome to the Banda!");
    } else {
      const data = await signIn(email, password, rememberMe);
      state.user = data.user;
      state.profile = await loadProfile(state.user).catch(() => null);
      const account = await loadAccount(state.user).catch(error => { console.warn("Account profile:", error); return null; });
      if (state.profile && account) state.profile.membership_tier = account.membership_tier;
      renderAuth();
      hideModal("auth-modal");
      const gameId = pendingGameId;
      pendingGameId = null;
      if (gameId) showGame(gameId);
      else navigate("games");
      toast(t("signedIn"));
    }
  } catch (error) {
    $("auth-feedback").textContent = error.message || "Authentication failed.";
  } finally {
    button.disabled = false;
  }
}
async function performSignOut() {
  try { await signOut(); state.user = null; state.profile = null; await loadAccount(null); renderAuth(); toast(t("signedOut")); navigate("home"); }
  catch (error) { toast(error.message || "Sign out failed."); }
}
function renderInstallAvailability() {
  const installed = isInstalled();
  const homeCard = $("home-install-card");
  const profileButton = $("install-app-button");
  const headerButton = $("header-install-button");
  const status = $("install-status");
  const ready = Boolean(deferredInstallPrompt);

  [homeCard, profileButton, headerButton].forEach(element => {
    if (element) element.classList.toggle("hidden", installed);
  });
  if (status) status.textContent = ready ? t("installReady") : t("installUnavailable");
  if (headerButton) {
    headerButton.title = ready ? t("installReady") : t("installUnavailable");
    headerButton.setAttribute("aria-label", ready ? t("installReady") : t("installApp"));
  }
}
function installInstructions() {
  if (isIOS()) return t("iosInstall");
  if (/android/i.test(navigator.userAgent)) return t("androidInstall");
  return t("desktopInstall");
}
function showInstallHelp() {
  $("install-instructions").textContent = installInstructions();
  $("install-modal-title").textContent = t("installModalTitle");
  $("install-modal-description").textContent = t("installModalText");
  showModal("install-modal");
}
async function requestAppInstall() {
  if (isInstalled()) {
    toast(t("installedMessage"));
    renderInstallAvailability();
    return;
  }

  // The native prompt must be invoked directly from the user's click.
  const installEvent = deferredInstallPrompt;
  if (installEvent && !installPromptBusy) {
    installPromptBusy = true;
    deferredInstallPrompt = null;
    renderInstallAvailability();
    try {
      await installEvent.prompt();
      const choice = await installEvent.userChoice;
      if (choice?.outcome === "accepted") toast(t("installDone"));
    } catch (error) {
      console.warn("PWA install prompt:", error);
      showInstallHelp();
    } finally {
      installPromptBusy = false;
      renderInstallAvailability();
    }
    return;
  }
  showInstallHelp();
}
function setupInstallExperience() {
  // Register early so the service worker can become active before the browser
  // evaluates the PWA installability requirements.
  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register("/sw.js", { scope: "/" })
      .then(registration => registration.update().catch(() => {}))
      .catch(error => console.warn("Service worker registration:", error));
  }

  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    deferredInstallPrompt = event;
    renderInstallAvailability();
  });
  window.addEventListener("appinstalled", () => {
    pwaInstalled = true;
    localStorage.setItem("jdb-pwa-installed", "true");
    deferredInstallPrompt = null;
    renderInstallAvailability();
    toast(t("installDone"));
  });

  $("install-app-button").addEventListener("click", requestAppInstall);
  $("home-install-button").addEventListener("click", requestAppInstall);
  $("header-install-button").addEventListener("click", requestAppInstall);
  $("install-modal-close").addEventListener("click", () => hideModal("install-modal"));
  pwaInstalled = isStandalone() || localStorage.getItem("jdb-pwa-installed") === "true";
  renderInstallAvailability();
  if (navigator.getInstalledRelatedApps) {
    navigator.getInstalledRelatedApps().then(apps => {
      if (apps?.length) { pwaInstalled = true; localStorage.setItem("jdb-pwa-installed", "true"); renderInstallAvailability(); }
    }).catch(() => {});
  }
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) renderInstallAvailability();
  });
}

function setupEvents() {
  $("launch-preview-game")?.addEventListener("click", launchPreviewGame);
  $("feature-carousel-open")?.addEventListener("click", openFeatureDetail);
  loadFeatureCarousel();
  document.querySelectorAll("[data-tab]").forEach(button => button.addEventListener("click", () => navigate(button.dataset.tab)));
  document.querySelectorAll("[data-go]").forEach(button => button.addEventListener("click", () => navigate(button.dataset.go)));
  document.querySelectorAll("[data-game]").forEach(button => button.addEventListener("click", () => showGame(button.dataset.game)));
  document.querySelectorAll('[data-close="game-modal"]').forEach(button=>button.addEventListener("click",event=>{event.preventDefault();event.stopPropagation();hideModal("game-modal");}));
  $("profile-detail-close")?.addEventListener("click",()=>hideModal("profile-detail-modal"));
  document.querySelectorAll("[data-filter]").forEach(button => button.addEventListener("click", () => {
    document.querySelectorAll("[data-filter]").forEach(item => item.classList.toggle("selected", item === button));
    document.querySelectorAll("[data-category]").forEach(card => { card.classList.toggle("hidden", button.dataset.filter !== "all" && card.dataset.category !== button.dataset.filter); });
  }));
  languageButton.addEventListener("click", () => { state.language = state.language === "pt" ? "en" : "pt"; renderLanguage(); renderAuth(); });
  $("login-open").addEventListener("click", () => openAuth("login"));
  $("signup-open").addEventListener("click", () => openAuth("signup"));
  $("home-signup-button").addEventListener("click", () => openAuth("signup"));
  $("home-login-button").addEventListener("click", () => openAuth("login"));
  $("profile-button").addEventListener("click", () => navigate("profile"));
  $("profile-login").addEventListener("click", () => openAuth("login"));
  $("signout-button").addEventListener("click", performSignOut);
  $("profile-language").addEventListener("click", () => { state.language = state.language === "pt" ? "en" : "pt"; renderLanguage(); renderAuth(); });
  $("about-button").addEventListener("click", () => toast(t("about")));
  $("notifications-button").addEventListener("click", () => toast(t("notify")));
  $("auth-switch").addEventListener("click", () => openAuth(state.authMode === "login" ? "signup" : "login"));
  $("auth-form").addEventListener("submit", handleAuthSubmit);
  $("premium-cta").addEventListener("click", () => toast(t("premium")));
  $("notify-game").addEventListener("click", () => { $("game-feedback").textContent = t("notify"); });
  bindModalClose();
  setupInstallExperience();
}
async function init() {
  restoreScreen();
  await loadGameAssets();
  renderLanguage();
  setupEvents();
  if (isSupabaseReady) {
    try {
      state.user = await getCurrentUser();
      if (state.user) {
        state.profile = await loadProfile(state.user).catch(() => null);
        const account = await loadAccount(state.user).catch(error => { console.warn("Account profile:", error); return null; });
        if (state.profile && account) state.profile.membership_tier = account.membership_tier;
      }
      onAuthChange(user => {
        state.user = user;
        Promise.resolve().then(async () => {
          state.profile = user ? await loadProfile(user).catch(() => null) : null;
          const account = await loadAccount(user).catch(error => { console.warn("Account profile:", error); return null; });
          if (state.profile && account) state.profile.membership_tier = account.membership_tier;
          renderAuth();
        }).catch(error => console.warn("Auth state refresh:", error));
      });
    } catch (error) { console.error("Supabase initialisation:", error); }
  } else console.info("Preview mode: configure js/config.js to enable Supabase authentication.");
  renderAuth();
}
init();
