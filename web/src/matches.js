/* Admin view of test games between training checkpoints, replayed on the shared board and history rail. */
document.addEventListener('DOMContentLoaded',()=>{
'use strict';
const root=document.querySelector('[data-matches]');if(!root)return;
const $=id=>document.getElementById('matches-'+id);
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
// One entry per game, grouped by match; the two games of an opening follow each other, colours swapped.
let games=[];
function open(index){
 const game=games[index];
 // Build every position before touching the page: a bad line leaves the last game up.
 let fen=game.fen;const plies=game.moves.split(' ').map(move=>{
  const pieces=boardgen(fen),legal=mg(fen);if(!legal.includes(move))throw Error('The game holds an invalid move.');
  const san=gensanbase(move,pieces,fen,legal);fen=ucifen(move,fen,pieces,{}).f;return [move,fen,san+gensancheck(mg(fen),fen)];
 });
 playing(false);history.load(game.fen,plies);show(0);
 $('game').value=index;$('next').disabled=index+1>=games.length;$('status').hidden=true;
 $('result').textContent=game.white+' (White) '+score(game)+' '+game.black+' (Black)';
 $('reason').textContent=game.reason;$('moves').textContent=Math.ceil(plies.length/2)+' moves';
}
const score=game=>game.result.replaceAll('1/2','½').replace('-','–');
const failed=error=>{$('status').textContent=error.name==='TimeoutError'?'The games took too long to load. Try again.':error.message;$('status').hidden=false;};
function choose(index){try{open(index);}catch(error){failed(error);}}
async function load(){
 try{
  const response=await fetch('/admin/api/matches',{cache:'no-store',signal:AbortSignal.timeout(10000)}),data=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(data.error||'The games could not load. Try again.');
  for(const match of data.matches){
   const group=document.createElement('optgroup');group.label=match.name;
   match.games.forEach((game,i)=>group.append(new Option(match.name+' · '+(i+1)+' · '+game.white+' '+score(game)+' '+game.black,games.push(game)-1)));
   $('game').append(group);
  }
  open(0);
 }catch(error){failed(error);}
}
history.reset('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');show(0);$('next').disabled=true;
$('game').onchange=()=>choose(Number($('game').value));$('next').onclick=()=>choose(Number($('game').value)+1);load();
});
