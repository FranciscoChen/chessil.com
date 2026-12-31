/* The openings page adds an opponent to the shared board, engine and book: every
 * move of ours is answered by the engine, and rounds repeat. Going back and trying either side's moves works as usual. */
document.addEventListener('DOMContentLoaded',()=>{
'use strict';
const $=id=>document.getElementById('practice-'+id),practice=document.querySelector('.study-practice');if(!practice)return;
const {side,move:opening}=practice.dataset;
const turn=()=>ChessilStudy.position().split(' ')[1],ours=()=>turn()===side;
const cue=move=>{boardView.guidance=move?{from:move.slice(0,2),to:move.slice(2,4)}:null;boardView.drawOverlays();};
// The first choice of the BT4 book, and the engine's move once the book ends.
async function recommend(){
 cue();if(!hints()||!ours()||!mg(ChessilStudy.position()).length)return;
 const fen=ChessilStudy.position(),moves=ChessilStudy.moves();
 try{const move=await ChessilAnalysis.bookMove(fen,moves.length)||(fen===ChessilStudy.position()&&await ChessilAnalysis.bestMove(fen,moves));if(fen===ChessilStudy.position()&&hints())cue(move);}catch(_){}
}
async function reply(){
 const fen=ChessilStudy.position();if(!mg(fen).length)return;
 try{const move=await ChessilAnalysis.bestMove(fen,ChessilStudy.moves());if(fen===ChessilStudy.position()&&!ours())ChessilStudy.play(move);}
 catch(error){if(fen===ChessilStudy.position())ChessilStudy.status(error.message);}
}
// Every round starts with the opening's first move already on the board.
function round(){
 const select=document.getElementById('analysis-perspective');
 if(select.value!==side){select.value=side;select.dispatchEvent(new Event('change'));}
 ChessilStudy.reset();ChessilStudy.play(opening);
}
document.addEventListener('chessil:review',recommend);
// Our last move ends the round at once: nobody can play on past the limit.
document.addEventListener('chessil:played',()=>{
 if(ChessilStudy.moves().length>=$('moves').value*2-(side==='w'?1:0))round();
 else if(!ours())reply();
});
const hints=ChessilHintToggle([$('hint')],recommend,()=>practice.dataset.level!=='0');
$('moves').onchange=$('restart').onclick=round;
round();
});
