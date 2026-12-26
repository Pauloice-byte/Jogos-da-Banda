import { state, setLanguage } from "./state.js";
import { applyTranslations } from "./i18n.js";
import { signIn, signUp, signOut, loadProfile, onAuthChange, getCurrentUser } from "./auth.js";
import { isSupabaseReady } from "./supabase-client.js";
import { games, getGame } from "./games/registry.js";
import { createSuecaState, playSuecaCard, chooseSuecaAiCard, getSuecaCardLabel, getLegalSuecaCards } from "./games/engines/sueca.js";
import { createDamaState, getDamaLegalMoves, applyDamaMove, chooseDamaAiMove } from "./games/engines/dama.js";
import { createNanteState, rollNanteDice, useNanteDie, combineNanteDice, passNanteDie, applyNanteBonus, getNanteLegalPieces, getNanteCurrentPlayer, getPiecePosition, TRACK, TRACK_LENGTH, SAFE_INDICES, FICHA_INDICES, SECTION_LABELS, FINISH_LANES, ROMAN_NUMERALS, PLAYERS, BASE_POSITIONS } from "./games/engines/nante.js";
import { showModal, hideModal, bindModalClose } from "./ui/navigation.js";
import { toast } from "./ui/notifications.js";

const $ = id => document.getElementById(id);
const languageButton = $("language-toggle");
let deferredInstallPrompt = null;
let installPromptBusy = false;
let suecaState = null;
let suecaAiTimer = null;
let suecaIsDealing = false;
let suecaAudioContext = null;
let suecaDealSoundTimer = null;
let damaState = null;
let damaAiTimer = null;
let nanteState = null;
let nanteRolling = false;
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const translations = {
  pt: { guest:"jogador", home:"Início", gamePending:"Este jogo ainda está a ser preparado. Estamos a confirmar as regras e a desenvolver a experiência antes de abrir as partidas.", notify:"A lista de notificações será activada numa próxima versão.", premium:"A subscrição Premium será activada depois da integração e aprovação do fornecedor de pagamentos.", signedIn:"Sessão iniciada.", signedOut:"Sessão terminada.", loginLabel:"Entrar ou criar conta", logout:"Terminar sessão", visitor:"Visitante", emailHint:"Entra para sincronizar a tua conta", language:"Português", installApp:"Instalar aplicação", installAction:"Instalar", installCardTitle:"Leva a Banda contigo.", installCardText:"Instala a aplicação para abrir mais rápido, directamente do teu ecrã inicial.", installReady:"Disponível", installUnavailable:"Ver instruções", installDone:"Aplicação instalada", installModalTitle:"Instala a aplicação.", installModalText:"Adiciona Jogos da Banda ao teu ecrã inicial para uma experiência mais rápida e imersiva.", gotIt:"Entendi", iosInstall:"No Safari, toca em Partilhar e escolhe ‘Adicionar ao ecrã principal’. Depois confirma em ‘Adicionar’.", androidInstall:"Se a janela de instalação não aparecer, abre o menu do Chrome (⋮) e escolhe ‘Instalar aplicação’ ou ‘Adicionar ao ecrã inicial’.", desktopInstall:"Usa o ícone de instalação na barra de endereço do teu navegador, ou procura ‘Instalar Jogos da Banda’ no menu do navegador.", installedMessage:"Jogos da Banda já está instalado neste dispositivo.", installFailed:"Não foi possível abrir a instalação. Consulta as instruções.", about:"Jogos da Banda é uma plataforma de jogos criada para aproximar pessoas através dos clássicos que fazem parte da nossa cultura." },
  en: { guest:"player", home:"Home", gamePending:"This game is still in preparation. We are confirming the rules and building the experience before opening matches.", notify:"Notifications will be available in a future version.", premium:"Premium subscriptions will be enabled after payment provider integration and approval.", signedIn:"You are signed in.", signedOut:"You are signed out.", loginLabel:"Log in or create account", logout:"Sign out", visitor:"Guest", emailHint:"Log in to sync your account", language:"English", installApp:"Install app", installAction:"Install", installCardTitle:"Take the Banda with you.", installCardText:"Install the app for a faster launch, right from your home screen.", installReady:"Available", installUnavailable:"View instructions", installDone:"App installed", installModalTitle:"Install the app.", installModalText:"Add Jogos da Banda to your home screen for a faster, more immersive experience.", gotIt:"Got it", iosInstall:"In Safari, tap Share and choose ‘Add to Home Screen’. Then confirm by tapping ‘Add’. ", androidInstall:"If the install prompt does not appear, open the Chrome menu (⋮) and choose ‘Install app’ or ‘Add to Home screen’.", desktopInstall:"Use the install icon in your browser's address bar, or look for ‘Install Jogos da Banda’ in the browser menu.", installedMessage:"Jogos da Banda is already installed on this device.", installFailed:"The install prompt could not be opened. See the instructions.", about:"Jogos da Banda is a gaming platform created to bring people together through classics that are part of our culture." }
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
  $("profile-button").textContent = initial;
  $("profile-avatar-large").textContent = initial;
  $("profile-display-name").textContent = user ? displayName : t("visitor");
  $("profile-email").textContent = user?.email || t("emailHint");
  $("welcome-name").textContent = user ? displayName.split(" ")[0] : t("guest");
  $("profile-login-label").textContent = user ? t("logout") : t("loginLabel");
  $("signout-button").classList.toggle("hidden", !user);
  $("profile-login").classList.toggle("hidden", Boolean(user));
  $("profile-button").setAttribute("aria-label", user ? `Perfil de ${displayName}` : "Perfil");
}
function navigate(screen) {
  const valid = ["home", "games", "play", "rewards", "profile"].includes(screen) ? screen : "home";
  document.querySelectorAll("[data-screen]").forEach(section => section.classList.toggle("active", section.dataset.screen === valid));
  document.querySelectorAll("[data-tab]").forEach(button => button.classList.toggle("active", button.dataset.tab === valid));
  window.scrollTo({ top: 0, behavior: "smooth" });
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
  showModal("auth-modal");
}
function showGame(gameId) {
  const game = getGame(gameId);
  if (!game) return;
  if (gameId === "nante") { state.selectedGame = game; startNante(); return; }
  if (gameId === "sueca") { state.selectedGame = game; startSueca(); return; }
  if (gameId === "dama") { state.selectedGame = game; startDama(); return; }
  state.selectedGame = game;
  const index = games.indexOf(game) + 1;
  $("game-modal-kicker").textContent = `${state.language === "pt" ? "JOGO" : "GAME"} / ${String(index).padStart(2, "0")}`;
  $("game-modal-title").textContent = game.name;
  $("game-modal-symbol").textContent = game.symbol;
  $("game-modal-description").textContent = t("gamePending");
  $("game-feedback").textContent = "";
  showModal("game-modal");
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
  const seats = [1, 2, 3].map(player => `<div class="sueca-player player-${player} ${s.currentPlayer === player && s.phase === "playing" ? "is-turn" : ""}"><span class="player-avatar">${player === 2 ? "✦" : suecaPlayerName(player).slice(0,1)}</span><span class="player-copy"><b>${suecaPlayerName(player)}</b><small>${player === 2 ? (state.language === "pt" ? "A tua equipa" : "Your team") : (state.language === "pt" ? "Adversário" : "Opponent")}</small></span>${s.dealer === player ? '<i class="dealer-chip">D</i>' : ""}<span class="back-cards" aria-label="10 cartas">${Array.from({length:s.hands[player].length},()=>'<i></i>').join("")}</span></div>`).join("");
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
  const dealCards = suecaIsDealing ? `<div class="sueca-deal-overlay" aria-label="A baralhar e distribuir as cartas"><div class="deal-deck"><i></i><i></i><i></i><b>♠</b></div>${Array.from({length:40},(_,i)=>`<i class="deal-fly-card deal-to-${i%4}" style="--deal-index:${i}"></i>`).join("")}<strong>${state.language === "pt" ? "A distribuir cartas…" : "Dealing cards…"}</strong></div>` : "";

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



function startNante(){
  nanteState=createNanteState(); nanteRolling=false; hideModal("game-modal");
  renderNante(); showModal("nante-modal");
}
function nantePlayerName(player){return state.language==='pt'?player.name:player.nameEn;}
function nanteTranslateMessage(message){
  if(state.language==='pt')return message;
  const player=getNanteCurrentPlayer(nanteState);
  const known={
    'O primeiro seis de cada jogador coloca duas peças em jogo.':'A first six brings two pieces into play.',
    'Primeiro seis! Duas peças entram em jogo. Usa o outro dado.':'First six! Two pieces enter the board. Use the other die.',
    'Movimento realizado.':'Move completed.',
    'Peça chegou à FICHA!':'Piece reached FICHA!',
    'Bónus de 20 aplicado.':'20-space bonus applied.',
    'Não existe movimento possível com este dado.':'There is no legal move with this die.'
  };
  if(known[message])return known[message];
  if(message.startsWith('Dados: '))return message.replace('Dados: ','Dice: ').replace(' e ',' and ');
  if(message.startsWith('É a vez de '))return `It is ${nantePlayerName(player)}'s turn.`;
  if(message.startsWith('Captura!'))return message.replace('Captura!','Capture!').replace('peça(s). Escolhe uma peça para o bónus de 20.','piece(s). Choose a piece for the 20-space bonus.');
  if(message.startsWith('Nova captura!'))return 'Another capture! You earn another 20-space bonus.';
  if(message.includes('venceu!'))return `${nantePlayerName(player)} wins!`;
  return message;
}
function nanteBuildBoard(){
  const host=$("nante-game-ui");
  host.innerHTML=`<div class="nante-player-strip" id="nante-player-strip"></div><div class="nante-board-frame"><div class="nante-board" id="nante-board"></div></div><div class="nante-controls" id="nante-controls"></div><div class="nante-message" id="nante-message" aria-live="polite"></div><div class="nante-choice-layer hidden" id="nante-choice-layer"><div class="nante-choice-card"><span class="overline" id="nante-choice-kicker">ESCOLHE A TUA JOGADA</span><h3 id="nante-choice-title">Escolhe uma peça</h3><div id="nante-choice-options"></div><button class="secondary-button" id="nante-choice-cancel">Cancelar</button></div></div>`;
  const board=$("nante-board");
  TRACK.forEach(([r,c],index)=>{
    const cell=document.createElement('div');
    const label=SECTION_LABELS[index%20], safe=SAFE_INDICES.includes(index), ficha=FICHA_INDICES.includes(index);
    cell.className=`nante-cell track-cell ${safe?'safe-cell':''} ${ficha?'ficha-cell':''} ${(r===10||r===12)?'label-rotated':''}`;
    cell.style.gridRow=`${r+1}`;cell.style.gridColumn=`${c+1}`;cell.dataset.nanteCell=`${r},${c}`;cell.dataset.trackIndex=index;
    const span=document.createElement('span');span.className='nante-cell-label';span.textContent=label;cell.append(span);
    const layer=document.createElement('div');layer.className='nante-piece-layer';cell.append(layer);board.append(cell);
  });
  Object.entries(FINISH_LANES).forEach(([id,lane])=>lane.forEach(([r,c],i)=>{
    const cell=document.createElement('div');cell.className=`nante-cell nante-finish-cell finish-${id} ${(id==='green'||id==='red')?'label-rotated':''}`;cell.style.gridRow=`${r+1}`;cell.style.gridColumn=`${c+1}`;cell.dataset.nanteCell=`${r},${c}`;
    const span=document.createElement('span');span.className='nante-cell-label';span.textContent=ROMAN_NUMERALS[i];cell.append(span);
    const layer=document.createElement('div');layer.className='nante-piece-layer';cell.append(layer);board.append(cell);
  }));
  PLAYERS.forEach(player=>{
    const home=document.createElement('section');home.className=`nante-home home-${player.id}`;const [r,c]=player.home;home.style.gridRow=`${r+1} / span 5`;home.style.gridColumn=`${c+1} / span 5`;
    home.innerHTML=`<b>${nantePlayerName(player).toUpperCase()}</b><small>BASE</small><div class="nante-home-pieces" data-nante-home="${player.id}"></div>`;board.append(home);
  });
  const centre=document.createElement('div');centre.className='nante-centre';centre.style.gridRow='12';centre.style.gridColumn='12';centre.innerHTML='<span class="nante-centre-flag">🇦🇴</span><b>NANTE</b><small>NÃO TE ERRITES</small><div class="nante-finished-pieces"></div>';board.append(centre);
  $("nante-choice-cancel").addEventListener('click',()=>$("nante-choice-layer").classList.add('hidden'));
}
function nantePieceMarkup(player,piece){return `<button type="button" class="nante-piece ${player.id}" data-nante-piece="${piece.id}" data-nante-player="${player.id}" aria-label="${nantePlayerName(player)} — peça ${piece.id+1}"><i></i></button>`;}
function nanteRenderTokens(){
  const board=$("nante-board");if(!board)return;
  board.querySelectorAll('.nante-piece').forEach(el=>el.remove());
  for(const player of nanteState.players){for(const piece of player.pieces){const temp=document.createElement('div');temp.innerHTML=nantePieceMarkup(player,piece);const token=temp.firstElementChild;
    if(piece.finished){board.querySelector('.nante-finished-pieces')?.append(token);continue;}
    if(piece.progress<0){const home=board.querySelector(`[data-nante-home="${player.id}"]`);const base=BASE_POSITIONS[player.id][piece.id];token.style.gridRow=String(base[0]-player.home[0]+1);token.style.gridColumn=String(base[1]-player.home[1]+1);home?.append(token);continue;}
    const pos=getPiecePosition(player,piece);if(!pos)continue;board.querySelector(`[data-nante-cell="${pos[0]},${pos[1]}"] .nante-piece-layer`)?.append(token);
  }}
}
function nanteShowChoices(title,items,onChoose,kicker='ESCOLHE A TUA JOGADA'){
  $("nante-choice-kicker").textContent=state.language==='pt'?kicker:(kicker==='ESCOLHE A TUA JOGADA'?'CHOOSE YOUR MOVE':kicker==='PERCURSO'?'ROUTE':'CAPTURE BONUS');$("nante-choice-title").textContent=state.language==='en'?title.replace('Escolhe o percurso','Choose your route').replace('Que peça queres mover com o dado','Which piece do you want to move with die').replace('Que peça vai avançar','Which piece will move').replace('casas?','spaces?').replace('Escolhe uma peça para o bónus de 20','Choose a piece for the 20-space bonus'):title;
  const host=$("nante-choice-options");host.innerHTML='';
  items.forEach(item=>{const button=document.createElement('button');button.type='button';button.className='nante-choice-option';button.textContent=state.language==='en'?item.label.replace('Peça','Piece').replace('Casa','Space').replace('Finalizada','Finished'):item.label;button.addEventListener('click',()=>{$("nante-choice-layer").classList.add('hidden');onChoose(item.value);});host.append(button);});
  $("nante-choice-layer").classList.remove('hidden');
}
function nanteSelectRoute(piece,value,callback){
  const total=piece.progress+value;
  if(piece.progress>=0&&piece.progress<TRACK_LENGTH&&total>=TRACK_LENGTH&&total<=TRACK_LENGTH+8){
    nanteShowChoices(state.language==='pt'?'Escolhe o percurso':'Choose your route',[{label:state.language==='pt'?'Continuar a volta':'Continue around the track',value:'circuit'},{label:state.language==='pt'?'Entrar no percurso final':'Enter the finish lane',value:'finish'}],callback,'PERCURSO');
  }else callback('circuit');
}
function nanteHandleError(error){toast(error.message||'Não foi possível realizar esta jogada.');}
function nanteUseDie(index){
  if(!nanteState?.dice||nanteRolling||nanteState.pendingBonus)return;
  const value=nanteState.dice[index];if(nanteState.usedDice[index])return;
  const legal=getNanteLegalPieces(nanteState,value);
  if(!legal.length){nanteState=passNanteDie(nanteState,index);renderNante();return;}
  nanteShowChoices(`Que peça queres mover com o dado ${index+1}?`,legal.map(p=>({label:`Peça ${p.id+1}${p.progress<0?' · Base':p.finished?' · Finalizada':` · Casa ${p.progress+1}`}`,value:p.id})),pieceId=>{
    const piece=getNanteCurrentPlayer(nanteState).pieces.find(p=>p.id===pieceId);
    nanteSelectRoute(piece,value,route=>{try{nanteState=useNanteDie(nanteState,index,pieceId,route);renderNante();}catch(e){nanteHandleError(e);}});
  });
}
function nanteCombineDice(){
  if(!nanteState?.dice||nanteState.usedDice.some(Boolean)||nanteState.pendingBonus)return;
  const value=nanteState.dice[0]+nanteState.dice[1];
  const legal=getNanteLegalPieces(nanteState,value).filter(p=>p.progress>=0);
  if(!legal.length){toast('Nenhuma peça pode usar a soma dos dados.');return;}
  nanteShowChoices(`Que peça vai avançar ${value} casas?`,legal.map(p=>({label:`Peça ${p.id+1} · Casa ${p.progress+1}`,value:p.id})),pieceId=>{
    const piece=getNanteCurrentPlayer(nanteState).pieces.find(p=>p.id===pieceId);
    nanteSelectRoute(piece,value,route=>{try{nanteState=combineNanteDice(nanteState,pieceId,route);renderNante();}catch(e){nanteHandleError(e);}});
  });
}
function nanteChooseBonus(){
  if(!nanteState?.pendingBonus)return;
  const player=getNanteCurrentPlayer(nanteState),active=player.pieces.filter(p=>p.progress>=0&&p.progress<TRACK_LENGTH&&!p.finished);
  if(!active.length){toast('Não há peças no percurso principal para receber o bónus.');return;}
  nanteShowChoices(`Escolhe uma peça para o bónus de 20${nanteState.bonusQueue>1?` (${nanteState.bonusQueue} por aplicar)`:''}.`,active.map(p=>({label:`Peça ${p.id+1} · Casa ${p.progress+1}`,value:p.id})),pieceId=>{try{nanteState=applyNanteBonus(nanteState,pieceId);renderNante();}catch(e){nanteHandleError(e);}},'BÓNUS DE CAPTURA');
}
async function nanteLaunchDice(){
  if(!nanteState||nanteState.dice||nanteRolling||nanteState.phase!=='playing')return;
  nanteRolling=true;renderNante();const values=[1+Math.floor(Math.random()*6),1+Math.floor(Math.random()*6)];
  document.querySelectorAll('#nante-dice .nante-die').forEach(d=>d.classList.add('rolling'));
  await new Promise(resolve=>setTimeout(resolve,650));
  try{nanteState=rollNanteDice(nanteState,values);}catch(e){nanteHandleError(e);}finally{nanteRolling=false;renderNante();}
}
function renderNante(){
  if(!nanteState)return;
  if(!$("nante-board"))nanteBuildBoard();
  const player=getNanteCurrentPlayer(nanteState),isOver=nanteState.phase==='finished';
  $("nante-player-strip").innerHTML=nanteState.players.map(p=>`<div class="nante-player-chip ${p.id} ${p.id===player.id&&!isOver?'active':''}"><i></i><span><b>${nantePlayerName(p)}</b><small>${p.pieces.filter(x=>x.finished).length}/3 ${state.language==='pt'?'finalizadas':'finished'}</small></span></div>`).join('');
  nanteRenderTokens();
  const dice=nanteState.dice;
  const rollLabel=state.language==='pt'?'Lançar os dados':'Roll dice';
  let controls='';
  if(isOver){controls=`<div class="nante-turn-copy"><span class="overline">${state.language==='pt'?'PARTIDA TERMINADA':'GAME OVER'}</span><b>${state.language==='pt'?`${nantePlayerName(player)} venceu!`:`${nantePlayerName(player)} wins!`}</b><small>${state.language==='pt'?'Todas as três peças chegaram à FICHA.':'All three pieces reached FICHA.'}</small></div><button class="primary-button" id="nante-restart">${state.language==='pt'?'Nova partida':'New game'} ↻</button>`;}
  else if(nanteState.pendingBonus){controls=`<div class="nante-turn-copy"><span class="overline">${state.language==='pt'?'BÓNUS DE CAPTURA':'CAPTURE BONUS'}</span><b>${nantePlayerName(player)} · +20 ${state.language==='pt'?'casas':'spaces'}</b><small>${state.language==='pt'?'Escolhe uma peça para avançar.':'Choose a piece to move.'}</small></div><button class="primary-button" id="nante-bonus">${state.language==='pt'?'Escolher peça':'Choose piece'}</button>`;}
  else if(!dice){controls=`<div class="nante-turn-copy"><span class="overline">${state.language==='pt'?'VEZ DE JOGAR':'CURRENT TURN'}</span><b>${nantePlayerName(player)}</b><small>${state.language==='pt'?'Lança os dois dados.':'Roll both dice.'}</small></div><div class="nante-dice" id="nante-dice"><span class="nante-die">–</span><span class="nante-die">–</span></div><button class="primary-button" id="nante-roll" ${nanteRolling?'disabled':''}>${rollLabel} <b>↗</b></button>`;}
  else{
    controls=`<div class="nante-turn-copy"><span class="overline">${state.language==='pt'?'VEZ DE JOGAR':'CURRENT TURN'} · ${nantePlayerName(player).toUpperCase()}</span><b>${state.language==='pt'?'Escolhe como usar os dados':'Choose how to use the dice'}</b><small>${nanteTranslateMessage(nanteState.message)}</small></div><div class="nante-dice" id="nante-dice"><span class="nante-die ${nanteState.usedDice[0]?'used':''}">${dice[0]}</span><span class="nante-die ${nanteState.usedDice[1]?'used':''}">${dice[1]}</span></div><div class="nante-action-buttons"><button class="secondary-button" id="nante-use-one" ${nanteState.usedDice[0]?'disabled':''}>${state.language==='pt'?'Usar dado 1':'Use die 1'}</button><button class="secondary-button" id="nante-use-two" ${nanteState.usedDice[1]?'disabled':''}>${state.language==='pt'?'Usar dado 2':'Use die 2'}</button><button class="secondary-button" id="nante-combine" ${nanteState.usedDice.some(Boolean)?'disabled':''}>${state.language==='pt'?'Juntar dados':'Combine dice'}</button></div>`;
  }
  $("nante-controls").innerHTML=controls;$("nante-message").textContent=nanteTranslateMessage(nanteState.message);
  $("nante-roll")?.addEventListener('click',nanteLaunchDice);$("nante-use-one")?.addEventListener('click',()=>nanteUseDie(0));$("nante-use-two")?.addEventListener('click',()=>nanteUseDie(1));$("nante-combine")?.addEventListener('click',nanteCombineDice);$("nante-bonus")?.addEventListener('click',nanteChooseBonus);$("nante-restart")?.addEventListener('click',startNante);if($("nante-new-game")){ $("nante-new-game").textContent=state.language==='pt'?'Nova partida ↻':'New game ↻'; $("nante-new-game").onclick=startNante; }if($("nante-choice-cancel"))$("nante-choice-cancel").textContent=state.language==='pt'?'Cancelar':'Cancel';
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
    if (state.authMode === "signup") {
      const name = $("auth-name").value.trim();
      if (!name) throw new Error(state.language === "pt" ? "Indica o teu nome de jogador." : "Enter a player name.");
      const data = await signUp(email, password, name);
      $("auth-feedback").textContent = data.session ? (state.language === "pt" ? "Conta criada com sucesso." : "Account created.") : (state.language === "pt" ? "Confirma o teu email para activar a conta." : "Check your email to activate your account.");
      if (data.session) { state.user = data.user; state.profile = await loadProfile(state.user).catch(() => null); renderAuth(); hideModal("auth-modal"); }
    } else {
      const data = await signIn(email, password);
      state.user = data.user;
      state.profile = await loadProfile(state.user).catch(() => null);
      renderAuth(); hideModal("auth-modal"); toast(t("signedIn"));
    }
  } catch (error) { $("auth-feedback").textContent = error.message || "Authentication failed."; }
  finally { button.disabled = false; }
}
async function performSignOut() {
  try { await signOut(); state.user = null; state.profile = null; renderAuth(); toast(t("signedOut")); navigate("home"); }
  catch (error) { toast(error.message || "Sign out failed."); }
}
function renderInstallAvailability() {
  const installed = isStandalone();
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
  if (isStandalone()) {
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
    deferredInstallPrompt = null;
    renderInstallAvailability();
    toast(t("installDone"));
  });

  $("install-app-button").addEventListener("click", requestAppInstall);
  $("home-install-button").addEventListener("click", requestAppInstall);
  $("header-install-button").addEventListener("click", requestAppInstall);
  $("install-modal-close").addEventListener("click", () => hideModal("install-modal"));
  renderInstallAvailability();
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) renderInstallAvailability();
  });
}

