// Pesca engine integration point.
// Exact Angolan/local rules must be confirmed and documented before implementation.
// Do not invent legal moves, scoring, turn order or win conditions.
export const pescaEngine = {
  id: "pesca",
  rulesConfirmed: false,
  createInitialState(_options = {}) {
    return { gameId: "pesca", phase: "rules_pending", version: 1, players: [], board: null, history: [] };
  },
  validateAction(_state, _action, _playerId) {
    return { valid: false, reason: "Rules have not been confirmed for Pesca." };
  },
  applyAction(_state, _action, _playerId) {
    throw new Error("Pesca rules must be implemented before actions can be applied.");
  },
  getResult(_state) {
    return { complete: false, winnerId: null, scores: null };
  }
};
