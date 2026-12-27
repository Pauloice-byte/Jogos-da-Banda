// Angolan Burro — rules supplied by the project owner.
export const BURRO_SUITS = [
  { id: "ouros", name: "Ouros", symbol: "♦", color: "red" },
  { id: "espadas", name: "Espadas", symbol: "♠", color: "black" },
  { id: "copas", name: "Copas", symbol: "♥", color: "red" },
  { id: "paus", name: "Paus", symbol: "♣", color: "black" }
];
export const BURRO_RANKS = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];
const strength = Object.fromEntries(BURRO_RANKS.map((rank, index) => [rank, index + 2]));
const randomize = list => {
  const result = [...list];
  for (let i = result.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [result[i], result[j]] = [result[j], result[i]]; }
  return result;
};
export function createBurroDeck() {
  return BURRO_SUITS.flatMap(suit => BURRO_RANKS.map(rank => ({ id: `${rank}-${suit.id}`, rank, suit: suit.id, strength: strength[rank] })));
}
function nextActive(players, from) {
  for (let step = 1; step <= 4; step++) { const candidate = (from + step) % 4; if (players[candidate].active && players[candidate].hand.length > 0) return candidate; }
  return null;
}
export function createBurroState(previous = null) {
  const players = previous ? previous.players.map(player => ({ ...player, hand: [], active: player.active, finished: false })) : [
    { id: 0, name: "Tu", letters: "", active: true, hand: [], finished: false },
    { id: 1, name: "Rita", letters: "", active: true, hand: [], finished: false },
    { id: 2, name: "Paulo", letters: "", active: true, hand: [], finished: false },
    { id: 3, name: "Mário", letters: "", active: true, hand: [], finished: false }
  ];
  const activeIds = players.filter(player => player.active).map(player => player.id);
  const deck = randomize(createBurroDeck());
  deck.forEach((card, index) => players[activeIds[index % activeIds.length]].hand.push(card));
  players.forEach(player => player.hand.sort((a, b) => BURRO_SUITS.findIndex(s => s.id === a.suit) - BURRO_SUITS.findIndex(s => s.id === b.suit) || a.strength - b.strength));
  const starter = previous?.nextStarter != null && players[previous.nextStarter]?.active ? previous.nextStarter : activeIds[Math.floor(Math.random() * activeIds.length)];
  return { gameId: "burro", version: 1, phase: "playing", round: previous ? previous.round + 1 : 1, players, currentPlayer: starter, starter, table: [], trickPlayers: [], leadSuit: null, highestCard: null, nextStarter: null, lastTrickWinner: previous?.nextStarter ?? starter, lastChupa: null, lastRoundLoser: null, matchWinner: null, history: [] };
}
export function getBurroLegalCards(state, playerId) {
  const hand = state?.players?.[playerId]?.hand || [];
  if (!state?.table?.length || !state.leadSuit) return [...hand];
  return hand.filter(card => card.suit === state.leadSuit);
}
function finishRoundIfNeeded(next) {
  const playersWithCards = next.players.filter(player => player.active && player.hand.length > 0);
  if (playersWithCards.length > 1) return false;
  const loser = playersWithCards[0] || null;
  if (loser) {
    loser.letters += "BURRO"[loser.letters.length] || "";
    if (loser.letters === "BURRO") loser.active = false;
    next.lastRoundLoser = loser.id;
  }
  const survivors = next.players.filter(player => player.active);
  next.nextStarter = next.lastTrickWinner ?? next.starter;
  next.phase = survivors.length <= 1 ? "match_end" : "round_end";
  next.matchWinner = survivors.length === 1 ? survivors[0].id : null;
  return true;
}
function nextAfterPlayer(next, playerId) {
  next.currentPlayer = nextActive(next.players, playerId);
  return next;
}
function finishTurn(next, playerId) {
  if (finishRoundIfNeeded(next)) return next;
  return nextAfterPlayer(next, playerId);
}
export function playBurroCard(state, playerId, cardId) {
  if (!state || state.phase !== "playing") throw new Error("Esta ronda já terminou.");
  if (state.currentPlayer !== playerId) throw new Error("Ainda não é a tua vez.");
  const legal = getBurroLegalCards(state, playerId);
  const card = legal.find(item => item.id === cardId);
  if (!card) throw new Error(state.leadSuit ? "Tens de jogar uma carta do mesmo naipe." : "Carta inválida.");
  const next = structuredClone(state);
  const index = next.players[playerId].hand.findIndex(item => item.id === cardId);
  const [played] = next.players[playerId].hand.splice(index, 1);
  next.table.push({ player: playerId, card: played });
  next.trickPlayers.push(playerId);
  if (!next.leadSuit) next.leadSuit = played.suit;
  if (!next.highestCard || played.strength > next.highestCard.card.strength) next.highestCard = { player: playerId, card: played };
  if (finishRoundIfNeeded(next)) return next;

  // A complete sequence is made by every player who still has cards.
  // The highest card wins the sequence, its cards are discarded, and that
  // player leads the next sequence. A CHUPA interrupts the sequence.
  const eligible = next.players.filter(player => player.active && (player.hand.length > 0 || next.trickPlayers.includes(player.id))).map(player => player.id);
  if (eligible.every(id => next.trickPlayers.includes(id))) {
    const winner = next.highestCard?.player ?? playerId;
    next.nextStarter = winner;
    next.lastTrickWinner = winner;
    next.table = [];
    next.trickPlayers = [];
    next.leadSuit = null;
    next.highestCard = null;
    next.currentPlayer = next.players[winner].hand.length > 0 ? winner : nextActive(next.players, winner);
    return next;
  }
  return nextAfterPlayer(next, playerId);
}
export function chupaBurroCards(state, playerId) {
  if (!state || state.phase !== "playing" || state.currentPlayer !== playerId) throw new Error("Ainda não é a tua vez.");
  if (!state.table.length || getBurroLegalCards(state, playerId).length) throw new Error("Ainda podes seguir o naipe. Não precisas de CHUPA.");
  const next = structuredClone(state);
  const collected = next.table.map(play => play.card);
  next.players[playerId].hand.push(...collected);
  next.players[playerId].hand.sort((a, b) => BURRO_SUITS.findIndex(s => s.id === a.suit) - BURRO_SUITS.findIndex(s => s.id === b.suit) || a.strength - b.strength);
  next.lastChupa = { player: playerId, count: collected.length };
  next.table = [];
  next.trickPlayers = [];
  next.leadSuit = null;
  next.highestCard = null;
  return finishTurn(next, playerId);
}
export function chooseBurroAiAction(state, playerId) {
  const legal = getBurroLegalCards(state, playerId);
  if (!legal.length) return { type: "chupa" };
  // Vary the computer play so opponents do not fall into repetitive card cycles.
  const card = legal[Math.floor(Math.random() * legal.length)];
  return { type: "play_card", cardId: card.id };
}
export const burroEngine = {
  id: "burro", rulesConfirmed: true, createInitialState: createBurroState,
  validateAction(state, action, playerId) {
    if (state?.phase !== "playing" || state.currentPlayer !== Number(playerId)) return { valid: false, reason: "Not this player's turn." };
    if (action?.type === "chupa") return { valid: !getBurroLegalCards(state, Number(playerId)).length && state.table.length > 0, reason: "CHUPA is not available." };
    if (action?.type === "play_card" && getBurroLegalCards(state, Number(playerId)).some(card => card.id === action.cardId)) return { valid: true };
    return { valid: false, reason: "Must follow the lead suit when possible." };
  },
  applyAction(state, action, playerId) {
    const id = Number(playerId), check = this.validateAction(state, action, id);
    if (!check.valid) throw new Error(check.reason);
    return action.type === "chupa" ? chupaBurroCards(state, id) : playBurroCard(state, id, action.cardId);
  },
  getResult(state) { return { complete: state?.phase === "match_end", winnerId: state?.matchWinner ?? null }; }
};
