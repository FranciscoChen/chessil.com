/* Admin view of the latest finished selfplay training game. The learner's games
 * carry no clocks or players; the shared board and history rail replay the moves. */
document.addEventListener('DOMContentLoaded',()=>{
'use strict';
const root=document.querySelector('[data-selfplay]');if(!root)return;
const $=id=>document.getElementById('selfplay-'+id);
const board=new ChessilBoard(root.querySelector('cg-board'),{
 state:()=>({fen:history.positions[history.ply],turn:history.positions[history.ply].split(' ')[1],side:'w',moves:[],watcher:true,connected:false,finished:true}),
 submit:()=>false,cancelPremove(){}
});
const history=new ChessilHistory(root.querySelector('moves-panel'),{signal:board.abort.signal,onSelect:(ply,previous)=>show(ply,previous)});
function show(ply,previous=ply){
 const back=history.moves[ply],move=ply<previous&&back?back.slice(2,4)+back.slice(0,2):history.moves[ply-1]||'';
 board.positionTurn=history.positions[ply].split(' ')[1];
 board.render(boardgen(history.positions[ply]),move,Math.abs(ply-previous)===1);
 board.lastMove=history.moves[ply-1]||'';board.drawOverlays();
}
// Playing: a move every `speed` ms from the current one (from the start again at the end), until stopped or over.
let timer=null;
function playing(on){
 clearInterval(timer);timer=on?setInterval(step,Number($('speed').value)):null;
 const label=on?'Stop':'Play',button=$('play');button.setAttribute('aria-label',label);button.title=label;
 button.querySelector('path').setAttribute('d',on?'M7 7h10v10H7z':'M7 5l12 7-12 7z');
}
function step(){if(history.ply<history.moves.length)history.select(history.ply+1);if(history.ply>=history.moves.length)playing(false);}
$('play').onclick=()=>{if(timer)return playing(false);if(!history.moves.length)return;if(history.ply>=history.moves.length)history.select(0);playing(true);};
$('speed').onchange=()=>{if(timer)playing(true);};
const age=ms=>ms<60000?Math.max(0,Math.round(ms/1000))+' s ago':ms<3600000?Math.round(ms/60000)+' min ago':new Date(Date.now()-ms).toLocaleString();
let request=0;
async function load(){
 const current=++request;$('next').disabled=true;
 try{
  const response=await fetch('/admin/api/selfplay',{cache:'no-store',signal:AbortSignal.timeout(10000)}),data=await response.json().catch(()=>({}));
  if(current!==request)return;
  if(!response.ok)throw Error(data.error||'The game could not load. Try again.');
  // Build every position before touching the page: a bad line leaves the last game up.
  let fen=data.fen;const plies=data.moves.map(move=>{
   const pieces=boardgen(fen),legal=mg(fen);if(!legal.includes(move))throw Error('The game holds an invalid move.');
   const san=gensanbase(move,pieces,fen,legal);fen=ucifen(move,fen,pieces,{}).f;return [move,fen,san+gensancheck(mg(fen),fen)];
  });
  playing(false);history.load(data.fen,plies);show(0);
  $('result').textContent=data.result.replaceAll('1/2','½').replace('-','–');
  $('reason').textContent=data.reason;$('moves').textContent=Math.ceil(plies.length/2)+' moves';
  $('age').textContent=age(data.age);$('age').title=new Date(Date.now()-data.age).toLocaleString();
  $('status').hidden=true;
 }catch(error){if(current===request){$('status').textContent=error.name==='TimeoutError'?'The game took too long to load. Try again.':error.message;$('status').hidden=false;}}
 finally{if(current===request)$('next').disabled=false;}
}
history.reset('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');show(0);
$('next').onclick=load;load();
});
