/* The openings page adds an opponent to the shared board, engine and book: every
 * move of ours is answered by the engine. Going back and trying either side's moves works as usual. */
document.addEventListener('DOMContentLoaded',()=>{
'use strict';
const $=id=>document.getElementById('practice-'+id);if(!$('side'))return;
let countdown;
const turn=()=>ChessilStudy.position().split(' ')[1],ours=()=>turn()===$('side').value;
const cue=move=>{boardView.guidance=move?{from:move.slice(0,2),to:move.slice(2,4)}:null;boardView.drawOverlays();};
const cancel=()=>{countdown?.cancel();countdown=null;$('next').hidden=true;};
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
function round(){
 cancel();ChessilStudy.reset();const select=document.getElementById('analysis-perspective');
 if(select.value!==$('side').value){select.value=$('side').value;select.dispatchEvent(new Event('change'));}
 if(!ours())reply();
}
document.addEventListener('chessil:review',()=>{cancel();recommend();});
document.addEventListener('chessil:played',()=>{
 if(ChessilStudy.moves().length===$('moves').value*2){$('next').hidden=false;countdown=ChessilTiming.start($('next'),{seconds:4,format:n=>n+'s',label:$('restart').title,onFinish:round});return;}
 if(!ours())reply();
});
const hints=ChessilHintToggle([$('hint')],recommend);
$('side').onchange=$('moves').onchange=$('restart').onclick=round;$('stop').onclick=cancel;
round();
});
