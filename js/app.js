import { state, setLanguage } from "./state.js";
import { applyTranslations } from "./i18n.js";
import { signIn, signUp, signOut, loadProfile, onAuthChange, getCurrentUser } from "./auth.js";
import { isSupabaseReady } from "./supabase-client.js";
import { games, getGame } from "./games/registry.js";
import { showModal, hideModal, bindModalClose } from "./ui/navigation.js";
import { toast } from "./ui/notifications.js";

const $ = id => document.getElementById(id);
const languageButton = $("language-toggle");
let deferredInstallPrompt = null;
let installPromptBusy = false;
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
  state.selectedGame = game;
  const index = games.indexOf(game) + 1;
  $("game-modal-kicker").textContent = `${state.language === "pt" ? "JOGO" : "GAME"} / ${String(index).padStart(2, "0")}`;
  $("game-modal-title").textContent = game.name;
  $("game-modal-symbol").textContent = game.symbol;
  $("game-modal-description").textContent = t("gamePending");
  $("game-feedback").textContent = "";
  showModal("game-modal");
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
