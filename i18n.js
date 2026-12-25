export const translations = {
 pt:{
  navGames:"Jogos",navPremium:"Premium",navAbout:"Sobre",login:"Entrar",createAccount:"Criar conta",
  heroEyebrow:"A tradição encontra o digital",heroTitle:"A tua banda.<br><em>Os teus jogos.</em>",
  heroText:"Reúne os amigos, escolhe o teu jogo e mostra quem domina a mesa. Os jogos que conhecemos, numa nova experiência.",
  exploreGames:"Explorar jogos",playNow:"Começar agora",heroFoot:"Quatro jogos. Uma só comunidade.",
  collection:"A colecção",chooseGame:"Escolhe o teu jogo.",gamesIntro:"Quatro clássicos para começar. Mais jogos a caminho.",
  nanteDesc:"Estratégia, sorte e tradição.",suecaDesc:"Quatro jogadores. Uma equipa vencedora.",
  pescaDesc:"Um clássico de cartas com regras locais.",damaDesc:"Planeia os movimentos. Domina o tabuleiro.",
  rulesPending:"Regras em validação",viewGame:"Ver jogo",premiumTitle:"A experiência<br><em>sem limites.</em>",
  premiumText:"Mais possibilidades, mais partidas e acesso completo à colecção.",premiumFeature1:"Acesso a todos os jogos",
  premiumFeature2:"Experiência sem limite de partidas",premiumFeature3:"Funcionalidades premium quando disponíveis",
  monthlyPlan:"PLANO MENSAL",perMonth:"por mês",joinPremium:"Quero ser Premium ↗",
  paymentLater:"Pagamentos serão disponibilizados após integração e validação do fornecedor.",
  ourVision:"A nossa visão",communityTitle:"A jogar, estamos<br>mais perto.",
  communityText:"Jogos da Banda nasce para aproximar pessoas através dos jogos que fazem parte da nossa cultura. Estamos a construir uma casa digital para jogar, aprender e competir de forma segura.",
  footerNote:"Feito para jogar em comunidade.",email:"Email",password:"Palavra-passe",displayName:"Nome de jogador",
  gameEnginePending:"Motor do jogo em preparação",gameRulesNotice:"As regras locais serão confirmadas antes de activar partidas.",
  close:"Fechar",notifyMe:"Avisar quando estiver pronto"
 },
 en:{
  navGames:"Games",navPremium:"Premium",navAbout:"About",login:"Log in",createAccount:"Create account",
  heroEyebrow:"Tradition meets digital",heroTitle:"Your people.<br><em>Your games.</em>",
  heroText:"Bring your friends together, choose your game and show who rules the table. Familiar games, a fresh experience.",
  exploreGames:"Explore games",playNow:"Get started",heroFoot:"Four games. One community.",
  collection:"The collection",chooseGame:"Choose your game.",gamesIntro:"Four classics to start. More games on the way.",
  nanteDesc:"Strategy, luck and tradition.",suecaDesc:"Four players. One winning team.",
  pescaDesc:"A classic card game with local rules.",damaDesc:"Plan your moves. Own the board.",
  rulesPending:"Rules being confirmed",viewGame:"View game",premiumTitle:"The experience<br><em>without limits.</em>",
  premiumText:"More possibilities, more matches and full access to the collection.",premiumFeature1:"Access to every game",
  premiumFeature2:"Unlimited gameplay",premiumFeature3:"Premium features as they become available",
  monthlyPlan:"MONTHLY PLAN",perMonth:"per month",joinPremium:"Become Premium ↗",
  paymentLater:"Payments will be enabled after provider integration and approval.",
  ourVision:"Our vision",communityTitle:"Playing brings<br>us closer.",
  communityText:"Jogos da Banda brings people together through the games that are part of our culture. We are building a digital home to play, learn and compete safely.",
  footerNote:"Made for playing together.",email:"Email",password:"Password",displayName:"Player name",
  gameEnginePending:"Game engine in preparation",gameRulesNotice:"Local rules will be confirmed before matches are enabled.",
  close:"Close",notifyMe:"Notify me when ready"
 }
};
export function applyTranslations(language) {
 const dict = translations[language] || translations.pt;
 document.querySelectorAll("[data-i18n]").forEach(el => {
   const value = dict[el.dataset.i18n];
   if (value) el.innerHTML = value;
 });
}
