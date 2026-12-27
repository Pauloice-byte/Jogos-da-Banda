import { nanteEngine } from "./engines/nante.js";
import { suecaEngine } from "./engines/sueca.js";
import { pescaEngine } from "./engines/pesca.js";
import { damaEngine } from "./engines/dama.js";
import { burroEngine } from "./engines/burro.js";

export const games = [
 { id:"nante", name:"Nante", symbol:"✣", category:"Board game", players:"4", status:"playable", engine:nanteEngine },
 { id:"sueca", name:"Sueca", symbol:"♠", category:"Card game", players:"4", status:"playable", engine:suecaEngine },
 { id:"pesca", name:"Pesca", symbol:"♣", category:"Card game", players:"To be confirmed", status:"rules_pending", engine:pescaEngine },
 { id:"dama", name:"Dama", symbol:"◉", category:"Board game", players:"2", status:"playable", engine:damaEngine },
 { id:"burro", name:"Burro", symbol:"♣", category:"Card game", players:"4", status:"playable", engine:burroEngine },
 { id:"queimess", name:"Queimess", symbol:"♦", category:"Card game", players:"To be confirmed", status:"rules_pending", engine:null }
];
export function getGame(id) { return games.find(game => game.id === id) || null; }
