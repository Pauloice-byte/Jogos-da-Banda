import { state, setLanguage } from "./state.js";
import { applyTranslations } from "./i18n.js";
import { signIn, signUp, signOut, loadProfile, onAuthChange, getCurrentUser } from "./auth.js";
import { isSupabaseReady } from "./supabase-client.js";
import { games, getGame } from "./games/registry.js";
import { showModal, hideModal, bindModalClose } from "./ui/navigation.js";
import { toast } from "./ui/notifications.js";

const $ = id => document.getElementById(id);
const langButton = $("language-toggle");
function renderLanguage() {
  setLanguage(state.language);
  applyTranslations(state.language);
  langButton.textContent = state.language === "pt" ? "EN" : "PT";
}
function renderAuth() {
  $("login-open").classList.toggle("hidden", Boolean(state.user));
  $("signup-open").classList.toggle("hidden", Boolean(state.user));
  $("profile-button").classList.toggle("hidden", !state.user);
  if (state.user) $("profile-button").textContent = (state.profile?.display_name || state.user.email || "U").slice(0,1).toUpperCase();
}
function openAuth(mode) {
  state.authMode = mode;
  const signup = mode === "signup";
  $("auth-title").textContent = signup ? (state.language === "pt" ? "Cria a tua conta." : "Create your account.") : (state.language === "pt" ? "Bem-vindo de volta." : "Welcome back.");
  $("auth-subtitle").textContent = signup ? (state.language === "pt" ? "Junta-te à comunidade Jogos da Banda." : "Join the Jogos da Banda community.") : (state.language === "pt" ? "Entra na tua conta para continuares a jogar." : "Log in to continue playing.");
  $("name-label").classList.toggle("hidden", !signup);
  $("auth-name").classList.toggle("hidden", !signup);
  $("auth-password").autocomplete = signup ? "new-password" : "current-password";
  $("auth-submit").textContent = signup ? (state.language === "pt" ? "Criar conta" : "Create account") : (state.language === "pt" ? "Entrar" : "Log in");
  $("auth-feedback").textContent = "";
  showModal("auth-modal");
}
function showGame(gameId) {
  const game = getGame(gameId);
  if (!game) return;
  state.selectedGame = game;
  $("game-modal-kicker").textContent = `JOGO / ${String(games.indexOf(game)+1).padStart(2,"0")}`;
  $("game-modal-title").textContent = game.name;
  $("game-modal-symbol").textContent = game.symbol;
  $("game-modal-description").textContent = state.language === "pt"
    ? "Estamos a validar as regras e as variações locais antes de activar este jogo."
    : "We are confirming the local rules and variations before enabling this game.";
  $("game-feedback").textContent = "";
  showModal("game-modal");
}
async function handleAuthSubmit(event) {
  event.preventDefault();
  const button = $("auth-submit");
  button.disabled = true;
  $("auth-feedback").textContent = state.language === "pt" ? "A processar..." : "Working...";
  try {
    const email = $("auth-email").value.trim();
    const password = $("auth-password").value;
    if (state.authMode === "signup") {
      const name = $("auth-name").value.trim();
      if (!name) throw new Error(state.language === "pt" ? "Indica o teu nome de jogador." : "Enter a player name.");
      const data = await signUp(email, password, name);
      $("auth-feedback").textContent = data.session
        ? (state.language === "pt" ? "Conta criada com sucesso." : "Account created.")
        : (state.language === "pt" ? "Confirma o teu email para activar a conta." : "Check your email to confirm your account.");
    } else {
      const data = await signIn(email, password);
      state.user = data.user;
      state.profile = await loadProfile(state.user);
      renderAuth(); hideModal("auth-modal"); toast(state.language === "pt" ? "Sessão iniciada." : "You are signed in.");
    }
  } catch (error) {
    $("auth-feedback").textContent = error.message || "Authentication failed.";
  } finally { button.disabled = false; }
}
function setupEvents() {
  $("login-open").addEventListener("click", () => openAuth("login"));
  $("signup-open").addEventListener("click", () => openAuth("signup"));
  $("hero-account").addEventListener("click", () => openAuth(state.user ? "login" : "signup"));
  $("auth-switch").addEventListener("click", () => openAuth(state.authMode === "login" ? "signup" : "login"));
  $("auth-form").addEventListener("submit", handleAuthSubmit);
  $("profile-button").addEventListener("click", async () => {
    if (confirm(state.language === "pt" ? "Queres terminar a sessão?" : "Sign out?")) {
      try { await signOut(); state.user = null; state.profile = null; renderAuth(); toast(state.language === "pt" ? "Sessão terminada." : "Signed out."); }
      catch (e) { toast(e.message); }
    }
  });
  $("language-toggle").addEventListener("click", () => { state.language = state.language === "pt" ? "en" : "pt"; renderLanguage(); });
  document.querySelectorAll("[data-game]").forEach(button => button.addEventListener("click", () => showGame(button.dataset.game)));
  $("premium-cta").addEventListener("click", () => toast(state.language === "pt" ? "A subscrição será activada após integração de pagamentos." : "Subscriptions will be enabled after payment integration."));
  $("notify-game").addEventListener("click", () => {
    $("game-feedback").textContent = state.language === "pt" ? "A funcionalidade de notificações será ligada numa próxima versão." : "Game notifications will be connected in a future version.";
  });
  bindModalClose();
}
async function init() {
  $("year").textContent = new Date().getFullYear();
  renderLanguage();
  setupEvents();
  if (isSupabaseReady) {
    try {
      state.user = await getCurrentUser();
      if (state.user) state.profile = await loadProfile(state.user);
      onAuthChange(async user => {
        state.user = user;
        state.profile = user ? await loadProfile(user).catch(() => null) : null;
        renderAuth();
      });
    } catch (error) { console.error("Supabase initialisation:", error); }
  } else {
    console.info("Jogos da Banda is running in preview mode. Configure js/config.js to enable Supabase authentication.");
  }
  renderAuth();
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(console.warn));
  }
}
init();
