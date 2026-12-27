// NANTE — rules and 23×23 board geometry ported from the original
// Pauloice-byte/Nante project. Four local players, three pieces each.
export const GRID_SIZE = 23;
export const PIECES_PER_PLAYER = 3;
export const TRACK_LENGTH = 80;
export const SAFE_CAPACITY = 2;
export const CAPTURE_BONUS = 20;
export const FINISH_STEPS = 10;
export const FINISH_ENTRY_PROGRESS = 75;
export const FINISH_COMPLETE_PROGRESS = FINISH_ENTRY_PROGRESS + FINISH_STEPS;
export const FINISH_LANE_FIRST_PROGRESS = FINISH_ENTRY_PROGRESS + 1;
export const ROMAN_NUMERALS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"];
export const SECTION_LABELS = ["FICHA", "16", "17", "18", "19", "F", "1", "2", "3", "4", "5", "6", "7", "8", "9", "F", "11", "12", "13", "14"];
export const PLAYERS = [
  { id: "blue", name: "Azul", nameEn: "Blue", start: 65, home: [3, 3] },
  { id: "green", name: "Verde", nameEn: "Green", start: 5, home: [3, 15] },
  { id: "yellow", name: "Amarelo", nameEn: "Yellow", start: 25, home: [15, 15] },
  { id: "red", name: "Vermelho", nameEn: "Red", start: 45, home: [15, 3] }
];
export const TRACK = [
  [1,11],[1,12],[2,12],[3,12],[4,12],[5,12],[6,12],[7,12],[8,12],[9,12],[10,12],[10,13],[10,14],[10,15],[10,16],[10,17],[10,18],[10,19],[10,20],[10,21],
  [11,21],[12,21],[12,20],[12,19],[12,18],[12,17],[12,16],[12,15],[12,14],[12,13],[12,12],[13,12],[14,12],[15,12],[16,12],[17,12],[18,12],[19,12],[20,12],[21,12],
  [21,11],[21,10],[20,10],[19,10],[18,10],[17,10],[16,10],[15,10],[14,10],[13,10],[12,10],[12,9],[12,8],[12,7],[12,6],[12,5],[12,4],[12,3],[12,2],[12,1],
  [11,1],[10,1],[10,2],[10,3],[10,4],[10,5],[10,6],[10,7],[10,8],[10,9],[10,10],[9,10],[8,10],[7,10],[6,10],[5,10],[4,10],[3,10],[2,10],[1,10]
];
export const SAFE_INDICES = [5,15,25,35,45,55,65,75];
export const FICHA_INDICES = [0,20,40,60];
// Each lane starts immediately to the RIGHT of that player's own entry FICHA.
// Coordinates are ordered I → IX, moving from the outer edge toward the centre.
export const FINISH_LANES = {
  blue:[[11,2],[11,3],[11,4],[11,5],[11,6],[11,7],[11,8],[11,9],[11,10]],
  green:[[2,11],[3,11],[4,11],[5,11],[6,11],[7,11],[8,11],[9,11],[10,11]],
  yellow:[[11,20],[11,19],[11,18],[11,17],[11,16],[11,15],[11,14],[11,13],[11,12]],
  red:[[20,11],[19,11],[18,11],[17,11],[16,11],[15,11],[14,11],[13,11],[12,11]]
};
export const BASE_POSITIONS = {
  blue:[[3,3],[3,5],[5,4]], green:[[3,15],[3,17],[5,16]],
  yellow:[[15,15],[15,17],[17,16]], red:[[15,3],[15,5],[17,4]]
};

