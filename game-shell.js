// Shared contract for all game engines.
// Engines must be deterministic and must not trust client-submitted winners/scores.
// A production server must independently validate every action.
export function createGameSession(engine, options = {}) {
  if (!engine || typeof engine.createInitialState !== "function") {
    throw new Error("Invalid game engine contract.");
  }
  return {
    gameId: engine.id,
    state: engine.createInitialState(options),
    status: "waiting_for_rules"
  };
}
export function validateEngine(engine) {
  return Boolean(engine && typeof engine.createInitialState === "function" &&
    typeof engine.validateAction === "function" &&
    typeof engine.applyAction === "function" &&
    typeof engine.getResult === "function");
}