function setupEvents() {
  document.querySelectorAll("[data-tab]").forEach(button => button.addEventListener("click", () => navigate(button.dataset.tab)));
  document.querySelectorAll("[data-go]").forEach(button => button.addEventListener("click", () => navigate(button.dataset.go)));
  document.querySelectorAll("[data-game]").forEach(button => button.addEventListener("click", () => showGame(button.dataset.game)));
  document.querySelectorAll("[data-filter]").forEach(button => button.addEventListener("click", () => {
    document.querySelectorAll("[data-filter]").forEach(item => item.classList.toggle("selected", item === button));
    document.querySelectorAll("[data-category]").forEach(card => { card.classList.toggle("hidden", button.dataset.filter !== "all" && card.dataset.category !== button.dataset.filter); });
  }));
  languageButton.addEventListener("click", () => { state.language = state.language === "pt" ? "en" : "pt"; renderLanguage(); renderAuth(); });
  $("login-open").addEventListener("click", () => openAuth("login"));
  $("signup-open").addEventListener("click", () => openAuth("signup"));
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
  renderLanguage();
  setupEvents();
  if (isSupabaseReady) {
    try {
      state.user = await getCurrentUser();
      if (state.user) state.profile = await loadProfile(state.user).catch(() => null);
      onAuthChange(async user => { state.user = user; state.profile = user ? await loadProfile(user).catch(() => null) : null; renderAuth(); });
    } catch (error) { console.error("Supabase initialisation:", error); }
  } else console.info("Preview mode: configure js/config.js to enable Supabase authentication.");
  renderAuth();
}
init();
