// Sueca rules confirmed by the project owner on 25 Dec 2026.
// Four players, 40 unique cards, follow suit when possible, one game point per round,
// first team to four game points wins the match.

export const SUECA_SUITS = [
  { id: "copas", name: "Copas", symbol: "♥", color: "red" },
  { id: "ouros", name: "Ouros", symbol: "♦", color: "red" },
  { id: "paus", name: "Paus", symbol: "♣", color: "black" },
  { id: "espadas", name: "Espadas", symbol: "♠", color: "black" }
];

export const SUECA_RANKS = [
  { id: "2", name: "2", value: 0, strength: 1 },
  { id: "3", name: "3", value: 0, strength: 2 },
  { id: "4", name: "4", value: 0, strength: 3 },
  { id: "5", name: "5", value: 0, strength: 4 },
  { id: "6", name: "6", value: 0, strength: 5 },
  { id: "Dama", name: "Dama", value: 2, strength: 6 },
  { id: "Jota", name: "Jota", value: 3, strength: 7 },
  { id: "Rei", name: "Rei", value: 4, strength: 8 },
  { id: "7", name: "7", value: 10, strength: 9 },
  { id: "As", name: "As", value: 11, strength: 10 }
];

const rankById = Object.fromEntries(SUECA_RANKS.map(rank => [rank.id, rank]));
const suitById = Object.fromEntries(SUECA_SUITS.map(suit => [suit.id, suit]));
const randomize = array => {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

export function createSuecaDeck() {
  const deck = SUECA_SUITS.flatMap(suit => SUECA_RANKS.map(rank => ({
    id: `${rank.id}-${suit.id}`,
    rank: rank.id,
    suit: suit.id,
    value: rank.value,
    strength: rank.strength
  })));
  // A physical Sueca pack has exactly one copy of each rank/suit combination.
  if (deck.length !== 40 || new Set(deck.map(card => card.id)).size !== 40) {
    throw new Error("Invalid Sueca deck: expected 40 unique cards.");
  }
  return deck;
}

export function createSuecaState(previous = null) {
  const dealer = previous ? (previous.dealer + 1) % 4 : 0;
  const deck = randomize(createSuecaDeck());
  const hands = [[], [], [], []];
  // Deal clockwise, beginning to the dealer's right. The dealer's last card
  // is the bottom card shown as the trunfo indicator and remains playable.
  for (let i = 0; i < 40; i++) hands[(dealer + 1 + i) % 4].push(deck[i]);
  const trunfoCard = hands[dealer][hands[dealer].length - 1];
  return {
    gameId: "sueca", version: 1, phase: "playing", round: previous ? previous.round + 1 : 1,
    dealer, hands, trunfoCard, trunfo: trunfoCard.suit,
    currentPlayer: (dealer + 1) % 4, trick: [], tricksWon: [0, 0],
    cardPoints: [0, 0], gamePoints: previous ? [...previous.gamePoints] : [0, 0],
    history: [], lastTrick: null, roundWinner: null, matchWinner: null
  };
}

export function getSuecaCardLabel(card) {
  const suit = suitById[card.suit];
  return { rank: rankById[card.rank].name, suit: suit.name, symbol: suit.symbol, color: suit.color, value: card.value };
}

export function getLegalSuecaCards(state, player) {
  const hand = state?.hands?.[player] || [];
  if (!state?.trick?.length) return [...hand];
  const leadSuit = state.trick[0].card.suit;
  const matchingSuit = hand.filter(card => card.suit === leadSuit);
  return matchingSuit.length ? matchingSuit : [...hand];
}

export function getSuecaTrickWinner(trick, trunfo) {
  if (!trick?.length) return null;
  const leadSuit = trick[0].card.suit;
  const trumps = trick.filter(play => play.card.suit === trunfo);
  const candidates = trumps.length ? trumps : trick.filter(play => play.card.suit === leadSuit);
  return candidates.reduce((best, play) => play.card.strength > best.card.strength ? play : best).player;
}

export function playSuecaCard(state, player, cardId) {
  if (!state || state.phase !== "playing") throw new Error("Esta ronda já terminou.");
  if (state.currentPlayer !== player) throw new Error("Ainda não é a tua vez.");
  const hand = state.hands[player];
  const cardIndex = hand.findIndex(card => card.id === cardId);
  if (cardIndex < 0) throw new Error("Esta carta não está na tua mão.");
  if (!getLegalSuecaCards(state, player).some(card => card.id === cardId)) throw new Error("Tens de assistir ao naipe da primeira carta, se tiveres esse naipe.");
  const next = structuredClone(state);
  const [card] = next.hands[player].splice(cardIndex, 1);
  next.trick.push({ player, card });

  if (next.trick.length < 4) {
    next.currentPlayer = (player + 1) % 4;
    return next;
  }

  const winner = getSuecaTrickWinner(next.trick, next.trunfo);
  const points = next.trick.reduce((sum, play) => sum + play.card.value, 0);
  const team = winner % 2 === 0 ? 0 : 1;
  next.cardPoints[team] += points;
  next.tricksWon[team] += 1;
  next.lastTrick = { plays: next.trick, winner, points };
  next.history.push({ winner, team, points, cards: next.trick.map(play => play.card) });
  next.trick = [];
  next.currentPlayer = winner;

  if (next.history.length === 10) {
    if (next.cardPoints[0] > next.cardPoints[1]) next.roundWinner = 0;
    else if (next.cardPoints[1] > next.cardPoints[0]) next.roundWinner = 1;
    else next.roundWinner = null;
    if (next.roundWinner !== null) next.gamePoints[next.roundWinner] += 1;
    next.matchWinner = next.gamePoints.findIndex(score => score >= 4);
    next.phase = next.matchWinner >= 0 ? "match_end" : "round_end";
  }
  return next;
}

export function chooseSuecaAiCard(state, player) {
  const hand = getLegalSuecaCards(state, player);
  const leadSuit = state.trick[0]?.card.suit;
  const currentWinner = state.trick.length ? getSuecaTrickWinner(state.trick, state.trunfo) : null;
  const winningTeam = currentWinner === null ? null : currentWinner % 2;
  const myTeam = player % 2;
  const ranked = hand.map(card => {
    const nextTrick = [...state.trick, { player, card }];
    const wins = nextTrick.length === 4 && getSuecaTrickWinner(nextTrick, state.trunfo) === player;
    const teammateAlreadyWinning = currentWinner !== null && winningTeam === myTeam;
    // AI favours shedding zero/low-value cards; it spends a high card only
    // when it can take a valuable trick or avoid gifting it to the opponents.
    const cost = card.value * 10 + card.strength;
    const tactical = wins ? -100 : (teammateAlreadyWinning ? 35 : 0);
    const trumpPenalty = card.suit === state.trunfo ? 18 : 0;
    return { card, score: cost + tactical + trumpPenalty };
  });
  ranked.sort((a, b) => a.score - b.score);
  // In the opening lead, prefer a low card from a non-trump suit.
  if (!leadSuit) ranked.sort((a, b) => (a.card.suit === state.trunfo ? 1 : 0) - (b.card.suit === state.trunfo ? 1 : 0) || a.card.value - b.card.value || a.card.strength - b.card.strength);
  return ranked[0].card.id;
}

export const suecaEngine = {
  id: "sueca",
  rulesConfirmed: true,
  createInitialState: createSuecaState,
  validateAction(state, action, playerId) {
    if (state?.phase !== "playing") return { valid: false, reason: "Round is not active." };
    if (!action || action.type !== "play_card") return { valid: false, reason: "Unknown action." };
    if (state.currentPlayer !== Number(playerId)) return { valid: false, reason: "Not this player's turn." };
    if (!state.hands[Number(playerId)]?.some(card => card.id === action.cardId)) return { valid: false, reason: "Card is not in this player's hand." };
    if (!getLegalSuecaCards(state, Number(playerId)).some(card => card.id === action.cardId)) return { valid: false, reason: "Must follow the lead suit when possible." };
    return { valid: true };
  },
  applyAction(state, action, playerId) {
    const validation = this.validateAction(state, action, playerId);
    if (!validation.valid) throw new Error(validation.reason);
    return playSuecaCard(state, Number(playerId), action.cardId);
  },
  getResult(state) {
    return { complete: state?.phase === "match_end", winnerId: state?.matchWinner ?? null, scores: state?.gamePoints ?? null };
  }
};
