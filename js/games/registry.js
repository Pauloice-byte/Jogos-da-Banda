import { nanteEngine } from "./engines/nante.js";
import { suecaEngine } from "./engines/sueca.js";
import { pescaEngine } from "./engines/pesca.js";
import { damaEngine } from "./engines/dama.js";

export const games = [
 { id:"nante", name:"Nante", symbol:"✣", category:"Board game", players:"To be confirmed", status:"rules_pending", engine:nanteEngine },
 { id:"sueca", name:"Sueca", symbol:"♠", category:"Card game", players:"4", status:"rules_pending", engine:suecaEngine },
 { id:"pesca", name:"Pesca", symbol:"♣", category:"Card game", players:"To be confirmed", status:"rules_pending", engine:pescaEngine },
 { id:"dama", name:"Dama", symbol:"◉", category:"Board game", players:"2", status:"rules_pending", engine:damaEngine }
];
export function getGame(id) { return games.find(game => game.id === id) || null; }
