/* Local study tree and immutable played-game source. The native board owns input. */
var uci=[],a1ti=0,playerside=null,boardView,movesList;
(()=>{
'use strict';
const initial='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',sourceGame=new URLSearchParams(location.search).get('game');
let tree,line=[],current,original=[],originalMoves=[],originalPositions=[],renderedRevision=-1;
const $=id=>document.getElementById('study-'+id);
function status(message=''){for(const id of ['load-status','tree-error'])if($(id)){$(id).hidden=!message;$(id).textContent=message;}}
function reset(ready=true){ChessilStudy.ready=ready;tree=new ChessilVariationTree(initial);current=tree.root;line=[current];original=[];originalMoves=[];originalPositions=[];uci=[];a1ti=0;renderHistory();gamereplay(0);}
function choose(node,animate=true){const next=tree.continuation(node),pathChanged=next.length!==line.length||next.some((item,i)=>item!==line[i]);line=next;uci=line.slice(1).map(item=>item.move);if(renderedRevision!==tree.revision||pathChanged)renderHistory();gamereplay(node.ply,animate);}
function play(move){if(!ChessilStudy.ready){boardView.acknowledge();return false;}try{const pieces=boardgen(current.fen);choose(tree.add(current,move));window.ChessilSound?.move(move,pieces);status();document.dispatchEvent(new CustomEvent('chessil:played'));return true;}catch(error){boardView.acknowledge();status(error.message);return false;}}
function icon(action,label,path,node){const button=document.createElement('button');button.type='button';button.className='variation-control';button.dataset.branchAction=action;button.dataset.node=node.id;button.setAttribute('aria-label',label);button.title=label;button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>';return button;}
function renderHistory(){
 renderedRevision=tree.revision;movesList.replaceChildren();document.getElementById('moves-empty').hidden=tree.nodes.size>1;
 function entry(node,container,main){const turn=node.parent.fen.split(' ');if(turn[1]==='w'||node.parent===tree.root||!container.childElementCount){const number=document.createElement('move-number');number.textContent=turn[5]+(turn[1]==='w'?'.':'...');container.append(number);}const entry=document.createElement('move-entry');entry.textContent=node.san;entry.style.gridColumn=turn[1]==='w'?'2':'3';entry.dataset.node=node.id;entry.dataset.ply=node.ply;if(sourceGame?original.includes(node):main)entry.setAttribute('ply',node.ply);entry.tabIndex=0;entry.setAttribute('role','button');if(node.children.length>1||node.parent===tree.root&&tree.root.children.length>1){const cue=document.createElement('button');cue.type='button';cue.className='history-branch-cue';cue.dataset.branchPoint=node.children.length>1?node.id:tree.root.id;cue.textContent='(…)';cue.setAttribute('aria-label',node.children.length>1?'Variations after '+node.san:'Starting-position variations');cue.title=cue.getAttribute('aria-label');entry.append(cue);}container.append(entry);}
 function chain(parent,container,main){
  while(parent.children.length){const first=parent.children[0];entry(first,container,main);
   for(const branch of parent.children.slice(1)){
    const group=document.createElement('div');group.className='history-variation';group.dataset.branch=branch.id;const parentFen=branch.parent.fen.split(' ');group.dataset.branchLabel=parentFen[5]+(parentFen[1]==='w'?'. ':'... ')+branch.san;group.setAttribute('role','group');group.setAttribute('aria-label','Variation '+group.dataset.branchLabel);
    const left=document.createElement('span'),right=document.createElement('span');left.className=right.className='variation-bracket';left.textContent='(';right.textContent=')';
    const row=document.createElement('span');row.className='variation-toolbar';row.append(icon('select','Open variation','M8 5l11 7-11 7z',branch),icon('promote','Promote to main line','M12 20V4m-6 6 6-6 6 6',branch),icon('earlier','Move variation earlier','m6 14 6-6 6 6',branch),icon('later','Move variation later','m6 10 6 6 6-6',branch),icon('delete','Delete variation and its continuations','M5 6h14M9 6V3h6v3M7 6l1 15h8l1-15M10 10v7m4-7v7',branch));
    const content=document.createElement('span');content.className='variation-moves';entry(branch,content,false);chain(branch,content,false);group.append(left,content,right,row);container.append(group);
   }
   parent=first;
  }
 }
 const full=$('tree-content');full.replaceChildren();chain(tree.root,full,true);for(const node of line.slice(1))entry(node,movesList,true);
}
window.gamereplay=(ply,animate=false,notify=true)=>{const previous=current;a1ti=Math.max(0,Math.min(uci.length,ply));current=line[a1ti];const adjacent=previous?.parent===current||current.parent===previous,move=previous?.parent===current?previous.move.slice(2,4)+previous.move.slice(0,2):current.move||'';boardView.positionTurn=current.fen.split(' ')[1];boardView.render(boardgen(current.fen),move,animate&&adjacent);boardView.lastMove=current.move||'';boardView.drawOverlays();
 for(const node of $('tree-content').querySelectorAll('move-entry'))node.classList.toggle('a1t',Number(node.dataset.node)===current.id);
 movesList.querySelectorAll('.a1t').forEach(el=>{el.classList.remove('a1t');el.removeAttribute('aria-current');});const entry=movesList.querySelector(`move-entry[data-node="${current.id}"]`);if(entry){entry.classList.add('a1t');entry.setAttribute('aria-current','step');window.ChessilHistoryFocus?.(movesList,entry);}
 for(const id of ['rw','sb','fw','ff'])document.getElementById(id).disabled=['rw','sb'].includes(id)?a1ti===0:a1ti===uci.length;
 if(notify)document.dispatchEvent(new CustomEvent('chessil:review',{detail:{fen:current.fen,variation:!!sourceGame&&original[a1ti]!==current}}));};
window.ChessilStudy={play,reset,status,ready:false,moves:()=>uci.slice(0,a1ti),positions:()=>line.map(node=>node.fen),position:()=>current.fen,source:()=>({moves:originalMoves.slice(),positions:originalPositions.slice()}),inVariation:()=>!!sourceGame&&original[a1ti]!==current,selectOriginal(ply){
 if(!original.length){gamereplay(ply,true);return true;}const existing=new Set(tree.nodes.keys());
 try{if(original.some(node=>!tree.nodes.has(node.id))){let node=tree.root;const restored=[node];for(const move of originalMoves){node=tree.add(node,move);restored.push(node);}original=restored;}choose(original[Math.max(0,Math.min(original.length-1,ply))]);return true;}
 catch(error){for(const node of [...tree.nodes.values()])if(!existing.has(node.id)&&existing.has(node.parent?.id))tree.remove(node);status(error.message);return false;}
},limits:()=>({...tree.limits}),branches:()=>tree.nodes.size-1};
async function loadGame(){status('Loading game…');try{if(!/^[a-zA-Z0-9]{9}$/.test(sourceGame))throw Error('Invalid game link.');const request=async path=>{const response=await fetch(path,{method:'POST',body:sourceGame,signal:AbortSignal.timeout(15000)});if(!response.ok)throw Error('Game could not be loaded.');return response.json();};const info=await request('/gameinfo');if(!(info.state>=1&&info.state<=8))throw Error('Analysis is available after this game finishes.');const saved=await request('/gamestate'),recorded=String(saved.m||'').trim().split(/\s+/).filter(Boolean);let node=tree.root;original=[node];for(const move of recorded){node=tree.add(node,move);original.push(node);}originalMoves=recorded;originalPositions=original.map(node=>node.fen);playerside=['w','b'].includes(info.side)?info.side:null;ChessilStudy.ready=true;choose(node,false);status();document.dispatchEvent(new CustomEvent('chessil:study-loaded'));}catch(error){status(error.message);}}
document.addEventListener('DOMContentLoaded',()=>{const host=document.querySelector('[data-analysis-board]');if(!host)return;movesList=host.querySelector('moves-list');current={fen:initial};host.querySelector('[data-game-field="state"]').textContent='';boardView=new ChessilBoard(host.querySelector('cg-board'),{state:()=>({fen:current.fen,moves:ChessilStudy.ready?mg(current.fen):[],turn:current.fen.split(' ')[1],side:current.fen.split(' ')[1],connected:ChessilStudy.ready,finished:false,watcher:false}),submit:move=>{queueMicrotask(()=>play(move));return true;},cancelPremove(){}});
 function openVariations(node=current){if(!$('tree-dialog').open)$('tree-dialog').showModal();const selected=$('tree-content').querySelector(`move-entry[data-node="${node.id}"]`)||$('tree-content').querySelector('move-entry');selected?.focus({preventScroll:true});selected?.scrollIntoView({block:'center'});}
 const navigate=event=>{const cue=event.target.closest('[data-branch-point]');if(cue){event.preventDefault();openVariations(tree.nodes.get(Number(cue.dataset.branchPoint))||tree.root);return;}const action=event.target.closest('[data-branch-action]');if(action){const node=tree.nodes.get(Number(action.dataset.node));if(!node)return;try{if(action.dataset.branchAction==='select'){choose(node);$('tree-dialog').close();}else{const selected=current;if(action.dataset.branchAction==='delete'){const parent=node.parent;tree.remove(node);choose(tree.nodes.has(selected.id)?selected:parent,false);}else{const index=node.parent.children.indexOf(node);tree.reorder(node,action.dataset.branchAction==='promote'?0:Math.max(1,index+(action.dataset.branchAction==='earlier'?-1:1)));choose(selected,false);}}status();}catch(error){status(error.message);}return;}const entry=event.target.closest('move-entry[data-node]');if(entry){const node=tree.nodes.get(Number(entry.dataset.node));if(line.includes(node))gamereplay(node.ply,true);else choose(node);$('tree-dialog').close();return;}const button=event.target.closest('button'),plies={rw:0,sb:a1ti-1,fw:a1ti+1,ff:uci.length};if(button&&Object.hasOwn(plies,button.id))gamereplay(plies[button.id],true);};host.querySelector('moves-panel').addEventListener('click',navigate);$('tree-dialog').addEventListener('click',navigate);
 const activate=event=>{if((event.key==='Enter'||event.key===' ')&&event.target.matches('move-entry[data-node]')){event.preventDefault();event.target.click();}};movesList.addEventListener('keydown',activate);$('tree-content').addEventListener('keydown',activate);
 document.addEventListener('keydown',event=>{if(event.defaultPrevented||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||document.querySelector('dialog[open]')||event.target.closest?.('input,textarea,select,[contenteditable]'))return;const plies={ArrowLeft:a1ti-1,ArrowRight:a1ti+1,ArrowUp:0,ArrowDown:uci.length,Home:0,End:uci.length};if(Object.hasOwn(plies,event.key)){event.preventDefault();gamereplay(plies[event.key],true);}});
 const unbindHistory=ChessilHistoryGestures.bind(movesList,{open(){openVariations();}});$('tree-close').onclick=()=>$('tree-dialog').close();const layout=matchMedia('(max-width:900px)');layout.addEventListener('change',()=>{renderHistory();gamereplay(a1ti,false,false);document.dispatchEvent(new CustomEvent('chessil:history-rendered'));});
 const file=$('pgn-file'), fileStatus=$('pgn-status');
 if(file){
 $('import').hidden=!!sourceGame;
 $('import').onclick=()=>file.click();
 file.onchange=async()=>{
  const selected=file.files[0];file.value='';
  if(!selected)return;
  try {
   if(selected.size>ChessilStudyPgn.maxBytes)throw Error('PGN is larger than 512 KB.');
   const imported=ChessilStudyPgn.parse(await selected.text());
   tree=imported;renderedRevision=-1;
   choose(tree.continuation(tree.root).at(-1),false);
   fileStatus.textContent={en:'PGN imported',es:'PGN importado',zh:'已导入 PGN'}[document.documentElement.lang]||'PGN imported';
  }catch(error){fileStatus.textContent=error.message;}
 };
 $('export').onclick=()=>{
  if(!ChessilStudy.ready)return;
  const url=URL.createObjectURL(new Blob([ChessilStudyPgn.serialize(tree)],{type:'application/x-chess-pgn'}));
  const link=document.createElement('a');link.href=url;link.download='chessil-analysis.pgn';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 }
 reset(!sourceGame);if(sourceGame)loadGame();window.addEventListener('pagehide',event=>{if(!event.persisted){unbindHistory();boardView.destroy();}});});
})();
