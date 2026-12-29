/* Shared engine/book tools for post-game review and the standalone study board.
 * Game exploration never mutates authoritative history; the study adapter owns
 * its local variation tree. Both use the same engine lifecycle and UI. */
(()=>{
'use strict';
const study=!!window.ChessilStudy;if(!study)return;
const reviewGame=!!new URLSearchParams(location.search).get('game'),freeStudy=!reviewGame;
const initial='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
let panel,bookPanel,tools,engine,positions=[],history=[],scores=new Map(),findings=[],opened=false,engineReady=false,token=0,selected=-1,position=initial,exploring=false,autoplay=true,autoplayRun=null,scanning=false,internal=false,viewEpoch=0,suggestionView=false,guide=null,perspective='both',engineLoading=false,processed=new Set(),engineConfig='';
let bookCard,explorationOrigin=null,playing=false,freshSearch=null,lineView;
const {magnitude,whiteScore,scoreText,san,pvText,iconButton}=ChessilEngineCards;
const engineSignature=settings=>JSON.stringify(Object.fromEntries(['engine','network','policy','multiPV','hash','threads'].map(key=>[key,settings[key]])));
const moveScores=new Map(),bookEvaluated=new Set();
const stablePlan=new ChessilStablePlan();let planArrows=[],threat=null,guidancePosition='',planTimer;
function original(ply){if(reviewGame)return ChessilStudy.selectOriginal(ply);gamereplay(ply,true);return true;}
const $=id=>document.getElementById('analysis-'+id);
const status=value=>{$('status').textContent=value;panel.classList.toggle('engine-error',/unavailable|timed out|retry|failed|could not|paused after/i.test(value));};
function cancelCountdown(){autoplayRun?.cancel();autoplayRun=null;$('countdown').hidden=true;}
function pause(){autoplay=false;cancelCountdown();controls();}
const included=item=>perspective==='both'||(item.ply%2?'w':'b')===perspective;
function adjacent(direction){for(let i=selected+direction;i>=0&&i<findings.length;i+=direction)if(included(findings[i]))return i;return -1;}
function controls(){if(!panel)return;const active=engineReady||engineLoading;const control=(id,symbol,label)=>{const el=$(id);el.innerHTML=ChessilIcons.svg(symbol);el.setAttribute('aria-label',label);el.title=label;};control('engine-toggle',active?'stop':'play',active?'Stop engine':'Start engine');$('engine-toggle').setAttribute('aria-pressed',String(active));control('autoplay',autoplay?'pause':'play',autoplay?'Pause review':'Play backward');$('autoplay').setAttribute('aria-pressed',String(autoplay));$('previous').disabled=adjacent(-1)<0;$('next').disabled=adjacent(1)<0;}

function schedule(){
 if(freeStudy)return;
 if(!opened||!autoplay||autoplayRun)return;
 if(a1ti===0&&!suggestionView){cancelCountdown();autoplay=false;controls();return;}
 if(!suggestionView&&!scores.has(positions[a1ti-1]))return;
 $('countdown').hidden=false;
 autoplayRun=ChessilTiming.start($('countdown'),{seconds:suggestionView?5:1.4,label:'Previous move',format:n=>n+'s',onFinish:()=>{autoplayRun=null;if(!opened||!autoplay)return;
  if(suggestionView){clearGuide();showActual(a1ti);}
  else {const index=findings.findIndex(item=>item.ply===a1ti&&included(item));if(index>=0)reveal(index);else showActual(a1ti-1);}
  schedule();
 }});
}
function showActual(ply){clearGuide();internal=true;const restored=original(ply);internal=false;if(!restored)return;exploring=false;position=positions[a1ti];viewEpoch++;annotate(null);$('alternatives').replaceChildren();$('explanation').textContent=a1ti?'Position after move '+Math.ceil(a1ti/2)+'.':'Starting position. Review complete.';renderDetails();if(engineReady)queuePosition();}
function orientReview(side){boardView.setOrientation(side);}
function changePerspective(){
 perspective=$('perspective').value;pause();selected=-1;if(ChessilStudy.inVariation())renderDetails();else showActual(a1ti);
 findings.forEach(item=>{const entry=movesList.querySelector(`move-entry[ply="${item.ply}"]`),marker=entry?.querySelector('.analysis-marker');if(marker)marker.hidden=!included(item);if(entry){if(included(item))entry.dataset.analysis=item.type;else delete entry.dataset.analysis;}});
 const orientation=perspective==='both'?(playerside==='b'?'b':'w'):perspective;
 orientReview(orientation);renderDetails();threatFor='';if(engineReady)queuePosition();
}
function clearGuide(){guide?.close();guide=null;suggestionView=false;movesList?.querySelectorAll('.analysis-marker[aria-current]').forEach(el=>el.removeAttribute('aria-current'));}
function annotate(finding){boardView.annotations=finding?[{square:history[finding.ply-1].slice(0,2),type:'error'},{square:history[finding.ply-1].slice(2,4),type:'error'},...finding.alternatives[0].pv[0].match(/.{2}/g).slice(0,2).map(square=>({square,type:'suggestion'}))]:[];boardView.drawOverlays();}
function evalDisplay(){
 const score=scores.get(position)?.[0],white=score?whiteScore(score,position):0,sign=perspective==='b'?-1:1;
 $('score').textContent=score?scoreText(score,sign===1?position:position.replace(/ [wb] /,position.split(' ')[1]==='w'?' b ':' w ')):'—';
 const explanation=score?.kind==='mate'?'Forced checkmate (M shows the number of moves).':'Advantage in pawn equivalents. Positive favors '+(perspective==='b'?'Black':'White')+'; negative favors '+(perspective==='b'?'White':'Black')+'.';
 $('score').title=explanation;$('eval').title=explanation;
 const percent=score?Math.max(1,Math.min(99,50+50*Math.tanh(white/500))):50;$('eval-white').style.width=(sign===1?percent:100-percent)+'%';$('eval-white').style.background=perspective==='b'?'var(--piece-black)':'var(--piece-white)';$('eval').style.background=perspective==='b'?'var(--piece-white)':'var(--piece-black)';$('eval').setAttribute('aria-label',score?(perspective==='b'?'Black':'White')+' evaluation '+$('score').textContent:'Evaluation available after the game');
 const result=ChessilWdl.render($('wdl'),{score,fen:position,perspective});
 $('q').textContent=result.q===null?'—':(result.q>0?'+':'')+result.q.toFixed(2);
 $('q').title='Expected outcome: win minus loss (−1 to +1)';
}

const bookDisplay=()=>{
 if(!bookCard)return;
 const fresh=engineReady&&freshSearch?.fen===position&&freshSearch.epoch===viewEpoch&&freshSearch.run===token;
 return bookCard.render({positions:[...ChessilStudy.positions().slice(0,a1ti),position],lines:moveScores.has(position)?[...moveScores.get(position).values()]:scores.get(position)||[],current:fresh?freshSearch.lines:[],perspective});
};
function guidance(){
 clearTimeout(planTimer);
 const settings=ChessilPreferences.get().analysis,score=scores.get(position)?.[0],side=perspective==='both'?position.split(' ')[1]:perspective,identity=position+'|'+side;
 if(guidancePosition!==identity){guidancePosition=identity;stablePlan.reset();planArrows=[];threat=null;}
 if(settings.plan&&score){const stable=stablePlan.observe(position,score.pv,side,score.depth);if(stable.length)planArrows=stable;else if(engineReady&&stablePlan.wait)planTimer=setTimeout(guidance,stablePlan.wait);}else planArrows=[];
 if(!settings.threat||threat?.best!==score?.pv[0])threat=null;boardView.setArrows(planArrows);boardView.setThreat(threat?.move);
 for(const [id,enabled] of [['plan-toggle',settings.plan],['threat-toggle',settings.threat]])if($(id)){$(id).setAttribute('aria-pressed',String(enabled));$(id).classList.toggle('is-active',enabled);}
}
function decorateHistory(){for(const item of findings){const entry=movesList?.querySelector(`move-entry[ply="${item.ply}"]`);if(!entry)continue;if(included(item))entry.dataset.analysis=item.type;else delete entry.dataset.analysis;if(entry.querySelector('.analysis-marker'))continue;const marker=document.createElement('button');marker.type='button';marker.className='analysis-marker';marker.dataset.ply=item.ply;marker.textContent=item.symbol;marker.title=item.description;marker.hidden=!included(item);marker.setAttribute('aria-label','Review suggestion before '+san(history[item.ply-1],positions[item.ply-1]));marker.onclick=event=>{event.stopPropagation();pause();reveal(findings.indexOf(item));};entry.append(marker);}}
const linesDisplay=()=>lineView.render(scores.get(position)||[],position,perspective);
function renderDetails(){decorateHistory();evalDisplay();linesDisplay();bookDisplay();controls();guidance();}
function reveal(index){if(index<0||index>=findings.length)return;cancelCountdown();clearGuide();selected=index;const item=findings[index],move=history[item.ply-1];internal=true;const restored=original(item.ply-1);internal=false;if(!restored)return;position=positions[item.ply-1];exploring=false;viewEpoch++;annotate(item);
 suggestionView=true;
 const explanation=`${Math.ceil(item.ply/2)}${item.ply%2?'.':'…'} ${san(move,position)} ${item.symbol} — ${item.description} Try ${san(item.alternatives[0].pv[0],position)}.`;
 $('explanation').textContent=explanation;
 const marker=movesList.querySelector(`.analysis-marker[data-ply="${item.ply}"]`);marker?.setAttribute('aria-current','step');if(marker){const outer=movesList.getBoundingClientRect(),inner=marker.getBoundingClientRect();if(inner.right>outer.right)movesList.scrollLeft+=inner.right-outer.right;else if(inner.left<outer.left)movesList.scrollLeft+=inner.left-outer.left;}
 const target=document.querySelector(`cg-board square.annotation-suggestion[data-square="${item.alternatives[0].pv[0].slice(2,4)}"]`);
 guide=ChessilHighlight.show(target,{text:explanation,actions:false,placement:'bottom',subtle:true,areas:[...document.querySelectorAll('cg-board square.annotation-suggestion')]});
 $('alternatives').replaceChildren();for(const line of item.alternatives){const b=document.createElement('button');b.type='button';b.className='engine-line';b.textContent=pvText(line.pv,position);b.onclick=()=>play(line.pv[0]);$('alternatives').append(b);}renderDetails();if(engineReady)queuePosition();schedule();}
async function evaluate(fen,options){const legal=mg(fen);if(!legal.length)return [{kind:incheck(fen)?'mate':'cp',value:0,depth:0,pv:[]}];return engine.search(fen,options);}
async function play(move){if(!opened)return;pause();clearGuide();if(reviewGame&&explorationOrigin===null)explorationOrigin=a1ti;playing=true;try{ChessilStudy.play(move);}finally{playing=false;}}
async function scan(run){
 scanning=true;let after=scores.get(positions.at(-1))||await evaluate(positions.at(-1),{history});if(run!==token)return;scores.set(positions.at(-1),after);
 for(let ply=history.length;ply>0;ply--){if(run!==token)return;const beforeFen=positions[ply-1];if(processed.has(ply)){after=scores.get(beforeFen);continue;}const before=scores.get(beforeFen)||await evaluate(beforeFen,{history:history.slice(0,ply-1)});if(run!==token)return;scores.set(beforeFen,before);
  const mover=beforeFen.split(' ')[1]==='w'?1:-1;let loss=(whiteScore(before[0],beforeFen)-whiteScore(after[0],positions[ply]))*mover;const played=history[ply-1];
  if(loss>=100&&before[0].pv[0]!==played){const forced=await evaluate(beforeFen,{multiPV:1,nodes:180000,movetime:1000,searchmoves:[played],history:history.slice(0,ply-1)});if(run!==token)return;loss=magnitude(before[0])-magnitude(forced[0]);
   const alternatives=before.filter(line=>line.pv[0]!==played&&magnitude(before[0])-magnitude(line)<100).slice(0,2);
   const judgment=ChessilAnalysisJudgment.judge(before[0],forced[0],loss);
   if(judgment&&alternatives.length){const item={ply,loss,...judgment,alternatives};findings.push(item);const entry=movesList.querySelector(`move-entry[ply="${ply}"]`);if(entry){
    entry.dataset.analysis=item.type;
    const marker=document.createElement('button');marker.type='button';marker.className='analysis-marker';marker.dataset.ply=ply;marker.textContent=item.symbol;marker.hidden=!included(item);if(!included(item))delete entry.dataset.analysis;marker.title=item.description;marker.setAttribute('aria-label','Review suggestion before '+san(played,beforeFen));marker.onclick=event=>{event.stopPropagation();if(!opened)return;pause();reveal(findings.indexOf(item));};entry.append(marker);
   }
    controls();
   }

  }
  processed.add(ply);after=before;$('progress').value=history.length-ply+1;status(`Reviewed ${history.length-ply+1} of ${history.length} moves, working backward.`);if(!exploring)renderDetails();schedule();
 }
 if(run!==token)return;scanning=false;status(`Review complete · ${findings.filter(item=>item.outcome).length} outcome-changing mistakes · ${findings.filter(item=>!item.outcome).length} suggestions.`);if(!findings.length)$('explanation').textContent='No significant improvement found in this review. Explore the game or opening book.';controls();if(engineReady)queuePosition();
}
async function open(review=true){
 if(!ChessilStudy.ready)return;
 if(opened){if(review){autoplay=!freeStudy;await startEngine();}return;}
 if(!study&&(!gamefinished||stat<1||stat>8||!uci.length))return;
 opened=true;engineReady=false;exploring=false;const run=++token;history=reviewGame?ChessilStudy.source().moves:uci.slice();positions=[initial];for(const move of history)positions.push(ucifen(move,positions.at(-1),boardgen(positions.at(-1)),{}).f);
 processed=new Set();scores=new Map();findings=[];movesList.querySelectorAll('.analysis-marker').forEach(el=>el.remove());movesList.querySelectorAll('[data-analysis]').forEach(entry=>{delete entry.dataset.analysis;entry.removeAttribute('title');entry.removeAttribute('aria-label');});selected=-1;autoplay=review&&!freeStudy;scanning=review&&!freeStudy;perspective=playerside==='w'||playerside==='b'?playerside:'both';$('perspective').value=perspective;orientReview(perspective==='both'?(playerside==='b'?'b':'w'):perspective);position=positions[a1ti];panel.hidden=false;bookPanel.hidden=false;tools.hidden=false;document.body.classList.add('analysis-open');
 boardView.state=()=>({fen:ChessilStudy.position(),moves:mg(ChessilStudy.position()),turn:ChessilStudy.position().split(' ')[1],side:ChessilStudy.position().split(' ')[1],connected:opened,finished:false,watcher:false});boardView.submit=move=>{queueMicrotask(()=>play(move));return true;};
 showActual(review&&!freeStudy?history.length:a1ti);$('progress').max=history.length;$('progress').value=0;$('explanation').textContent='Reviewing from the end. Review moments appear between the recorded moves.';$('alternatives').replaceChildren();status('Loading local Stockfish and neural network…');controls();
 ChessilEngineCards.loadNames().then(bookDisplay);await startEngine();

}
let engineLimitTimer,idlePosition='',idleSince=0,idleMinutes;
// Only a changed board position resets inactivity; engine updates and pointer
// motion do not keep a forgotten search alive. General and inline options agree.
function armEngineIdle(reset=false){
 clearTimeout(engineLimitTimer);const minutes=ChessilPreferences.get().analysis.idleMinutes;
 if(reset||idlePosition!==position){idleSince=Date.now();idlePosition=position;}
 idleMinutes=minutes;if(!engineReady||!minutes)return;
 engineLimitTimer=setTimeout(()=>stopEngine('Analysis paused after '+minutes+' minutes without a position change. Press Start to continue.'),Math.max(0,minutes*60000-(Date.now()-idleSince)));
}
let studySearching=false,studyQueued=false,threatFor='',threatRefreshTimer,threatCandidate='';
function queuePosition(){armEngineIdle();clearTimeout(threatRefreshTimer);threatRefreshTimer=null;engine?.interruptContinuous();studyQueued=true;evaluateStudy();}
function refreshThreat(fen,lines,epoch,run){
 const settings=ChessilPreferences.get().analysis,side=perspective==='both'?fen.split(' ')[1]:perspective,move=lines[0]?.pv[0],candidate=fen+'|'+side+'|'+move;
 if(!settings.threat||!move||lines[0].depth<8||candidate===threatFor)return;
 if(threatRefreshTimer&&candidate===threatCandidate)return;clearTimeout(threatRefreshTimer);threatCandidate=candidate;
 threatRefreshTimer=setTimeout(()=>{threatRefreshTimer=null;if(run===token&&epoch===viewEpoch&&engineReady&&ChessilPreferences.get().analysis.threat&&scores.get(fen)?.[0]?.pv[0]===move)queuePosition();},1000);
}
async function evaluateStudy(){
 if(!engineReady||!opened||document.hidden)return;studyQueued=true;if(studySearching)return;studySearching=true;const run=token;
 try{while(studyQueued&&engineReady&&opened&&run===token){studyQueued=false;const current=position,epoch=viewEpoch,legal=mg(current);status('Evaluating position…');
 const retain=lines=>{if(!moveScores.has(current)){if(moveScores.size>=128){const oldest=moveScores.keys().next().value;moveScores.delete(oldest);bookEvaluated.delete(oldest);}moveScores.set(current,new Map());}const saved=moveScores.get(current);for(const line of lines)if(line.pv[0])saved.set(line.pv[0],line);};
 const progress=(lines,continuous=false)=>{if(run!==token||epoch!==viewEpoch)return;retain(lines);freshSearch={fen:current,epoch,run,lines:lines.slice(0,ChessilPreferences.get().analysis.multiPV)};scores.set(current,lines);renderDetails();if(continuous)refreshThreat(current,lines,epoch,run);};
 let lines=scores.get(current)||[];if(!bookEvaluated.has(current)||scanning){lines=await evaluate(current,{multiPV:bookEvaluated.has(current)?ChessilPreferences.get().analysis.multiPV:Math.max(1,legal.length),nodes:180000,movetime:900,onUpdate:progress});if(run!==token)return;if(epoch!==viewEpoch)continue;retain(lines);if(moveScores.get(current).size>=legal.length)bookEvaluated.add(current);freshSearch={fen:current,epoch,run,lines:lines.slice(0,ChessilPreferences.get().analysis.multiPV)};scores.set(current,lines);renderDetails();status('Position evaluated · depth '+lines[0].depth);}
 const settings=ChessilPreferences.get().analysis,side=perspective==='both'?current.split(' ')[1]:perspective,best=lines[0];
 const threatKey=current+'|'+side+'|'+best?.pv[0];if(settings.threat&&threatFor!==threatKey&&best?.pv[0]){threatFor=threatKey;const probe=ChessilAnalysisGuidance.probe(current,best.pv[0],side);if(probe){const reply=await evaluate(probe,{multiPV:1,nodes:50000,movetime:250});if(run!==token)return;if(epoch===viewEpoch&&ChessilAnalysisGuidance.improves(best,reply[0])){threat={best:best.pv[0],move:reply[0].pv[0]};guidance();}}}
 if(epoch===viewEpoch&&!scanning&&legal.length&&!studyQueued){status('Analyzing position…');await evaluate(current,{multiPV:ChessilPreferences.get().analysis.multiPV,infinite:true,onUpdate:lines=>progress(lines,true)});if(run!==token)return;} }
 }catch(error){if(run===token&&engineReady)status(error.message);}
 finally{studySearching=false;if(studyQueued&&engineReady&&opened)evaluateStudy();}
}
function stopEngine(message='Engine stopped. Book exploration and saved evaluations remain available.'){clearTimeout(engineLimitTimer);clearTimeout(threatRefreshTimer);threatRefreshTimer=null;clearTimeout(planTimer);studyQueued=false;boardView.setArrows([]);boardView.setThreat();token++;viewEpoch++;engine?.close();engineReady=false;engineLoading=false;scanning=false;pause();status(message);controls();bookDisplay();}
async function startEngine(){
 if(!opened||engineReady||engineLoading)return;
 const settings=ChessilPreferences.get().analysis,signature=engineSignature(settings);
 if(engineConfig&&signature!==engineConfig){scores.clear();moveScores.clear();bookEvaluated.clear();processed.clear();findings=[];selected=-1;movesList.querySelectorAll('.analysis-marker').forEach(el=>el.remove());movesList.querySelectorAll('[data-analysis]').forEach(el=>delete el.dataset.analysis);$('progress').value=0;clearGuide();annotate(null);}
 engineConfig=signature;const run=++token;engineLoading=true;engine=new ChessilLocalEngine();status('Starting local engine…');controls();
 try{const manifest=await engine.load(settings);if(run!==token)return;engineLoading=false;engineReady=true;armEngineIdle(true);updateEngineName();renderDetails();
  if(reviewGame)scan(run).catch(error=>{if(run===token&&engineReady){scanning=false;status(error.message);}});
  queuePosition();
 }catch(error){if(run===token){engineLoading=false;scanning=false;engineReady=false;status(error.message+' Press Start engine to retry.');pause();engine?.close();controls();}}
}

const updateEngineName=()=>ChessilEngineCards.engineName(()=>engineReady?engine:null);
function returnToGame(){pause();exploring=false;const ply=explorationOrigin??(suggestionView?findings[selected].ply:a1ti);explorationOrigin=null;clearGuide();original(ply);}
function update(){if(panel&&!opened&&ChessilStudy.ready)open(false);}

document.addEventListener('DOMContentLoaded',()=>{
 if(!document.querySelector('moves-panel'))return;
 panel=ChessilEngineCards.engine({actions:`${iconButton('plan-toggle','plan','Show stable plan')}${iconButton('threat-toggle','threat','Show immediate threat')}`,view:`<div class="analysis-view-options"><label class="ui-field" for="analysis-perspective">Point of view<select id="analysis-perspective" aria-label="Point of view"><option value="w">White</option><option value="b">Black</option><option value="both">Both sides</option></select></label><button id="study-flip" data-board-flip type="button" class="ui-icon-button analysis-icon" aria-label="Flip board" title="Flip board">${ChessilIcons.svg('flip')}</button></div>`});
 bookCard=new ChessilEngineCards.Book(play);bookPanel=bookCard.panel;lineView=new ChessilEngineCards.Lines(panel,play);
 tools=document.createElement('div');tools.className='board-tools';tools.hidden=true;tools.append(panel,bookPanel);document.querySelector('.round__app').append(tools);

 const review=document.createElement('section');review.className='review-tools';review.setAttribute('aria-label','Review controls');review.innerHTML=`<div class="analysis-controls">${iconButton('previous','previous','Previous review moment')}${iconButton('autoplay','play','Play backward')}${iconButton('next','next','Next review moment')}${iconButton('return','return','Return to game position')}</div><progress id="analysis-progress" class="ui-progress" max="1" value="0" aria-label="Review progress"></progress><div id="analysis-countdown" hidden><span data-countdown></span><div class="ui-meter"><span class="ui-meter-fill"></span></div></div><p id="analysis-explanation" class="analysis-sr-only"></p><div id="analysis-alternatives"></div>`;
 document.querySelector('.study-actions').prepend(review);
 const evaluation=document.createElement('div');evaluation.className='board-evaluation';evaluation.setAttribute('aria-label','Position evaluation');evaluation.innerHTML='<strong id="analysis-score">—</strong><span id="analysis-q" class="analysis-q">—</span><div id="analysis-eval" class="analysis-eval" role="img" aria-label="Position evaluation"><span id="analysis-eval-white"></span></div><div id="analysis-wdl"></div>';document.querySelector('.round__app').append(evaluation);
 
 $('plan-toggle').onclick=()=>{ChessilPreferences.update({analysis:{plan:!ChessilPreferences.get().analysis.plan}});if(engineReady)queuePosition();};$('threat-toggle').onclick=()=>{threatFor='';ChessilPreferences.update({analysis:{threat:!ChessilPreferences.get().analysis.threat}});if(engineReady)queuePosition();};
 $('engine-toggle').onclick=()=>engineReady||engineLoading?stopEngine():startEngine();$('perspective').onchange=changePerspective;$('previous').onclick=()=>{pause();reveal(adjacent(-1));};$('next').onclick=()=>{pause();reveal(adjacent(1));};$('autoplay').onclick=()=>{if(autoplay)pause();else{autoplay=true;controls();if(a1ti===0)showActual(history.length);schedule();}};$('return').onclick=returnToGame;
 updateEngineName();
 history=uci.slice();positions=ChessilStudy.positions();position=positions[a1ti];if(freeStudy){review.hidden=true;review.querySelector('.analysis-controls').hidden=true;$('progress').hidden=true;}controls();update();renderDetails();

});
document.addEventListener('chessil:game-state',update);
document.addEventListener('chessil:study-loaded',()=>{history=uci.slice();positions=ChessilStudy.positions();position=positions[a1ti];update();renderDetails();if(new URLSearchParams(location.search).get('review')==='1')open();});
let guidanceSettings='';
document.addEventListener('chessil:book-updated',()=>{if(bookCard)bookCard.selected='';if(opened)bookDisplay();});
document.addEventListener('chessil:engine-updated',()=>{engineConfig='updated';if(engineReady||engineLoading){stopEngine();startEngine();}});
document.addEventListener('chessil:preferences',()=>{const settings=ChessilPreferences.get().analysis,flags=JSON.stringify([settings.plan,settings.threat]),changed=guidanceSettings!==flags;guidanceSettings=flags;if(panel){updateEngineName();if(opened)guidance();}if(opened&&bookCard.selected!==settings.book)bookDisplay();if(opened&&idleMinutes!==settings.idleMinutes)armEngineIdle();if(opened&&engineConfig!==engineSignature(settings)){const running=engineReady||engineLoading;stopEngine();if(running)startEngine();}else if(opened&&engineReady&&changed){threatFor='';queuePosition();}});
document.addEventListener('chessil:review',()=>{if(internal||!panel)return;if(!opened){if(freeStudy){history=uci.slice();positions=ChessilStudy.positions();}position=ChessilStudy.position();return;}pause();if(!playing)explorationOrigin=null;exploring=ChessilStudy.inVariation();if(freeStudy){history=uci.slice();positions=ChessilStudy.positions();}position=ChessilStudy.position();viewEpoch++;clearGuide();annotate(null);$('alternatives').replaceChildren();renderDetails();if(engineReady)queuePosition();});
document.addEventListener('chessil:history-rendered',()=>{decorateHistory();if(suggestionView&&findings[selected])movesList.querySelector(`.analysis-marker[data-ply="${findings[selected].ply}"]`)?.setAttribute('aria-current','step');guide?.update();});
let resumeAfterHidden=false;document.addEventListener('visibilitychange',()=>{if(document.hidden){resumeAfterHidden=engineReady||engineLoading;if(resumeAfterHidden)stopEngine();}else if(resumeAfterHidden){resumeAfterHidden=false;startEngine();}});

function step(direction){
 pause();
 if(suggestionView){const ply=findings[selected].ply;clearGuide();original(direction>0?ply:ply-1);return;}
 const target=direction>0?a1ti+1:a1ti,index=findings.findIndex(item=>item.ply===target&&included(item));
 if(index>=0)reveal(index);else original(a1ti+direction);
}
document.addEventListener('keydown',event=>{
 if(freeStudy||ChessilStudy.inVariation()||!opened||panel.hidden||event.defaultPrevented||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||document.querySelector('dialog[open]')||event.target.closest?.('input,textarea,select,[contenteditable]'))return;
 if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();event.stopImmediatePropagation();step(event.key==='ArrowRight'?1:-1);}
},true);
document.addEventListener('click',event=>{
 if(freeStudy||ChessilStudy.inVariation()||!opened||panel.hidden)return;const button=event.target.closest('#sb,#fw');if(!button)return;event.preventDefault();event.stopPropagation();step(button.id==='fw'?1:-1);
},true);
window.addEventListener('pagehide',()=>{guide?.close();clearTimeout(planTimer);clearTimeout(engineLimitTimer);clearTimeout(threatRefreshTimer);token++;engine?.close();autoplayRun?.cancel();if(study){engineReady=false;engineLoading=false;controls();}});
})();
