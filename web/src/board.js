/* Board view + input boundary.
 * Model positions are immutable snapshots owned by game.js. render() is the only
 * writer of piece placement. Input proposes UCI moves; it never edits the model.
 * Percent transforms make scroll/resize independent of input coordinates. */
window.ChessilBoard = class ChessilBoard {
 constructor(root,{state,submit,cancelPremove,readOnly=false,showContext=true}) {
  this.root=root;this.state=state;this.submit=submit;this.cancelPremove=cancelPremove;
  this.pieces=new Map();this.position={};this.selected=null;this.keyboardMode=false;this.gesture=null;this.active='e2';
  this.orientation='w';this.pending=null;this.lastMove='';this.premove='';this.hover=null;this.guidance=null;this.overlay=new Map();this.trail=[];this.slides=new Map();this.pace=1;
  this.showContext=showContext;
  this.abort=new AbortController();const options={signal:this.abort.signal};
  const settle=()=>{this.cancel();for(const piece of [...this.slides.keys()])this.settle(piece);};document.addEventListener('chessil:preferences',settle,options);
  if(readOnly){
   root.setAttribute('aria-hidden','true');
   return;
  }
  const headerFlip=document.querySelector('.site-header [data-board-flip]');
  if(headerFlip)headerFlip.hidden=false;
  document.addEventListener('click',event=>{
   const button=event.target.closest?.('[data-board-flip],[data-board-side]');
   if(!button||button.disabled)return;
   this.setOrientation(button.dataset.boardSide || (this.orientation==='w'?'b':'w'));
  },options);
  this.syncOrientationControls();
  root.tabIndex=0;root.setAttribute('role','application');root.setAttribute('aria-roledescription','chessboard');
  this.announcement=document.createElement('span');this.announcement.className='board-sr-only';this.announcement.setAttribute('aria-live','polite');root.parentElement.append(this.announcement);
  root.addEventListener('pointerdown',event=>this.down(event),options);
  root.addEventListener('onpointerrawupdate' in window?'pointerrawupdate':'pointermove',event=>this.drag(event),options);
  root.addEventListener('pointerup',event=>this.up(event),options);
  root.addEventListener('pointercancel',()=>this.cancel(),options);
  root.addEventListener('lostpointercapture',()=>{if(this.gesture)this.cancel();},options);
  root.addEventListener('contextmenu',event=>{event.preventDefault();this.clear();cancelPremove();},options);
  root.addEventListener('keydown',event=>this.key(event),options);
  window.addEventListener('blur',()=>this.cancel(),options);
  window.addEventListener('resize',()=>this.cancel(),options);
  window.addEventListener('scroll',()=>{if(this.gesture)this.cancel();},{...options,capture:true,passive:true});
 }
 setOrientation(side) {
  if(!['w','b'].includes(side)||this.orientation===side)return;
  this.cancel();this.clearTrail();this.orientation=side;this.syncContext();this.drawArrows();
  for(const [square,element] of this.pieces){this.settle(element);element.style.transform=this.transform(square);}
  this.drawOverlays();
  if(this.announcement)this.syncOrientationControls();
  this.root.dispatchEvent(new CustomEvent('chessil:orientation',{detail:{side}}));
 }
 syncOrientationControls(){
  document.querySelectorAll('[data-board-side]').forEach(button=>{
   button.setAttribute('aria-pressed',String(button.dataset.boardSide===this.orientation));
  });
 }
 point(square) {
  const file=square.charCodeAt(0)-97,rank=Number(square[1])-1;
  return this.orientation==='w'?[file,7-rank]:[7-file,rank];
 }
 transform(square){const [x,y]=this.point(square);return `translate(${x*100}%,${y*100}%)`;}
 at(event,rect=this.root.getBoundingClientRect()) {
  const x=(event.clientX-rect.left)/rect.width,y=(event.clientY-rect.top)/rect.height;
  if(x<0 || y<0 || x>=1 || y>=1)return null;
  const file=Math.floor(x*8),rank=Math.floor(y*8);
  return String.fromCharCode(97+(this.orientation==='w'?file:7-file))+(this.orientation==='w'?8-rank:rank+1);
 }
 canInput(){const s=this.state();return s.connected && !s.finished && !s.watcher && !this.pending;}
 // Premove destinations describe geometry, not a prediction of the opponent's move.
 // Own occupied targets are allowed for anticipated recaptures.
 // The server checks legality when it executes a premove.
 candidates(from) {
  const s=this.state();if(s.turn===s.side)return s.moves.filter(move=>move.startsWith(from));
  const piece=this.position[from];if(!piece || piece.c!==s.side)return [];
  const results=[],x=from.charCodeAt(0)-97,y=Number(from[1])-1;
  for(let tx=0;tx<8;tx++)for(let ty=0;ty<8;ty++) {
   const to=String.fromCharCode(97+tx)+(ty+1),dx=tx-x,dy=ty-y,a=Math.abs(dx),b=Math.abs(dy);
   if(!a&&!b)continue;
   let valid=false;
   if(piece.p==='n')valid=a*b===2;
   if(piece.p==='k')valid=Math.max(a,b)===1 || (!b && a===2 && from[0]==='e' && s.fen.split(' ')[2].includes(s.side==='w'?(tx===6?'K':'Q'):(tx===6?'k':'q')));
   if(['r','b','q'].includes(piece.p)) {
    valid=piece.p==='r'?(!a||!b):piece.p==='b'?a===b:(!a||!b||a===b);
    if(valid)for(let i=1;i<Math.max(a,b);i++)if(this.position[String.fromCharCode(97+x+Math.sign(dx)*i)+(y+Math.sign(dy)*i+1)]){valid=false;break;}
   }
   if(piece.p==='p') {
    const step=s.side==='w'?1:-1;
    valid=(dy===step && a<=1 && (a===1 || !this.position[to])) ||
     (!a && dy===2*step && y===(s.side==='w'?1:6) && !this.position[to] && !this.position[from[0]+(y+step+1)]);
   }
   if(valid)results.push(from+to+(piece.p==='p' && (ty===0||ty===7)?'q':''));
  }
  return results;
 }
 clear(){this.selected=null;this.keyboardMode=false;this.drawOverlays();}
 cancel(redraw=true) {
  this.root.classList.remove('is-dragging');this.hover=null;
  if(this.gesture) {
   const {from,pointer}=this.gesture;this.gesture=null;
   const piece=this.pieces.get(from);if(piece){piece.classList.remove('dragging');piece.style.transform=this.transform(from);}
   if(this.root.hasPointerCapture(pointer))this.root.releasePointerCapture(pointer);
  }
  if(redraw)this.clear();else {this.selected=null;this.keyboardMode=false;this.drawOverlays();}
 }
 select(square){this.selected=square;this.active=square;this.drawOverlays();this.root.dispatchEvent(new CustomEvent('chessil:board-selection',{detail:{square}}));}
 down(event) {
  if(event.button!==0 || !event.isPrimary || !this.canInput())return;
  const rect=this.root.getBoundingClientRect(),square=this.at(event,rect);if(!square)return;
  event.preventDefault();this.root.focus({preventScroll:true});this.active=square;
  if(this.selected && square!==this.selected && this.tryMove(this.selected,square))return;
  if(this.position[square]?.c!==this.state().side){this.clear();this.cancelPremove();return;}
  const same=this.selected===square;this.select(square);
  this.gesture={from:square,pointer:event.pointerId,x:event.clientX,y:event.clientY,moved:false,same,rect,element:this.pieces.get(square)};
  this.settle(this.gesture.element);
  this.gesture.element.classList.add('dragging');
  this.root.setPointerCapture(event.pointerId);
 }
 drag(event) {
  const gesture=this.gesture;if(!gesture || gesture.pointer!==event.pointerId)return;
  if(!gesture.moved && Math.hypot(event.clientX-gesture.x,event.clientY-gesture.y)<5)return;
  if(!gesture.moved) {
   gesture.moved=true;
   this.root.classList.add('is-dragging');
  }
  // Use the latest coalesced sample, when available, without another frame queue.
  // Dragging follows input immediately, independently of slide speed.
  const latest=event.getCoalescedEvents?.().at(-1) || event;
  const hovered=this.at(latest,gesture.rect);if(hovered!==this.hover){this.hover=hovered;this.drawOverlays();}
  // Pixel transforms keep pointer coordinates and the compositor in one space.
  // Only this cached element changes while dragging. No layout reads or board redraw.
  gesture.element.style.transform=`translate(${latest.clientX-gesture.rect.left-gesture.rect.width/16}px,${latest.clientY-gesture.rect.top-gesture.rect.height/16}px)`;
 }
 up(event) {
  const gesture=this.gesture;if(!gesture || gesture.pointer!==event.pointerId)return;
  this.root.classList.remove('is-dragging');
  const to=this.at(event);this.gesture=null;
  const piece=this.pieces.get(gesture.from);if(piece)piece.classList.remove('dragging');
  if(this.root.hasPointerCapture(event.pointerId))this.root.releasePointerCapture(event.pointerId);
  this.hover=null;this.drawOverlays();
  if(gesture.moved){if(!to || !this.tryMove(gesture.from,to,true))this.clear();}
  else if(gesture.same)this.clear();
  if(piece && !this.preview)piece.style.transform=this.transform(gesture.from);
 }
 tryMove(from,to,preview=false) {
  const candidates=this.candidates(from).filter(move=>move.slice(2,4)===to);
  if(!candidates.length)return false;
  const promote=this.position[from]?.p==='p' && (to[1]==='1'||to[1]==='8');
  this.clear();
  if(promote && !(this.state().autoQueen ?? ChessilPreferences.get().autoQueen))this.choosePromotion(from,to,preview);else this.propose(from+to+(promote?'q':''),preview);
  return true;
 }
 propose(move,preview=false) {
  if(!this.canInput())return;
  const candidates=this.candidates(move.slice(0,2));
  if(!candidates.some(candidate=>this.state().turn===this.state().side?candidate===move:candidate.slice(0,4)===move.slice(0,4)))return;
  if(this.submit(move)) {
   this.pending=move;if(preview && this.state().turn===this.state().side)this.previewDrop(move);this.drawOverlays();
   clearTimeout(this.pendingTimer);this.pendingTimer=setTimeout(()=>this.acknowledge(),5000);
  }
 }
 // A drop preview changes only presentation, never the authoritative position
 // or square-to-element mapping. Premoves remain at their original squares.
 previewDrop(move) {
  const from=move.slice(0,2),to=move.slice(2,4),piece=this.position[from];
  const changes=[];this.preview={move,changes};
  const change=(square,target)=>{const element=this.pieces.get(square);if(!element)return;
   changes.push({element,transform:this.transform(square),visibility:element.style.visibility});
   this.settle(element);
   if(target)element.style.transform=this.transform(target);else element.style.visibility='hidden';
  };
  change(to);change(from,to);
  if(piece.p==='p' && from[0]!==to[0] && !this.position[to])change(to[0]+from[1]);
  if(piece.p==='k' && Math.abs(from.charCodeAt(0)-to.charCodeAt(0))===2)change((to[0]==='g'?'h':'a')+from[1],(to[0]==='g'?'f':'d')+from[1]);
 }
 restorePreview() {
  if(!this.preview)return;
  for(const {element,transform,visibility} of this.preview.changes){element.style.transform=transform;element.style.visibility=visibility;}
  this.preview=null;
 }
 choosePromotion(from,to,preview=false) {
  if(this.promotion)return;
  const dialog=document.createElement('dialog');dialog.className='promotion-dialog';this.promotion=dialog;
  const titles={en:'Promote pawn',es:'Promocionar peón',zh:'兵升变'};
  dialog.setAttribute('aria-label',titles[document.documentElement.lang] || titles.en);
  const names={en:['Queen','Rook','Bishop','Knight'],es:['Dama','Torre','Alfil','Caballo'],zh:['后','车','象','马']};
  const classes={q:'queen',r:'rook',b:'bishop',n:'knight'},side=this.position[from]?.c==='b'?'black':'white';
  const choices=document.createElement('div');choices.className='promotion-choices';
  ['q','r','b','n'].forEach((piece,i)=>{
   const button=document.createElement('button');button.type='button';button.className='promotion-choice';
   const name=(names[document.documentElement.lang] || names.en)[i];button.setAttribute('aria-label',name);button.title=name;
   const piecePreview=document.createElement('cg-board');piecePreview.className='promotion-preview';piecePreview.setAttribute('aria-hidden','true');
   const image=document.createElement('piece');image.className=side+' '+classes[piece];piecePreview.append(image);button.append(piecePreview);
   button.addEventListener('click',()=>{dialog.close();this.propose(from+to+piece,preview);});choices.append(button);
  });
  dialog.append(choices);if(window.ChessilPreferences?.renderToggle)dialog.append(ChessilPreferences.renderToggle('autoQueen',{en:'Automatically promote to queen',es:'Promocionar automáticamente a dama',zh:'自动升变为后'}[document.documentElement.lang]||'Automatically promote to queen'));
  dialog.addEventListener('close',()=>{dialog.remove();this.promotion=null;this.root.focus({preventScroll:true});},{once:true});
  document.body.append(dialog);dialog.showModal();
 }
 key(event) {
  if(event.key==='Escape'){this.cancel();this.cancelPremove();return;}
  const directions={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
  if(directions[event.key] && this.keyboardMode && this.canInput()) {
   event.preventDefault();const [dx,dy]=directions[event.key],[x,y]=this.point(this.active);
   const file=Math.max(0,Math.min(7,x+dx)),rank=Math.max(0,Math.min(7,y+dy));
   this.active=String.fromCharCode(97+(this.orientation==='w'?file:7-file))+(this.orientation==='w'?8-rank:rank+1);
   this.drawOverlays();this.announcement.textContent=this.active+' '+this.pieceName(this.position[this.active]);return;
  }
  if((event.key==='Enter'||event.key===' ') && this.canInput()) {
   event.preventDefault();if(this.selected && this.tryMove(this.selected,this.active))return;
   if(this.position[this.active]?.c===this.state().side){this.select(this.active);this.keyboardMode=true;}
  }
 }
 pieceName(piece) {return piece?`${piece.c==='w'?'White':'Black'} ${{p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'}[piece.p]}`:'empty';}
 // A threat marks its two squares with the lightning icon, never an arrow.
 setThreat(move=''){if(this.threat===move)return;this.threat=move;this.drawOverlays();}
 setArrows(arrows=[]){this.arrows=arrows.slice(0,6);this.drawArrows();}
 drawArrows(){const key=this.orientation+JSON.stringify(this.arrows||[]);if(key===this.arrowKey)return;this.arrowKey=key;this.arrowLayer?.remove();if(!this.arrows?.length)return;const ns='http://www.w3.org/2000/svg',svg=tag=>document.createElementNS(ns,tag),layer=svg('svg');layer.setAttribute('viewBox','0 0 8 8');layer.classList.add('board-arrows');layer.setAttribute('role','img');layer.setAttribute('aria-label','Analysis plan arrows');const defs=svg('defs');layer.append(defs);const id='board-arrow-'+Math.random().toString(36).slice(2);
  for(const type of ['plan','plan-first']){const marker=svg('marker');marker.id=id+'-'+type;marker.setAttribute('viewBox','0 0 10 10');marker.setAttribute('refX','8');marker.setAttribute('refY','5');marker.setAttribute('markerWidth','3');marker.setAttribute('markerHeight','3');marker.setAttribute('orient','auto');const head=svg('path');head.setAttribute('d','M0 0 10 5 0 10z');head.classList.add('arrow-head-'+type);marker.append(head);defs.append(marker);}
  this.arrows.forEach((arrow,index)=>{if(!/^[a-h][1-8]$/.test(arrow.from)||!/^[a-h][1-8]$/.test(arrow.to)||arrow.type!=='plan')return;const from=this.point(arrow.from),to=this.point(arrow.to),line=svg('line'),planIndex=(this.arrows.slice(0,index).filter(item=>item.type==='plan').length),type=arrow.type==='plan'&&planIndex===0?'plan-first':arrow.type;line.setAttribute('x1',from[0]+.5);line.setAttribute('y1',from[1]+.5);line.setAttribute('x2',to[0]+.5);line.setAttribute('y2',to[1]+.5);line.setAttribute('marker-end','url(#'+id+'-'+type+')');line.classList.add('board-arrow',arrow.type);if(type==='plan-first')line.classList.add('plan-first');line.style.setProperty('--arrow-order',index);if(arrow.type==='plan')line.style.setProperty('--arrow-opacity',[.9,.72,.54,.38][Math.min(3,planIndex)]);const title=svg('title');title.textContent=arrow.label||arrow.type;line.append(title);layer.append(line);});this.arrowLayer=layer;this.root.append(layer);
 }
 syncContext(){
  const state=this.state(),turn=this.positionTurn||state.turn||state.fen?.split(' ')[1];
  const contextKey=[this.orientation,turn].join(':');if(this.contextKey===contextKey)return;this.contextKey=contextKey;
  this.root.dataset.orientation=this.orientation;
  const wrap=this.root.parentElement;wrap.querySelectorAll('coords.files coord').forEach((el,i)=>el.textContent=String.fromCharCode(this.orientation==='w'?97+i:104-i));wrap.querySelectorAll('coords.ranks coord').forEach((el,i)=>el.textContent=this.orientation==='w'?8-i:i+1);
  if(!this.showContext)return;
  // A corner triangle on the mover's edge; pieces are drawn above it.
  if(!this.context){this.context=document.createElement('span');this.context.className='board-cue-turn';this.context.setAttribute('role','img');this.context.innerHTML='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M16 0v16H0z"/></svg>';this.root.append(this.context);}
  const cue=this.context;cue.hidden=!['w','b'].includes(turn);cue.dataset.side=turn||'';cue.dataset.edge=turn===this.orientation?'bottom':'top';cue.setAttribute('aria-label',turn==='b'?'Black to move':'White to move');
 }
 drawOverlays() {
  const wanted=new Map(),fragment=document.createDocumentFragment();
  const add=(square,type)=>{
   if(!/^[a-h][1-8]$/.test(square || ''))return;
   wanted.set(type+':'+square,[square,type]);
  };
  if(this.checkedKing&&window.ChessilPreferences?.get().checkIndicator!==false)add(this.checkedKing,'king-in-check');
  for(const square of this.guideSquares||[])add(square,'guide-area ui-highlight');
  for(const annotation of this.annotations||[])if(['error','suggestion'].includes(annotation.type))add(annotation.square,'annotation-'+annotation.type+(annotation.type==='suggestion'?' ui-highlight':''));
  if(this.lastMove){add(this.lastMove.slice(0,2),'last-move');add(this.lastMove.slice(2,4),'last-move');}
  if(this.selected){add(this.selected,'selected');for(const move of this.candidates(this.selected))add(move.slice(2,4),this.position[move.slice(2,4)]?'move-dest capture-dest':'move-dest');}
  // The training controller supplies a cue; the board owns its presentation.
  // Keep the source cue while idle and reveal the destination only after the
  // intended piece is selected. All legal dots/capture rings remain visible.
  if(this.guidance){
   if(this.selected===this.guidance.from)add(this.guidance.to,'guide-destination ui-highlight');
   else if(!this.selected)add(this.guidance.from,'guide-source ui-highlight');
  }
  if(this.threat){add(this.threat.slice(0,2),'threat-mark');add(this.threat.slice(2,4),'threat-mark');}
  for(const move of [this.premove,this.pending])if(move){add(move.slice(0,2),'current-premove');add(move.slice(2,4),'current-premove');}
  add(this.active,'keyboard-square');
  if(this.hover)add(this.hover,'hover-square');
  // A cue that moves keeps its element, so nothing is laid out or painted again.
  const spare=new Map();for(const [key,node] of this.overlay)if(!wanted.has(key)){this.overlay.delete(key);spare.set(node.className,[...spare.get(node.className)||[],node]);}
  for(const [key,[square,type]] of wanted){
   let node=this.overlay.get(key)||spare.get(type)?.shift();
   if(!node){node=document.createElement('square');node.className=type;if(type==='threat-mark')node.innerHTML=ChessilIcons.svg('threat');fragment.append(node);}
   if(node.dataset.square!==square)node.dataset.square=square;
   this.overlay.set(key,node);
   const transform=this.transform(square);if(node.style.transform!==transform)node.style.transform=transform;
  }
  for(const nodes of spare.values())for(const node of nodes)node.remove();
  if(fragment.childNodes.length)this.root.append(fragment);
 }
 // Slides are tracked here: asking an element for its animations recalculates styles.
 settle(piece){this.slides.get(piece)?.cancel();this.slides.delete(piece);}
 // The squares a move passes over, in order. A knight takes either side of its L.
 path(move){
  const [x,y,tx,ty]=[...move.slice(0,4)].map((c,i)=>i%2?Number(c):c.charCodeAt(0)-96),dx=tx-x,dy=ty-y,a=Math.abs(dx),b=Math.abs(dy),sx=Math.sign(dx),sy=Math.sign(dy);
  const steps=[];
  if(a*b===2){const sideways=Math.random()<.5;for(let i=0;i<(sideways?a:b);i++)steps.push(sideways?[sx,0]:[0,sy]);if(steps.length===1)steps.push(sideways?[0,sy]:[sx,0]);}
  else for(let i=1;i<Math.max(a,b);i++)steps.push([sx,sy]);
  let file=x,rank=y;return steps.map(([stepX,stepY])=>{file+=stepX;rank+=stepY;return String.fromCharCode(96+file)+rank;});
 }
 clearTrail(){for(const node of this.trail)node.fade?.cancel();}
 // Six squares at most, kept for the next move. They share one clock, whatever
 // the distance: each lights up in turn and all end together, sooner in faster games.
 drawTrail(move){
  const squares=this.path(move),duration=240*this.pace;
  squares.forEach((square,index)=>{
   let node=this.trail[index];if(!node){node=this.trail[index]=document.createElement('square');node.className='move-trail';this.root.append(node);}
   node.dataset.square=square;node.style.transform=this.transform(square);node.fade?.cancel();
   const lit=.4*index/squares.length;
   node.fade=node.animate([{opacity:0},{opacity:0,offset:lit},{opacity:.5,offset:lit},{opacity:0,offset:lit+.6},{opacity:0}],duration);
  });
 }
 acknowledge(move=''){this.restorePreview();clearTimeout(this.pendingTimer);this.pending=null;this.premove=move;this.drawOverlays();}
 render(board,move='',animate=false) {
  const dropped=this.preview?.move===move;this.restorePreview();
  this.cancel(false);clearTimeout(this.pendingTimer);this.pending=null;this.premove='';this.promotion?.close();
  const next=Object.fromEntries(Object.entries(board).filter(([,p])=>p.p!==' ').map(([s,p])=>[s,{...p}]));
  const previous=this.position,relocated=new Map(),origins=new Map();
  const relocate=(from,to)=>{const element=this.pieces.get(from);if(!element)return;
   // Only an interrupted moving piece needs a computed style sample.
   origins.set(to,this.slides.has(element)?getComputedStyle(element).transform:this.transform(from));
   this.settle(element);relocated.set(to,element);this.pieces.delete(from);};
  // Move the actual element; the same path handles promotions, EP and castling.
  if(move && animate) {
   const from=move.slice(0,2),to=move.slice(2,4),piece=this.pieces.get(from);
   if(piece && previous[from]) {
    relocate(from,to);
    if(previous[from].p==='k' && Math.abs(from.charCodeAt(0)-to.charCodeAt(0))===2) {
     const reverse=to[0]==='e',kingSide=(reverse?from[0]:to[0])==='g';
     const rookFrom=(reverse?(kingSide?'f':'d'):(kingSide?'h':'a'))+from[1],rookTo=(reverse?(kingSide?'h':'a'):(kingSide?'f':'d'))+from[1];
     relocate(rookFrom,rookTo);
    }
   }
  }
  const duration=animate && !dropped?ChessilPreferences.duration():0;
  for(const [square,element] of this.pieces)if(!next[square] || relocated.has(square) || previous[square]?.p!==next[square].p || previous[square]?.c!==next[square].c){this.settle(element);element.remove();this.pieces.delete(square);}
  for(const [square,piece] of Object.entries(next)) {
   let element=relocated.get(square) || this.pieces.get(square),created=!element;
   if(created){element=document.createElement('piece');this.root.append(element);}
   const moved=relocated.has(square),changed=created || moved || previous[square]?.p!==piece.p || previous[square]?.c!==piece.c;
   if(!changed)continue;
   this.settle(element);
   const name=(piece.c==='w'?'white':'black')+' '+({p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'}[piece.p]);if(element.className!==name)element.className=name;
   element.dataset.square=square;if(created)element.setAttribute('aria-hidden','true');const target=this.transform(square);element.style.transform=target;this.pieces.set(square,element);
   if(duration && moved){const slide=element.animate([{transform:origins.get(square)},{transform:target}],{duration,easing:'cubic-bezier(.22,.65,.3,1)'});this.slides.set(element,slide);slide.onfinish=()=>this.slides.delete(element);}
  }
  this.checkedKing=null;const checkSide=this.positionTurn||this.state().turn||this.state().fen?.split(' ')[1];if(['w','b'].includes(checkSide)&&Object.values(next).filter(p=>p.p==='k').length===2){let flat='';for(let rank=8;rank>=1;rank--)for(const file of 'abcdefgh'){const p=next[file+rank];flat+=p?(p.c==='w'?p.p.toUpperCase():p.p):' ';}if(ic(flat,checkSide))this.checkedKing=Object.keys(next).find(s=>next[s].p==='k'&&next[s].c===checkSide);}
  this.position=next;this.lastMove=move || '';this.syncContext();this.drawOverlays();
  // Stepping back slides a piece home, then names an earlier last move: no trail.
  // A quick reply leaves the previous trail to finish; a jump clears it.
  if(!move || !animate)this.clearTrail();else queueMicrotask(()=>{if(this.position===next && this.lastMove===move)this.drawTrail(move);});
  if(move && this.announcement)this.announcement.textContent=move.slice(0,2)+' → '+move.slice(2,4);
 }
 destroy(){this.position={};this.clearTrail();this.restorePreview();this.abort.abort();this.cancel(false);clearTimeout(this.pendingTimer);this.promotion?.close();this.announcement?.remove();this.context?.remove();this.arrowLayer?.remove();for(const element of this.pieces.values()){this.settle(element);element.remove();}for(const element of [...this.overlay.values(),...this.trail])element.remove();this.pieces.clear();this.overlay.clear();}
};
