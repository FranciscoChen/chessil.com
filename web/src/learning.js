/* Playable lessons own immutable FEN/history and pedagogical state. The native
 * board owns input and animation; the shared browser engine owns all searches.
 * A generation cancels stale searches/messages on lesson changes or restarts. */
document.addEventListener('DOMContentLoaded',()=>{
'use strict';
const app=document.querySelector('#learning-app');if(!app)return;
const $=id=>document.getElementById('learning-'+id),section=app.dataset.section;
const initial='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const lang=document.documentElement.lang,words={en:{tap:'Tap to continue',retry:'Retry',next:'Continue',another:'New position'},es:{tap:'Toca para continuar',retry:'Reintentar',next:'Continuar',another:'Nueva posición'},zh:{tap:'轻触继续',retry:'重试',next:'继续',another:'新的局面'}}[lang]||{tap:'Tap to continue',retry:'Retry',next:'Continue',another:'New position'};
const locale = { en: 0, es: 1, zh: 2 }[lang] ?? 0;
const localize = translations => translations?.[locale];
const coaching = window.ChessilLearningCopy, celebration = coaching[section];
let lessons=[],lesson,start=initial,fen=initial,side='w',moves=[],counts=new Map(),generation=0,busy=false,ended=false,awaiting=null,guide=null,engine=null,engineReady=null,engineSignature='',seenCues=new Set(),progress={},account=null,saving=Promise.resolve(),lastResult=null,openingTimer,autoplay;
let teachingDefense=false,hintRequest=null;
const boardRoot=app.querySelector('cg-board'),anchor=app.querySelector('.learning-anchor'),storage='chessil.training.v1';
function status(message=''){$('status').textContent=message;}
const view=new ChessilBoard(boardRoot,{
 state:()=>{
  const turn=fen.split(' ')[1];
  const connected=!!lesson&&!busy&&!ended&&!awaiting&&turn===side;
  return {fen,side,turn,moves:connected?mg(fen):[],connected,finished:ended,watcher:false};
 },
 submit:move=>{
  const token=generation;
  queueMicrotask(()=>{if(token===generation)attempt(move);});
  return true;
 },
 cancelPremove(){}
});
function paint(move='',animate=false){view.positionTurn=fen.split(' ')[1];view.render(boardgen(fen),move,animate);}
function king(color=side){return Object.keys(boardgen(fen)).find(s=>boardgen(fen)[s].p==='k'&&boardgen(fen)[s].c===color);}
function focus(){const pieces=boardgen(fen);return lesson.focus||Object.keys(pieces).find(s=>pieces[s].p===lesson.piece&&pieces[s].c===side)||king();}
function clearGuide(){guide?.close();guide=null;view.guidance=null;view.guideSquares=[];view.drawOverlays();}
function placeAnchor(square){const [x,y]=view.point(square||king());anchor.style.left=x*12.5+'%';anchor.style.top=y*12.5+'%';guide?.update();}
function callout(square,text,{ack,areas=[],destination=null,highlight=true}={}){
 clearGuide();placeAnchor(square);view.guideSquares=areas;view.guidance=highlight?{from:square,to:destination}:null;view.drawOverlays();
 guide=ChessilHighlight.show(anchor,{text,actions:false,highlight:false,boundary:boardRoot,dismissible:false});
 if(guide?.box){guide.box.classList.add('learning-callout');guide.box.dataset.awaiting=String(!!ack);if(ack){const button=document.createElement('button');button.type='button';button.className='learning-continue';button.textContent=words.tap;button.onclick=event=>{event.stopPropagation();acknowledge();};guide.box.append(button);}}
 awaiting=ack||null;
}
function acknowledge(){if(!awaiting)return;const next=awaiting;awaiting=null;clearGuide();next();}
// A move may create a message during pointerdown. Its eventual click must not
// also acknowledge that new message; only a fresh gesture can continue.
let pointerAcknowledgement=null,keyAcknowledgement=null;
// Pressing the board closes the message before the board sees the press, so the
// same press can already pick up or drag a piece.
document.addEventListener('pointerdown',event=>{pointerAcknowledgement=awaiting;if(awaiting&&event.button===0&&boardRoot.contains(event.target))acknowledge();},true);
document.addEventListener('keydown',()=>keyAcknowledgement=awaiting,true);
// Acknowledgement is a page gesture, but never consumes navigation/settings.
 document.addEventListener('click',event=>{if(!awaiting||pointerAcknowledgement!==awaiting||event.target.closest('dialog,header,a,input,select,summary,[data-board-settings]'))return;if(event.target.closest('button')&&!event.target.closest('.learning-continue'))return;event.preventDefault();event.stopPropagation();acknowledge();},true);
 document.addEventListener('keydown',event=>{if(awaiting&&keyAcknowledgement===awaiting&&['Enter',' '].includes(event.key)&&!event.target.closest('input,select,button,a,dialog')){event.preventDefault();acknowledge();}});
function signature(){const p=ChessilPreferences.get().analysis;return JSON.stringify([p.engine,p.network,p.policy,p.hash,p.threads]);}
function dropEngine(){engine?.close();engine=null;engineReady=null;engineSignature='';}
document.addEventListener('chessil:book-updated',()=>{if(opening){opening.book.selected='';opening.show();}});
document.addEventListener('chessil:engine-updated',()=>{engineSignature='';});
async function getEngine(){const key=signature();if(engine&&key===engineSignature&&!engine.closed)return engineReady;dropEngine();engineSignature=key;engine=new ChessilLocalEngine();const instance=engine;engineReady=engine.load({...ChessilPreferences.get().analysis,multiPV:1}).then(()=>instance).catch(error=>{if(engine===instance){engine=null;engineReady=null;}throw error;});return engineReady;}
async function search(playMove=false,searchmoves=[]){
 clearEngineFailure();
 const position=fen,token=generation;
 const options={
  history:lesson.history?[...lesson.history,...moves]:moves.slice(),
  startFen:lesson.history?null:start,
  multiPV:1,nodes:1000000000,movetime:700,searchmoves
 };
 opening?.pause();
 const instance=await getEngine();
 if(token!==generation||position!==fen)throw Error('Position changed');
 return playMove?instance.bestMove(position,options):instance.search(position,options);
}
let retryEngine;
function failure(error,retry){
 busy=false;
 view.acknowledge();
 retryEngine=retry;
 status('The local engine could not run. '+error.message);
 $('reconnect').hidden=false;
}
function clearEngineFailure(){
 if(!retryEngine)return;
 retryEngine=null;
 $('reconnect').hidden=true;
 status('');
}
function reconnect(){
 const retry=retryEngine;
 if(!retry)return;
 clearEngineFailure();
 generation++;
 dropEngine();
 retry();
}
function remember(){const key=ChessilPosition.key(fen);counts.set(key,(counts.get(key)||0)+1);}
function apply(move){ChessilSound?.move(move,boardgen(fen));fen=ucifen(move,fen,boardgen(fen),{}).f;if(lesson.mode==='free')fen=fen.replace(/ [wb] (\S+) \S+/,' '+side+' $1 -');moves.push(move);remember();clearGuide();paint(move,true);opening?.name();}
function title(item) { return localize(item.coaching?.titles) || item.title; }
function intro(item) { return localize(item.coaching?.intro) || item.intro; }
function cueMove(move) {
 clearGuide();
 view.guidance = { from: move.slice(0, 2), to: move.slice(2, 4) };
 view.drawOverlays();
}
function teachPosition() {
 for (const cue of lesson.coaching?.cues || []) {
  if (seenCues.has(cue) || moves.length !== cue.line.length ||
      !cue.line.every((move, index) => moves[index] === move)) continue;
  seenCues.add(cue);
  callout(cue.square, localize(cue.text), { ack: turn });
  return true;
 }
 return false;
}
function library() {
 const list = $('lessons');
 if (!list) return;
 const query = $('search').value.trim().toLocaleLowerCase(lang);
 const contents = document.createDocumentFragment();
 let previousGroup;
 lessons.forEach((item, index) => {
  const group = localize(item.group);
  if (![title(item), intro(item), group].join(' ').toLocaleLowerCase(lang).includes(query)) return;
  if (group && group !== previousGroup) {
   const heading = document.createElement('h2');
   heading.className = 'learning-lesson-group';
   heading.textContent = group;
   contents.append(heading);
  }
  previousGroup = group;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'learning-lesson';
  if (item.id === lesson?.id) button.setAttribute('aria-current', 'true');
  const number = document.createElement('span');
  number.textContent = progress[item.id]?.completed ? '✓' : String(index + 1).padStart(2, '0');
  button.append(number, document.createTextNode(title(item)));
  button.onclick = () => {
   if ($('library-dialog').open) $('library-dialog').close();
   select(item);
  };
  contents.append(button);
 });
 list.replaceChildren(contents);
}
function save(){if(!lesson||section==='openings')return;progress[lesson.id]={stage:3,completed:true,updatedAt:Date.now()};library();if(account===false){try{localStorage.setItem(storage,JSON.stringify(progress));}catch(_){status('Browser storage is unavailable; progress lasts for this visit.');}}else if(account===true){const record={lessonId:lesson.id,...progress[lesson.id]};saving=saving.catch(()=>{}).then(async()=>{const response=await fetch('/api/training/progress',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(record)});if(!response.ok)throw Error('Progress could not sync.');}).catch(error=>status(error.message));}else status('Progress could not sync; it is kept for this visit.');}
// White, to move, always wins with a queen or rook against the lone king.
function deal(piece){
 for(;;){
  const free=[...Array(64).keys()],squares=['K',piece.toUpperCase(),'k'].map(p=>[free.splice(Math.floor(Math.random()*free.length),1)[0],p]);
  const cells=Array(64).fill(' ');for(const [square,p] of squares)cells[square]=p;
  const kings=[squares[0][0],squares[2][0]],distance=Math.max(Math.abs((kings[0]&7)-(kings[1]&7)),Math.abs((kings[0]>>3)-(kings[1]>>3)));
  const rows=Array.from({length:8},(_,row)=>cells.slice(row*8,row*8+8).join('').replace(/ +/g,gap=>gap.length)).join('/');
  if(distance>1&&!incheck(rows+' b - - 0 1'))return rows+' w - - 0 1';
 }
}
function position(item){
 if(item.random)return deal(item.random);
 if(!item.positions)return item.fen||initial;
 const others=item.positions.filter(fen=>fen!==start);return others[Math.floor(Math.random()*others.length)];
}
function select(item,{restart=false,fresh=!restart}={}){
 if(!item)return;
 if(busy||engine?.active)dropEngine();
 else if(engineReady)engineReady.then(instance=>{
  if(engine===instance&&!instance.closed)instance.worker.postMessage('ucinewgame');
 }).catch(()=>{});
 generation++;retryEngine=null;hintRequest=null;autoplay?.cancel();if($('autoplay'))$('autoplay').hidden=true;clearTimeout(openingTimer);view.cancel();view.acknowledge();clearGuide();ChessilResult.close();lesson=item;teachingDefense=item.id==='endgame-lucena';if(fresh)start=position(item);fen=item.setup?.fen||start;side=section==='openings'?$('side').value:item.side||fen.split(' ')[1];moves=[];counts=new Map();remember();busy=false;ended=false;awaiting=null;seenCues=new Set();lastResult=null;$('result').hidden=true;$('reconnect').hidden=true;
 view.setOrientation(side);paint();if(!opening){$('title').textContent=title(item);$('mobile-title').textContent=title(item);}$('source').textContent=item.source||'';status('');library();if(section!=='openings'){const url=new URL(location.href);url.searchParams.set('lesson',item.id);history.replaceState(null,'',url);}
 // Warm up only lessons that need search. An idle engine survives lesson changes.
 if(item.mode!=='guided'&&item.mode!=='free')getEngine().catch(()=>{});
 if(section==='openings'){opening.show();turn();return;}
 const introduce=()=>restart?turn():callout(focus(),intro(item)||title(item),{ack:turn});
 if(!item.setup){introduce();return;}
 busy=true;
 const token=generation;
 setTimeout(()=>{
  if(token!==generation)return;
  apply(item.setup.move);
  moves=[];
  counts.clear();
  remember();
  setTimeout(()=>{
   if(token!==generation)return;
   busy=false;
   introduce();
  },ChessilPreferences.duration()+40);
 },180);
}
function restartLesson(){select(lesson,{restart:true});}
function anotherPosition(){select(lesson,{restart:true,fresh:true});}
function next(){const index=lessons.indexOf(lesson);if(index+1<lessons.length)select(lessons[index+1]);else if(section==='endgames')location.assign('/'+lang+'/training/endgames');else{ChessilResult.show({outcome:'success',title:'Collection complete',reason:'You can revisit any lesson from the library.',actions:[{label:words.retry,run:()=>select(lessons[0])},{label:'Training',primary:true,run:()=>location.assign('/'+lang+'/training')}]});}}
function result(outcome){
 const complete=outcome.reason==='Concept practised';
 const won=outcome.winner===side,draw=outcome.winner===null,success=complete||lesson.mode==='guided'||(lesson.goal==='hold'?(won||draw):lesson.goal==='draw'?draw:won);
 ended=true;busy=false;awaiting=null;clearGuide();if(celebration){advance();return;}if(success)save();
 lastResult=()=>ChessilResult.show({outcome:complete?'success':won?'win':draw?'draw':'loss',reason:outcome.reason,score:complete?'':draw?'½–½':outcome.winner==='w'?'1–0':'0–1',actions:[success&&(lesson.random||lesson.positions)?{label:words.another,run:anotherPosition}:{label:words.retry,run:restartLesson},{label:words.next,primary:true,disabled:!success,run:next}]});$('result').hidden=false;lastResult();
}
// Short courses move on by themselves and celebrate once, at the end.
function advance(){
 save();
 if(lesson===lessons.at(-1)){lastResult=celebrate;$('result').hidden=false;celebrate();return;}
 const token=generation;setTimeout(()=>{if(token===generation)next();},ChessilPreferences.duration()+600);
}
function celebrate(){
 const open=path=>location.assign('/'+lang+path);
 const dialog=ChessilResult.show({outcome:'win',title:localize(celebration.title),reason:localize(celebration.text),actions:[
  {label:localize(coaching.again),run:()=>select(lessons[0])},
  {label:localize(celebration.onward.label),run:()=>open(celebration.onward.path)},
  {label:localize(coaching.play),primary:true,run:()=>open('/easy')}
 ]});
 const confetti=document.createElement('div');confetti.className='learning-confetti';confetti.setAttribute('aria-hidden','true');
 for(let i=0;i<48;i++){const paper=document.createElement('i');paper.style.cssText=`left:${Math.random()*100}%;--drift:${Math.random()*30-15}vw;--spin:${Math.random()*1440-720}deg;animation-delay:${Math.random()*.9}s;animation-duration:${2.2+Math.random()*1.6}s`;confetti.append(paper);}
 dialog.append(confetti);
}
function terminal(){const outcome=ChessilPosition.outcome(fen,counts.get(ChessilPosition.key(fen)));if(!outcome)return false;result(outcome);return true;}
// The piece keeps the move. After its second one the next piece follows by itself.
function free(){
 if(moves.length<2){busy=false;hint();return;}
 busy=true;advance();
}
function guided(){const expected=lesson.moves[moves.length];if(!expected){result(ChessilPosition.outcome(fen,counts.get(ChessilPosition.key(fen)))||{winner:side,reason:'Concept practised'});return;}if(fen.split(' ')[1]!==side){busy=true;const token=generation;setTimeout(()=>{if(token!==generation)return;apply(expected);busy=false;turn();},250);}else if(hintsEnabled())cueMove(expected);}
async function turn(){
 if(ended||awaiting)return;
 if(lesson.mode==='free'){free();return;}
 if(teachPosition()||terminal())return;
 if(lesson.mode==='guided'){guided();return;}
 if(section==='openings'&&moves.length>=Number($('depth').value)*2){openingComplete();return;}
 if(fen.split(' ')[1]===side){busy=false;hint();opening?.show();return;}
 busy=true;const token=generation,position=fen;
 try{
  const candidates=teachingDefense?ChessilLucenaDefense(position):[];
  if(!candidates.length)teachingDefense=false;
  const reply=await search(true,candidates);
  if(token!==generation||position!==fen)return;
  if(!mg(fen).includes(reply)||(candidates.length&&!candidates.includes(reply)))throw Error('No legal engine reply.');
  apply(reply);busy=false;turn();}catch(error){if(token===generation)failure(error,turn);}
}
function attempt(move){
 if(busy||ended||awaiting||fen.split(' ')[1]!==side||!mg(fen).includes(move)){view.acknowledge();return;}
 if(lesson.mode==='guided'&&move!==lesson.moves[moves.length]){view.acknowledge();if(hintsEnabled())cueMove(lesson.moves[moves.length]);return;}
 apply(move);
 if(!['guided','free'].includes(lesson.mode)&&terminal())return;
 turn();
}
function hint(){
 if(!hintsEnabled()||!lesson||busy||ended||awaiting||fen.split(' ')[1]!==side)return;
 if(lesson.mode==='guided'){
  const move=lesson.moves[moves.length];
  if(move)cueMove(move);
  return;
 }
 if(lesson.mode==='free'){view.guidance={from:focus()};view.drawOverlays();return;}
 const token=generation,position=fen;
 if(hintRequest?.position===position&&hintRequest.token===token){
  if(hintRequest.move)cueMove(hintRequest.move);
  return;
 }
 const request=hintRequest={position,token};
 (opening?opening.recommend():search(true)).then(move=>{
  if(token!==generation||position!==fen||hintRequest!==request||!mg(fen).includes(move))return;
  request.move=move;
  if(hintsEnabled()&&!busy&&!awaiting&&!ended)cueMove(move);
 }).catch(()=>{if(hintRequest===request)hintRequest=null;});
}
function openingComplete(){ended=true;busy=false;clearGuide();$('autoplay').hidden=false;autoplay=ChessilTiming.start($('autoplay'),{seconds:4,format:n=>n+'s',label:'Next round',onFinish:restartLesson});lastResult=restartLesson;$('result').hidden=false;}
// Opening practice reuses the analysis cards. They share the opponent's engine,
// which stops analysing whenever a move has to be found.
function openingCards(){
 const cards=ChessilEngineCards,panel=cards.engine(),tools=document.createElement('div'),phone=matchMedia('(max-width:900px)');
 const play=move=>{if(!busy&&!awaiting&&!ended)attempt(move);};
 const book=new cards.Book(play),lines=new cards.Lines(panel,play),toggle=panel.querySelector('#analysis-engine-toggle'),fallback=$('mobile-title').textContent;
 tools.className='board-tools';tools.append(panel,book.panel);
 const place=()=>(phone.matches?app.querySelector('.learning-board-area'):$('sidebar')).append(tools);place();phone.addEventListener('change',place);
 let running=true,run=0,idle,scores=new Map(),scored='';
 const line=()=>{const positions=[start];for(const move of moves)positions.push(ucifen(move,positions.at(-1),boardgen(positions.at(-1)),{}).f);return positions;};
 const name=()=>{const text=cards.opening(line())?.[1]||fallback;$('title').textContent=text;$('mobile-title').textContent=text;};
 const control=()=>{const label=running?'Stop engine':'Start engine';toggle.innerHTML=ChessilIcons.svg(running?'stop':'play');toggle.setAttribute('aria-label',label);toggle.title=label;toggle.setAttribute('aria-pressed',String(running));};
 const draw=(current=[])=>{lines.render(current,fen,side);return book.render({positions:line(),lines:[...scores.values()],current,perspective:side});};
 const pause=()=>{run++;clearTimeout(idle);engine?.interruptContinuous();};
 async function analyse(){
  pause();if(!running||ended||busy||fen.split(' ')[1]!==side)return;
  const mine=run,position=fen,settings=ChessilPreferences.get().analysis;
  const update=found=>{if(mine!==run||position!==fen)return;for(const row of found)scores.set(row.pv[0],row);draw(found.slice(0,settings.multiPV));};
  if(settings.idleMinutes)idle=setTimeout(()=>{running=false;control();pause();},settings.idleMinutes*60000);
  try{
   const instance=await getEngine();if(mine!==run)return;cards.engineName(()=>engine);
   const options={history:moves.slice(),startFen:start,infinite:true,onUpdate:update};
   await instance.search(position,{...options,multiPV:settings.multiPV});
  }catch(error){if(mine===run)status(error.message);}
 }
 // Our side follows the first choice of the BT4 book, and the engine once the book ends.
 async function recommend(){
  const position=fen,ply=moves.length;
  const found=await book.open()&&await book.source.lookup(position,ply).catch(()=>null);
  if(found?.moves.length)return found.moves.reduce((best,row)=>row[2]>best[2]?row:best)[0];
  if(position!==fen)throw Error('Position changed');
  const move=await search(true);if(position===fen)analyse();return move;
 }
 function show(){if(scored!==fen){scored=fen;scores=new Map();}name();draw();analyse();}
 toggle.onclick=()=>{running=!running;control();if(running)analyse();else pause();};
 control();cards.engineName(()=>null);cards.loadNames().then(()=>{if(lesson){name();draw();}});
 return {book,show,name,pause,recommend};
}
const hintsEnabled=ChessilHintToggle([$('hint'),$('mobile-hint')],enabled=>{
 if(enabled)hint();
 else if(!awaiting){view.guidance=null;view.drawOverlays();}
});
const opening=section==='openings'?openingCards():null;
$('restart').onclick=restartLesson;
$('mobile-restart').onclick=restartLesson;
$('result').onclick=()=>lastResult?.();
$('reconnect').onclick=reconnect;
if($('search'))$('search').oninput=library;
if(section==='openings'){for(const id of ['side','depth'])$(id).onchange=restartLesson;$('autoplay-stop').onclick=()=>{autoplay?.cancel();$('autoplay').hidden=true;status('Round complete. Restart when ready.');};}
ChessilLearningNavigation.mount(app,'learning');
document.addEventListener('chessil:preferences',()=>{view.drawOverlays();if(engineSignature&&signature()!==engineSignature){generation++;dropEngine();busy=false;if(!awaiting&&!ended)turn();}else opening?.show();});
window.addEventListener('pagehide',()=>{autoplay?.cancel();generation++;clearTimeout(openingTimer);dropEngine();clearGuide();view.cancel();});window.addEventListener('pageshow',event=>{if(event.persisted&&lesson)select(lesson);});
// Read-only diagnostic snapshot is useful for accessibility and integration tests.
window.ChessilLearning={snapshot:()=>({lesson:lesson?.id,fen,side,moves:moves.slice(),busy,awaiting:!!awaiting,ended})};
(async()=>{try{await ChessilPreferences.ready;const response=await fetch('/api/training/curriculum');if(!response.ok)throw Error('Lessons could not load.');const data=await response.json();lessons=section==='openings'?[{id:'opening-drill',fen:initial,goal:'hold'}]:data.courses[section];
 try{const saved=await fetch('/api/training/progress');if(saved.ok){const state=await saved.json();account=!!state.account;progress=account?state.progress||{}:JSON.parse(localStorage.getItem(storage)||'{}');}}catch(_){account=null;}
 const id=new URL(location.href).searchParams.get('lesson');select(lessons.find(l=>l.id===id)||lessons[0]);
 }catch(error){status(error.message||'Lessons could not load. Refresh to retry.');}})();
},{once:true});
