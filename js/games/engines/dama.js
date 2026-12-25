// Dama: standard 8x8 English/American checkers movement and capture rules.
// Cuca (red) is the human side; Eka (gold) is the computer side.
const SIZE = 8;
const inside = (r,c) => r >= 0 && r < SIZE && c >= 0 && c < SIZE;
const dirsFor = piece => piece.king ? [-1,1] : [piece.side === 'cuca' ? -1 : 1];
const diagonals = (piece) => dirsFor(piece).flatMap(dr => [-1,1].map(dc => [dr,dc]));
const cloneBoard = board => board.map(row => row.map(p => p ? {...p} : null));
function pieceAt(board,r,c){ return inside(r,c) ? board[r][c] : null; }
export function getDamaMoves(board,r,c,capturesOnly=false){
  const piece = pieceAt(board,r,c); if(!piece) return [];
  const moves=[];
  for(const [dr,dc] of diagonals(piece)){
    const nr=r+dr,nc=c+dc, target=pieceAt(board,nr,nc);
    if(!capturesOnly && inside(nr,nc) && !target) moves.push({from:{r,c},to:{r:nr,c:nc},capture:null});
    const jr=r+2*dr,jc=c+2*dc;
    if(target && target.side!==piece.side && inside(jr,jc) && !pieceAt(board,jr,jc)) moves.push({from:{r,c},to:{r:jr,c:jc},capture:{r:nr,c:nc}});
  }
  return moves;
}
export function getDamaLegalMoves(state,side=state.turn){
  const captures=[]; const regular=[];
  state.board.forEach((row,r)=>row.forEach((p,c)=>{if(p?.side===side){ for(const m of getDamaMoves(state.board,r,c)){(m.capture?captures:regular).push(m);} }}));
  if(state.forcedFrom && side===state.turn) return getDamaMoves(state.board,state.forcedFrom.r,state.forcedFrom.c,true);
  return captures.length ? captures : regular;
}
export function createDamaState(){
  const board=Array.from({length:8},()=>Array(8).fill(null)); let n=0;
  for(let r=0;r<3;r++) for(let c=0;c<8;c++) if((r+c)%2===1) board[r][c]={id:`eka-${n++}`,side:'eka',king:false};
  n=0; for(let r=5;r<8;r++) for(let c=0;c<8;c++) if((r+c)%2===1) board[r][c]={id:`cuca-${n++}`,side:'cuca',king:false};
  return {gameId:'dama',phase:'playing',board,turn:'cuca',selected:null,forcedFrom:null,captured:{cuca:[],eka:[]},lastMove:null,winner:null,moveCount:0};
}
export function applyDamaMove(state,move){
  const legal=getDamaLegalMoves(state); const valid=legal.find(m=>m.from.r===move.from.r&&m.from.c===move.from.c&&m.to.r===move.to.r&&m.to.c===move.to.c);
  if(!valid) throw new Error('Jogada inválida. Selecciona uma peça e uma casa permitida.');
  const next={...state,board:cloneBoard(state.board),captured:{cuca:[...state.captured.cuca],eka:[...state.captured.eka]},moveCount:state.moveCount+1};
  const piece=next.board[valid.from.r][valid.from.c]; next.board[valid.from.r][valid.from.c]=null; next.board[valid.to.r][valid.to.c]=piece;
  if(valid.capture){ const taken=next.board[valid.capture.r][valid.capture.c]; next.captured[piece.side].push(taken); next.board[valid.capture.r][valid.capture.c]=null; }
  if((piece.side==='cuca'&&valid.to.r===0)||(piece.side==='eka'&&valid.to.r===7)) piece.king=true;
  next.lastMove={from:valid.from,to:valid.to,capture:valid.capture};
  if(valid.capture){ const more=getDamaMoves(next.board,valid.to.r,valid.to.c,true); if(more.length){next.turn=piece.side;next.forcedFrom=valid.to;next.selected=valid.to;return next;} }
  next.turn=piece.side==='cuca'?'eka':'cuca'; next.forcedFrom=null; next.selected=null;
  const opponentPieces=next.board.flat().filter(p=>p?.side===next.turn).length;
  if(!opponentPieces||getDamaLegalMoves(next,next.turn).length===0){next.phase='finished';next.winner=piece.side;}
  return next;
}
export function chooseDamaAiMove(state){
  const moves=getDamaLegalMoves(state,'eka'); if(!moves.length)return null;
  // Prefer captures, then kinging moves; deterministic light heuristic with a little variety.
  moves.sort((a,b)=>Number(Boolean(b.capture))-Number(Boolean(a.capture)) + (Number(b.to.r===7)-Number(a.to.r===7)));
  const best=moves.filter(m=>Boolean(m.capture)===Boolean(moves[0].capture)); return best[Math.floor(Math.random()*best.length)];
}
export const damaEngine={id:'dama',rulesConfirmed:true,createInitialState:createDamaState,validateAction(state,action){return {valid:getDamaLegalMoves(state).some(m=>m.from.r===action.from.r&&m.from.c===action.from.c&&m.to.r===action.to.r&&m.to.c===action.to.c)};},applyAction:applyDamaMove,getResult(state){return {complete:state.phase==='finished',winnerId:state.winner,scores:null};}};
