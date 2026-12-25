/* Admin view of the positions our engine still misjudges after searching, where
 * Stockfish and Lc0 agree. One shared board; the list, the arrows and #number in the address choose. */
document.addEventListener('DOMContentLoaded',async()=>{
'use strict';
const root=document.querySelector('[data-exceptions]');if(!root)return;
const $=id=>document.getElementById('exceptions-'+id);
let list=[],at=0,fen='8/8/8/8/8/8/8/8 w - - 0 1';
const board=new ChessilBoard(root.querySelector('cg-board'),{
 state:()=>({fen,turn:fen.split(' ')[1],side:'w',moves:[],watcher:true,connected:false,finished:true}),
 submit:()=>false,cancelPremove(){}
});
const signed=value=>value>0?'+'+value.toFixed(2):value<0?'−'+Math.abs(value).toFixed(2):'0.00';
function show(index){
 if(!list[index])return;
 at=index;const item=list[at];fen=item.fen;
 board.positionTurn=fen.split(' ')[1];board.render(boardgen(fen),'',false);board.drawOverlays();
 $('number').textContent=(at+1)+' / '+list.length;
 $('turn').textContent=board.positionTurn==='w'?'White to move':'Black to move';
 $('material').textContent=item.material?(item.material>0?'White':'Black')+' +'+Math.abs(item.material):'Material level';
 for(const key of ['teacher','stockfish','engine'])$(key).textContent=signed(item[key]);
 $('previous').disabled=!at;$('next').disabled=at===list.length-1;$('status').hidden=true;
 $('list').querySelector('[aria-current]')?.removeAttribute('aria-current');
 const button=$('list').querySelectorAll('button')[at],box=$('list');button.setAttribute('aria-current','true');
 const outer=box.getBoundingClientRect(),inner=button.getBoundingClientRect();
 if(inner.top<outer.top)box.scrollTop-=outer.top-inner.top;else if(inner.bottom>outer.bottom)box.scrollTop+=inner.bottom-outer.bottom;
 window.history.replaceState(null,'','#'+(at+1));
}
const fromAddress=()=>Math.min(list.length,Math.max(1,parseInt(location.hash.slice(1),10)||1))-1;
$('previous').onclick=()=>show(at-1);$('next').onclick=()=>show(at+1);
$('copy').onclick=async()=>{
 try{await navigator.clipboard.writeText(fen);$('status').textContent='FEN copied';}
 catch{$('status').textContent=fen;}
 $('status').hidden=false;
};
window.addEventListener('hashchange',()=>show(fromAddress()));
document.addEventListener('keydown',event=>{
 if(event.defaultPrevented||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||document.querySelector('dialog[open]')||event.target.closest?.('input,textarea,select,[contenteditable]'))return;
 const step={ArrowLeft:-1,ArrowRight:1}[event.key];if(step){event.preventDefault();show(at+step);}
});
try{
 const response=await fetch('/admin/api/exceptions',{cache:'no-store',signal:AbortSignal.timeout(10000)}),data=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(data.error||'The positions could not load. Try again.');
 list=data;let kind='';
 list.forEach((item,index)=>{
  if(item.kind!==kind){const title=document.createElement('h2');title.textContent=(kind=item.kind)+'s';$('list').append(title);}
  const button=document.createElement('button');button.type='button';button.textContent=index+1;button.setAttribute('aria-label','Position '+(index+1));button.onclick=()=>show(index);$('list').append(button);
 });
 show(fromAddress());
}catch(error){$('status').textContent=error.name==='TimeoutError'?'The positions took too long to load. Try again.':error.message;$('status').hidden=false;}
});