const clone = state => ({...state, players:state.players.map(p=>({...p,pieces:p.pieces.map(x=>({...x}))})), dice:state.dice?[...state.dice]:null, lastDice:[...(state.lastDice||[1,1])], usedDice:[...state.usedDice], rerollPending:[...(state.rerollPending||[false,false])], doublesPending:Boolean(state.doublesPending), bonusQueue:state.bonusQueue||0, finishBonusPending:Boolean(state.finishBonusPending)});
export const getTrackIndex = (player, progress) => (player.start + progress) % TRACK_LENGTH;
export function getPiecePosition(player,piece){
  if(piece.progress<0)return null;
  if(piece.finished)return [11,11];
  if(piece.route==='finish'&&piece.progress>=FINISH_LANE_FIRST_PROGRESS){
    const laneIndex=piece.progress-FINISH_LANE_FIRST_PROGRESS;
    if(laneIndex<FINISH_LANES[player.seatId||player.id].length)return (player.finishLane||FINISH_LANES[player.seatId||player.id])[laneIndex]||null;
    return [11,11];
  }
  return TRACK[getTrackIndex(player,piece.progress)];
}
export function getPiecesOnSafeSpace(players,index){
  let count=0;
  for(const p of players)for(const piece of p.pieces)if(piece.progress>=0&&piece.progress<TRACK_LENGTH&&piece.route!=='finish'&&getTrackIndex(p,piece.progress)===index)count++;
  return count;
}
export function getLegalPieces(players,player,value){
  return player.pieces.filter(piece=>{
    if(piece.finished)return false;
    if(piece.progress<0)return value===6&&getPiecesOnSafeSpace(players,player.start)<SAFE_CAPACITY;
    if(piece.route==='finish')return piece.progress+value<=FINISH_COMPLETE_PROGRESS;
    if(piece.progress===FINISH_ENTRY_PROGRESS)return true;
    return true;
  });
}
function captureAt(players,player,piece){
  if(piece.progress<0||piece.progress>=TRACK_LENGTH||piece.route==='finish')return [];
  const destination=getTrackIndex(player,piece.progress);
  if(SAFE_INDICES.includes(destination))return [];
  const captured=[];
  for(const opponent of players){
    if(opponent.id===player.id)continue;
    for(const enemy of opponent.pieces){
      if(enemy.progress>=0&&enemy.progress<TRACK_LENGTH&&enemy.route!=='finish'&&getTrackIndex(opponent,enemy.progress)===destination){
        enemy.progress=-1;enemy.finished=false;captured.push({playerId:opponent.id,pieceId:enemy.id});
      }
    }
  }
  return captured;
}
export function executeNanteMovement(players,player,piece,value,route="circuit"){
  const result={moved:false,captured:[],blocked:false};
  if(!piece||piece.finished||value<=0){result.blocked=true;return result;}
  if(piece.progress<0){
    if(value!==6||getPiecesOnSafeSpace(players,player.start)>=SAFE_CAPACITY){result.blocked=true;return result;}
    piece.progress=0;result.moved=true;return result;
  }
  if(piece.route==='finish'){
    const next=piece.progress+value;
    if(next>FINISH_COMPLETE_PROGRESS){result.blocked=true;return result;}
    piece.progress=next;piece.finished=next===FINISH_COMPLETE_PROGRESS;result.moved=true;return result;
  }
  const total=piece.progress+value;
  if(route==='finish'){
    // The branch is offered one square before the large FICHA: rolls that
    // pass the 16 circuit square enter the player's own lane at I.
    if(piece.progress===FINISH_ENTRY_PROGRESS-1&&total>FINISH_ENTRY_PROGRESS+1){
      piece.route='finish';piece.progress=FINISH_LANE_FIRST_PROGRESS;piece.finished=false;result.moved=true;return result;
    }
    if(piece.progress!==FINISH_ENTRY_PROGRESS||total>FINISH_COMPLETE_PROGRESS){result.blocked=true;return result;}
    piece.route='finish';piece.progress=total;piece.finished=total===FINISH_COMPLETE_PROGRESS;result.moved=true;return result;
  }
  const destination=(player.start+(total%TRACK_LENGTH))%TRACK_LENGTH;
  if(SAFE_INDICES.includes(destination)&&getPiecesOnSafeSpace(players,destination)>=SAFE_CAPACITY){result.blocked=true;return result;}
  piece.progress=total%TRACK_LENGTH;result.moved=true;result.captured=captureAt(players,player,piece);return result;
}
export function createNanteState(){
  return {gameId:"nante",version:1,phase:"playing",players:PLAYERS.map(p=>({...p,seatId:p.id,finishLane:FINISH_LANES[p.id],firstSixUsed:false,pieces:Array.from({length:PIECES_PER_PLAYER},(_,id)=>({id,progress:-1,finished:false,route:'circuit'}))})),currentPlayerIndex:0,dice:null,lastDice:[1,1],usedDice:[false,false],rerollPending:[false,false],doublesPending:false,bonusQueue:0,pendingBonus:false,finishBonusPending:false,winnerId:null,message:"O primeiro seis de cada jogador coloca duas peças em jogo.",lastAction:null};
}
function currentPlayer(state){return state.players[state.currentPlayerIndex];}
function nextTurn(state){state.dice=null;state.usedDice=[false,false];state.rerollPending=[false,false];state.doublesPending=false;state.currentPlayerIndex=(state.currentPlayerIndex+1)%state.players.length;state.message=`É a vez de ${currentPlayer(state).name}.`;}
function armDoublesReroll(state){if(state.doublesPending&&state.usedDice.every(Boolean)){state.rerollPending=[true,true];state.doublesPending=false;state.message="Números iguais! Lança novamente os dois dados.";}}
function finishPendingTurn(state){state.pendingBonus=false;armDoublesReroll(state);if(currentPlayer(state).pieces.every(p=>p.finished)){state.phase="finished";state.winnerId=currentPlayer(state).id;state.message=`${currentPlayer(state).name} venceu!`;return;}if(state.usedDice.every(Boolean)&&!state.rerollPending?.some(Boolean))nextTurn(state);}
function validateRoute(player,piece,value,route){
  if(route!=='finish')return;
  if(piece.route==='finish'){
    if(piece.progress+value>FINISH_COMPLETE_PROGRESS)throw new Error('O resultado ultrapassa a casa X.');
    return;
  }
  if(piece.progress===FINISH_ENTRY_PROGRESS-1&&piece.progress+value>FINISH_ENTRY_PROGRESS+1)return;
  if(piece.progress!==FINISH_ENTRY_PROGRESS)throw new Error('Só podes entrar no percurso final junto à FICHA grande.');
  if(piece.progress+value>FINISH_COMPLETE_PROGRESS)throw new Error('O resultado ultrapassa a casa X.');
}
export function rollNanteDice(state,values){
  if(state.phase!=="playing"||state.dice||state.pendingBonus||state.finishBonusPending)throw new Error("Não podes lançar os dados agora.");
  if(!Array.isArray(values)||values.length!==2||values.some(v=>!Number.isInteger(v)||v<1||v>6))throw new Error("Resultado dos dados inválido.");
  const next=clone(state);next.dice=[...values];next.lastDice=[...values];next.usedDice=[false,false];
  const player=currentPlayer(next);
  next.doublesPending=values[0]===values[1];
  if(!player.firstSixUsed&&values.includes(6)){
    player.firstSixUsed=true;
    const pieces=player.pieces.filter(p=>p.progress<0&&!p.finished).slice(0,2);
    pieces.forEach(piece=>executeNanteMovement(next.players,player,piece,6));
    values.forEach((value,index)=>{if(value===6){next.usedDice[index]=true;next.rerollPending[index]=true;}});
    if(values[0]===6&&values[1]===6)next.doublesPending=false;
    next.message="Primeiro seis! Duas peças entram em jogo. Lança novamente o dado que mostrou seis.";
    if(next.usedDice.every(Boolean)&&!next.rerollPending.some(Boolean))nextTurn(next);
  }else next.message=`Dados: ${values[0]} e ${values[1]}.`;
  next.lastAction="roll";return next;
}
function armFinishBonus(state,player,winningPiece){
  if(winningPiece.finished&&player.pieces.some(p=>p.id!==winningPiece.id&&p.progress>=0&&!p.finished)){
    state.finishBonusPending=true;
    state.message=`${player.name} chegou à casa X! Escolhe outra peça para avançar 10 casas.`;
  }
}
export function applyNanteFinishBonus(state,pieceId){
  if(!state.finishBonusPending)throw new Error('Não existe bónus de 10 casas pendente.');
  const next=clone(state),player=currentPlayer(next),piece=player.pieces.find(p=>p.id===pieceId);
  if(!piece||piece.finished||piece.progress<0)throw new Error('Escolhe outra peça que já esteja no percurso.');
  const result=executeNanteMovement(next.players,player,piece,10,'circuit');
  if(!result.moved)throw new Error('Esta peça não pode avançar 10 casas sem ultrapassar o percurso final.');
  next.finishBonusPending=false;
  if(result.captured.length){next.bonusQueue+=result.captured.length;next.pendingBonus=true;next.message=`Bónus de 10 casas! Captura: escolhe uma peça para o bónus adicional de 20.`;}
  else next.message='Bónus de 10 casas aplicado.';
  if(!next.pendingBonus){if(player.pieces.every(p=>p.finished)){next.phase='finished';next.winnerId=player.id;next.message=`${player.name} venceu!`;}else if(next.usedDice.every(Boolean)&&!next.rerollPending.some(Boolean))nextTurn(next);}
  next.lastAction='finish-bonus';return next;
}
export function useNanteDie(state,index,pieceId,route="circuit"){
  if(!state.dice||state.usedDice[index]||state.phase!=="playing"||state.pendingBonus||state.finishBonusPending)throw new Error("Este dado não está disponível.");
  const next=clone(state),player=currentPlayer(next),piece=player.pieces.find(p=>p.id===pieceId),value=next.dice[index];
  if(!piece||!getLegalPieces(next.players,player,value).some(p=>p.id===pieceId))throw new Error("Esta peça não pode usar esse dado.");
  validateRoute(player,piece,value,route);
  const result=executeNanteMovement(next.players,player,piece,value,route);
  if(!result.moved)throw new Error("Movimento inválido ou bloqueado.");
  next.usedDice[index]=true;if(value===6&&!next.doublesPending)next.rerollPending[index]=true;armDoublesReroll(next);next.lastAction="move";
  if(result.captured.length){next.bonusQueue+=result.captured.length;next.pendingBonus=true;next.message=`Captura! ${result.captured.length} peça(s). Escolhe uma peça para o bónus de 20.`;}
  else next.message=piece.finished?"Peça chegou à casa X!":"Movimento realizado.";
  if(piece.finished&&player.pieces.some(p=>p.id!==piece.id&&p.progress>=0&&!p.finished))armFinishBonus(next,player,piece);
  if(!next.pendingBonus&&!next.finishBonusPending){if(player.pieces.every(p=>p.finished)){next.phase="finished";next.winnerId=player.id;next.message=`${player.name} venceu!`;}else if(next.usedDice.every(Boolean)&&!next.rerollPending.some(Boolean))nextTurn(next);}
  return next;
}
export function combineNanteDice(state,pieceId,route="circuit"){
  if(!state.dice||state.usedDice.some(Boolean)||state.phase!=="playing"||state.pendingBonus||state.finishBonusPending)throw new Error("Não podes juntar os dados agora.");
  const next=clone(state),player=currentPlayer(next),piece=player.pieces.find(p=>p.id===pieceId),value=next.dice[0]+next.dice[1];
  if(!piece||piece.progress<0||!getLegalPieces(next.players,player,value).some(p=>p.id===pieceId))throw new Error("Escolhe uma peça em jogo que possa avançar a soma dos dados.");
  validateRoute(player,piece,value,route);
  const result=executeNanteMovement(next.players,player,piece,value,route);
  if(!result.moved)throw new Error("Movimento inválido ou bloqueado.");
  next.usedDice=[true,true];next.dice.forEach((die,index)=>{if(die===6&&!next.doublesPending)next.rerollPending[index]=true;});armDoublesReroll(next);next.lastAction="combine";
  if(result.captured.length){next.bonusQueue+=result.captured.length;next.pendingBonus=true;next.message=`Captura! ${result.captured.length} peça(s). Escolhe uma peça para o bónus de 20.`;}
  else next.message=piece.finished?"Peça chegou à casa X!":"Movimento realizado.";
  if(piece.finished&&player.pieces.some(p=>p.id!==piece.id&&p.progress>=0&&!p.finished))armFinishBonus(next,player,piece);
  if(!next.pendingBonus&&!next.finishBonusPending){if(player.pieces.every(p=>p.finished)){next.phase="finished";next.winnerId=player.id;next.message=`${player.name} venceu!`;}else if(next.usedDice.every(Boolean)&&!next.rerollPending.some(Boolean))nextTurn(next);}
  return next;
}
export function passNanteDie(state,index){
  if(!state.dice||state.usedDice[index]||state.pendingBonus)throw new Error("Este dado não está disponível.");
  const next=clone(state);next.usedDice[index]=true;if(next.dice[index]===6&&!next.doublesPending)next.rerollPending[index]=true;armDoublesReroll(next);next.message="Não existe movimento possível com este dado.";if(next.usedDice.every(Boolean)&&!next.rerollPending.some(Boolean))nextTurn(next);return next;
}
export function rerollNanteDice(state,indices,values){
  if(!state.dice||!Array.isArray(indices)||!indices.length||!Array.isArray(values)||values.length!==2)throw new Error("Não existe dado para lançar novamente.");
  const next=clone(state);
  for(const index of indices){
    if(![0,1].includes(index)||!next.rerollPending[index])throw new Error("Este dado não tem lançamento extra.");
    const value=values[index];if(!Number.isInteger(value)||value<1||value>6)throw new Error("Resultado do dado inválido.");
    next.dice[index]=value;next.lastDice[index]=value;next.usedDice[index]=false;next.rerollPending[index]=false;
  }
  next.doublesPending=next.dice[0]===next.dice[1];
  next.message="Dado lançado novamente.";next.lastAction="reroll";
  if(next.usedDice.every(Boolean)&&!next.rerollPending.some(Boolean))nextTurn(next);
  return next;
}
export function applyNanteBonus(state,pieceId){
  if(!state.pendingBonus||state.bonusQueue<=0)throw new Error("Não existe bónus pendente.");
  const next=clone(state),player=currentPlayer(next),piece=player.pieces.find(p=>p.id===pieceId);
  if(!piece||piece.progress<0||piece.progress>=TRACK_LENGTH||piece.route==='finish'||piece.finished)throw new Error("Escolhe uma peça que esteja no percurso principal.");
  const result=executeNanteMovement(next.players,player,piece,CAPTURE_BONUS,"circuit");
  if(!result.moved)throw new Error("Não foi possível aplicar o bónus nesta peça.");
  next.bonusQueue--;if(result.captured.length)next.bonusQueue+=result.captured.length;
  if(next.bonusQueue>0)next.message="Nova captura! Ganhas outro bónus de 20.";
  else{next.message="Bónus de 20 aplicado.";finishPendingTurn(next);}
  next.lastAction="bonus";return next;
}
export function getNanteLegalPieces(state,value){return getLegalPieces(state.players,currentPlayer(state),value);}
export function getNanteCurrentPlayer(state){return currentPlayer(state);}
export function getNanteResult(state){return {complete:state.phase==="finished",winnerId:state.winnerId,scores:state.players.map(p=>({playerId:p.id,finished:p.pieces.filter(x=>x.finished).length}))};}
export const nanteEngine={
  id:"nante",rulesConfirmed:true,createInitialState:createNanteState,
  validateAction(state,action){try{if(action.type==="roll")rollNanteDice(state,action.values);else if(action.type==="move")useNanteDie(state,action.dieIndex,action.pieceId,action.route);else if(action.type==="combine")combineNanteDice(state,action.pieceId,action.route);else if(action.type==="pass")passNanteDie(state,action.dieIndex);else if(action.type==="reroll")rerollNanteDice(state,action.indices,action.values);else if(action.type==="bonus")applyNanteBonus(state,action.pieceId);else if(action.type==="finish-bonus")applyNanteFinishBonus(state,action.pieceId);else return {valid:false,reason:"Unknown action."};return {valid:true};}catch(error){return {valid:false,reason:error.message};}},
  applyAction(state,action){if(action.type==="roll")return rollNanteDice(state,action.values);if(action.type==="move")return useNanteDie(state,action.dieIndex,action.pieceId,action.route);if(action.type==="combine")return combineNanteDice(state,action.pieceId,action.route);if(action.type==="pass")return passNanteDie(state,action.dieIndex);if(action.type==="reroll")return rerollNanteDice(state,action.indices,action.values);if(action.type==="bonus")return applyNanteBonus(state,action.pieceId);if(action.type==="finish-bonus")return applyNanteFinishBonus(state,action.pieceId);throw new Error("Acção Nante desconhecida.");},
  getResult:getNanteResult
};
