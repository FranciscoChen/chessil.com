/* Puzzle flow uses the shared rules, board, preferences and persistent buffer.
 * On training pages the shared Engine card follows the puzzle through the same
 * interface as the study board, stopped until the player starts it. */
var uci=[],a1ti=0,playerside=null,boardView,movesList;
window.gamereplay=()=>{};
window.ChessilStudy={puzzle:true,ready:false,inVariation:()=>false};
document.addEventListener('DOMContentLoaded',()=>{
'use strict';
const root=document.querySelector('#puzzle-app');if(!root)return;
const $=id=>document.getElementById('puzzle-'+id);
const {level,theme,type:fixedType}=root.dataset,types=JSON.parse(root.dataset.types),text=JSON.parse(root.dataset.copy),nextKey='chessil.puzzles.next';
let queue,current,type='',fen='8/8/8/8/8/8/4k3/6K1 w - - 0 1',side='w',index=0,busy=false,done=false,assisted=false,timer;
const message=(value='',state='')=>{$('status').textContent=value;$('status').dataset.state=state;};
const valid=p=>p&&/^[a-zA-Z0-9]{5,8}$/.test(p.id)&&typeof p.fen==='string'&&p.fen.length<128&&Array.isArray(p.moves)&&p.moves.length>=2&&p.moves.length<100&&p.moves.every(m=>/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m))&&Array.isArray(p.themes)&&p.themes.every(t=>/^[a-zA-Z][a-zA-Z0-9]{0,47}$/.test(t));
const board=boardView=new ChessilBoard(root.querySelector('cg-board'),{
 state:()=>({fen,side,turn:fen.split(' ')[1],moves:current&&!done&&!busy&&history.ply===index?mg(fen):[],connected:!!current&&!busy&&history.ply===index,finished:done,watcher:!current||history.ply!==index,autoQueen:false}),
 submit:move=>{queueMicrotask(()=>attempt(move));return true;},cancelPremove(){}
});
movesList=root.querySelector('moves-list');
const history=new ChessilHistory(root.querySelector('moves-panel'),{signal:board.abort.signal,onSelect:(ply,previous)=>{
 board.guidance=null;const move=ply<previous?history.moves[ply]?.slice(2,4)+history.moves[ply]?.slice(0,2):history.moves[ply-1]||'';
 board.render(boardgen(history.positions[ply]),move,Math.abs(ply-previous)===1);
 board.lastMove=history.moves[ply-1]||'';message();updateHint();controls();follow();
}});
history.reset(fen);
Object.assign(ChessilStudy,{play:attempt,moves:()=>history.moves.slice(0,history.ply),positions:()=>history.positions.slice(),position:()=>history.positions[history.ply]});
// The Engine card looks at the position on the board.
function follow(){uci=history.moves.slice();a1ti=history.ply;document.dispatchEvent(new CustomEvent('chessil:review'));}
function paint(move='',animate=false){board.render(boardgen(fen),move,animate);}
function cancel(){clearTimeout(timer);busy=false;board.cancel();board.acknowledge();board.guidance=null;}
function controls(){for(const id of ['hint','restart','solution'])$(id).disabled=!current||(id!=='restart'&&(busy||done||history.ply!==index));history.lock(busy);}
function apply(move){
 window.ChessilSound?.move(move,boardgen(fen));
 const san=gensanbase(move,boardgen(fen),fen,mg(fen));fen=ucifen(move,fen,boardgen(fen),{}).f;index++;
 history.push(move,fen,san);paint(move,true);follow();
}
function advance(){cancel();current=null;history.reset(fen);queue.advance();if(!current){controls();paint();}}
// While Next is on, a finished puzzle stays a moment and the next one follows.
function finished(revealed=false){
 done=true;busy=autoNext;board.guidance=null;board.drawOverlays();controls();
 message(revealed?text.shown:assisted?text.hinted:text.solved,revealed?'':'right');
 if(autoNext)timer=setTimeout(advance,revealed?2000:1000);
}
function attempt(move){
 if(!current||busy||done||history.ply!==index){board.acknowledge();return;}
 const next=ucifen(move,fen,boardgen(fen),{}).f;
 // Every checkmate wins a mate-in-one, including a different mating move.
 const alternativeMate=index===1&&current.themes.includes('mateIn1')&&incheck(next)&&mg(next).length===0;
 if(move!==current.moves[index]&&!alternativeMate){board.acknowledge();message(text.wrong,'wrong');return;}
 board.guidance=null;apply(move);
 if(index>=current.moves.length||alternativeMate){finished();return;}
 busy=true;controls();message(text.right,'right');
 timer=setTimeout(()=>{apply(current.moves[index]);busy=false;controls();if(index>=current.moves.length)finished();else updateHint();},450);
}
function start(puzzle){
 cancel();current=puzzle;done=false;assisted=false;index=0;message();
 // Validate the complete line before allowing interaction, including the setup move.
 try{let position=current.fen;for(const move of current.moves){if(!mg(position).includes(move))throw Error('Invalid line');position=ucifen(move,position,boardgen(position),{}).f;}}
 catch(_){queue.advance();current=null;if(queue.peek())start(queue.peek());return;}
 type=fixedType||Object.keys(types).find(id=>current.themes.includes(id))||'';
 if(!fixedType&&type)[$('title').textContent,$('idea').textContent='']=types[type];
 fen=current.fen;side=playerside=fen.split(' ')[1]==='w'?'b':'w';board.setOrientation(side);
 history.reset(fen);paint();busy=true;controls();
 timer=setTimeout(()=>{
  ChessilStudy.ready=true;window.ChessilAnalysis?.puzzle(side);
  apply(current.moves[0]);timer=setTimeout(()=>{busy=false;controls();updateHint();},ChessilPreferences.duration()+40);
 },180);
}
function changed(){
 if(!queue)return;
 $('reload').hidden=!queue.error;
 if(!current&&queue.peek())start(queue.peek());
 else if(!current)message(queue.loading?text.loading:queue.error?text.failed:text.none);
}
const hintsEnabled=ChessilHintToggle([$('hint')],updateHint,()=>level==='advanced');
function updateHint(){
 const move=hintsEnabled()&&current&&!done&&!busy&&history.ply===index&&current.moves[index];
 if(move)assisted=true;
 board.guidance=move?{from:move.slice(0,2),to:move.slice(2,4)}:null;
 board.drawOverlays();
}
$('restart').onclick=()=>start(current);
let autoNext=true;try{autoNext=localStorage.getItem(nextKey)!=='off';}catch(_){}
$('next').setAttribute('aria-pressed',String(autoNext));
$('next').onclick=()=>{
 autoNext=!autoNext;$('next').setAttribute('aria-pressed',String(autoNext));
 try{localStorage.setItem(nextKey,autoNext?'on':'off');}catch(_){}
 if(done&&autoNext)advance();else if(done){clearTimeout(timer);busy=false;controls();}
};
$('solution').onclick=()=>{
 if(!current||done||busy||history.ply!==index)return;cancel();busy=true;assisted=true;controls();
 const step=()=>{apply(current.moves[index]);timer=setTimeout(()=>{if(index<current.moves.length)step();else finished(true);},Math.max(650,ChessilPreferences.duration()+200));};step();
};
$('reload').onclick=()=>queue.fill();
window.addEventListener('pagehide',event=>{cancel();if(!event.persisted){queue?.destroy();board.destroy();}});
window.addEventListener('pageshow',event=>{if(event.persisted){if(current)start(current);queue?.fill();}});
paint();message(text.loading);
ChessilPreferences.ready.then(()=>{
 queue=new ChessilBuffer({key:level?'chessil.puzzles.v3.'+level:'chessil.puzzles.v1.'+theme,validate:valid,onChange:changed,
  fetchBatch:async(exclude,signal)=>{const params=new URLSearchParams({theme,exclude:exclude.join(',')});if(level)params.set('level',level);const r=await fetch('/api/training/puzzles?'+params,{signal});if(!r.ok)throw Error('Load failed');return (await r.json()).puzzles;}
 });
 changed();queue.fill();
});
},{once:true});
