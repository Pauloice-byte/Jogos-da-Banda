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
  close:"Fechar",notifyMe:"Avisar quando estiver pronto",homeGreeting:"A TUA PAUSA COMEÇA AQUI",homeSubtitle:"O que vamos jogar hoje?",featureTitle:"A diversão<br>é da nossa banda.",featureText:"Clássicos, amigos e bons momentos. Tudo num só lugar.",discoverGames:"Descobrir jogos",curatedForYou:"ESCOLHIDOS PARA TI",popularGames:"Jogos em destaque",seeAll:"Ver todos",premiumStripTitle:"Mais jogo. Mais momentos.",premiumStripText:"Descobre a experiência completa por 1.000 Kz/mês.",allGamesTitle:"Os teus jogos.",allGamesText:"Escolhe um clássico e prepara a mesa.",playTitle:"Vamos jogar?",playText:"Encontra a tua próxima partida.",playComingTitle:"Estamos a preparar a mesa.",playComingText:"Os modos de jogo e as partidas online serão activados assim que os motores e as regras estiverem prontos.",browseCollection:"Explorar a colecção",playStepsTitle:"A tua próxima vitória começa aqui.",rewardsTitle:"O melhor da<br>experiência.",rewardsText:"Mais acesso, mais formas de aproveitar cada jogo.",profileTitle:"O teu espaço.",profileText:"As tuas informações e preferências.",tabHome:"Início",tabGames:"Jogos",tabPlay:"Jogar",tabRewards:"Prémios",tabProfile:"Perfil"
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
  close:"Close",notifyMe:"Notify me when ready",homeGreeting:"YOUR BREAK STARTS HERE",homeSubtitle:"What are we playing today?",featureTitle:"The fun<br>is our game.",featureText:"Classics, friends and good times. All in one place.",discoverGames:"Discover games",curatedForYou:"PICKED FOR YOU",popularGames:"Featured games",seeAll:"See all",premiumStripTitle:"More games. More moments.",premiumStripText:"Discover the full experience for 1,000 Kz/month.",allGamesTitle:"Your games.",allGamesText:"Choose a classic and get the table ready.",playTitle:"Shall we play?",playText:"Find your next match.",playComingTitle:"We're getting the table ready.",playComingText:"Game modes and online matches will be enabled once the engines and rules are ready.",browseCollection:"Explore the collection",playStepsTitle:"Your next win starts here.",rewardsTitle:"The best of<br>the experience.",rewardsText:"More access, more ways to enjoy every game.",profileTitle:"Your space.",profileText:"Your details and preferences.",tabHome:"Home",tabGames:"Games",tabPlay:"Play",tabRewards:"Rewards",tabProfile:"Profile"
 }
};
export function applyTranslations(language) {
 const dict = translations[language] || translations.pt;
 document.querySelectorAll("[data-i18n]").forEach(el => {
   const value = dict[el.dataset.i18n];
   if (value) el.innerHTML = value;
 });
}
