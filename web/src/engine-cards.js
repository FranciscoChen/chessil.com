/* The Engine and Book cards, shared by analysis and opening practice. */
window.ChessilEngineCards=(()=>{
'use strict';
const $=id=>document.getElementById('analysis-'+id);
const key=fen=>{const fields=fen.split(' ').slice(0,4);if(fields[3]!=='-'&&!mg(fen).some(move=>move.slice(2,4)===fields[3]&&boardgen(fen)[move.slice(0,2)].p==='p'&&move[0]!==move[2]))fields[3]='-';return fields.join(' ');};
const magnitude=score=>score.kind==='mate'?(score.value>0?100000-Math.min(99,score.value)*100:score.value<0?-100000+Math.min(99,-score.value)*100:-100000):score.value;
const whiteScore=(score,fen)=>magnitude(score)*(fen.split(' ')[1]==='w'?1:-1);
const scoreText=(score,fen)=>{if(!score)return '—';const sign=fen.split(' ')[1]==='w'?1:-1;if(score.kind==='mate')return (whiteScore(score,fen)>=0?'':'−')+'M'+Math.abs(score.value);const value=score.value*sign/100;return (value>0?'+':'')+value.toFixed(2);};
function san(move,fen){try{return gensanbase(move,boardgen(fen),fen,mg(fen));}catch(_){return move;}}
function pvText(pv,fen){const out=[];for(const move of pv.slice(0,8)){if(!mg(fen).includes(move))break;out.push(san(move,fen));fen=ucifen(move,fen,boardgen(fen),{}).f;}return out.join(' ');}
const iconButton=(id,name,label)=>`<button id="analysis-${id}" type="button" class="ui-icon-button analysis-icon" aria-label="${label}" title="${label}">${ChessilIcons.svg(name)}</button>`;
// The scores read from one side: White's by default, Black's when practising Black.
const sideText=(score,fen,side)=>scoreText(score,side==='b'?fen.replace(/ [wb] /,fen.split(' ')[1]==='w'?' b ':' w '):fen);
let names={},namesRequest;
function loadNames(){return namesRequest||=fetch('/engine/openings.json',{cache:'force-cache'}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(data=>{names=data;}).catch(()=>{namesRequest=null;});}
// [ECO, name] of the last named position on the way here.
function opening(positions){for(let ply=positions.length-1;ply>=0;ply--){const found=names[key(positions[ply])]?.names[0];if(found)return found;}return null;}
function engine({actions='',view=''}={}){
 const panel=document.createElement('section');panel.id='analysis-panel';panel.className='analysis-panel engine-card';panel.setAttribute('aria-label','Engine');panel.innerHTML=`<div class="engine-toolbar">${iconButton('engine-toggle','play','Start engine')}${actions}<span class="engine-identity"><span id="analysis-engine-name" class="engine-name"></span><span id="analysis-metrics" class="engine-metrics"></span></span><button id="analysis-options-toggle" type="button" class="ui-icon-button analysis-icon" aria-label="Analysis options" title="Analysis options" aria-expanded="false" aria-controls="analysis-options">${ChessilIcons.svg('options')}</button></div><div id="analysis-options" class="engine-options-reveal" inert><div class="engine-options-clip">${view}<div id="analysis-options-fields"></div><a id="analysis-source" class="analysis-source-link" href="/en/engine-source">View source</a></div></div><p id="analysis-status" class="analysis-sr-only" role="status"></p><div id="analysis-lines" aria-label="Engine variations"></div><button id="analysis-lines-toggle" type="button" class="engine-expand ui-icon-button" aria-label="Expand engine variations" aria-expanded="false" aria-controls="analysis-lines">${ChessilIcons.svg('chevron')}</button>`;
 const $=id=>panel.querySelector('#analysis-'+id);let optionsRendered=false;
 $('options-toggle').disabled=true;ChessilPreferences.ready.then(()=>{$('options-toggle').disabled=false;});
 $('options-toggle').onclick=()=>{const expanded=$('options-toggle').getAttribute('aria-expanded')!=='true';$('options-toggle').setAttribute('aria-expanded',String(expanded));$('options').classList.toggle('is-expanded',expanded);$('options').inert=!expanded;if(expanded&&!optionsRendered){optionsRendered=true;ChessilPreferences.renderEngineOptions($('options-fields'),{compact:true}).then(success=>{if(!success)optionsRendered=false;});}};
 return panel;
}
async function engineName(running){
 await ChessilPreferences.ready;
 const settings=ChessilPreferences.get().analysis;
 const active=running();
 const id=active?.engineId||settings.engine;
 const policy=active?.policyId||settings.policy;
 const query=new URLSearchParams({engine:id,policy,threads:String(active?.settings.threads||settings.threads)});
 if(active?.manifest.simd===false)query.set('variant','scalar');
 $('source').href='/'+(document.documentElement.lang||'en')+'/engine-source?'+query;
 try{
  const catalog=await ChessilPreferences.engineCatalog();
  const latest=ChessilPreferences.get().analysis;
  if(active!==running()||(!active&&(latest.engine!==id||latest.policy!==policy)))return;
  const selected=catalog.engines.find(item=>item.id===id);
  const name=active?.engineName||(selected&&ChessilPreferences.engineBuild(selected,policy).name)||id;
  $('book-engine-label').textContent=name.replace(/^Stockfish\s+(\S+).*$/,'SF $1');
  $('engine-name').textContent=name;$('engine-name').title=name;
 }catch(_){$('engine-name').textContent=id;}
}
class Lines{
 constructor(panel,play){this.panel=panel;this.play=play;this.rows=new Map();this.lines=[];this.expanded=false;this.compact=matchMedia('(max-width:900px)');panel.querySelector('#analysis-lines-toggle').onclick=()=>{this.expanded=!this.expanded;this.show();};this.compact.addEventListener('change',()=>this.show());}
 render(lines,position,perspective){this.lines=lines;this.position=position;this.perspective=perspective;this.show();}
 show(){
  if(!this.position)return;
  const settings=ChessilPreferences.get().analysis,lines=this.lines.slice(0,settings.multiPV),{position,perspective}=this,visible=this.expanded?settings.multiPV:Math.min(settings.multiPV,this.compact.matches?1:3);
 this.panel.style.setProperty('--engine-visible-lines',visible);const toggle=$('lines-toggle');toggle.hidden=!lines.some(line=>line.pv.length)||settings.multiPV<=(this.compact.matches?1:3);toggle.setAttribute('aria-expanded',String(this.expanded));toggle.setAttribute('aria-label',this.expanded?'Collapse engine variations':'Expand engine variations');
 const current=lines[0],nodes=current?.nodes||0;const count=nodes>=1000000?(nodes/1000000).toFixed(1)+'M':nodes>=1000?Math.round(nodes/1000)+'k':String(nodes);
 $('metrics').textContent=current?'d'+current.depth+' · '+count:'';$('metrics').title=current?'Depth '+current.depth+' · '+nodes.toLocaleString()+' nodes':'';
 const keep=new Set();for(const line of lines){if(!line.pv.length)continue;const move=line.pv[0];keep.add(move);let row=this.rows.get(move);if(!row){const button=document.createElement('button'),value=document.createElement('strong'),moves=document.createElement('span');button.type='button';button.className='engine-line';button.append(value,moves);button.onclick=()=>this.play(move);row={button,value,moves};this.rows.set(move,row);}
 const text=scoreText(line,perspective==='b'?position.replace(/ [wb] /,position.split(' ')[1]==='w'?' b ':' w '):position),moves=pvText(line.pv,position);if(row.value.textContent!==text)row.value.textContent=text;if(row.moves.textContent!==moves)row.moves.textContent=moves;row.button.title=text+' '+moves;
 }
 for(const [move,row] of this.rows)if(!keep.has(move)){row.button.remove();this.rows.delete(move);}let before=$('lines').firstElementChild;for(const line of lines){const row=this.rows.get(line.pv[0]);if(!row)continue;if(row.button===before)before=before.nextElementSibling;else $('lines').insertBefore(row.button,before);}
 }
}
function bookNameTooltip(){
 const name=$('book-name'),eco=$('book-eco');if(!name?.isConnected)return;
 const rect=name.getBoundingClientRect(),wrapped=rect.height>parseFloat(getComputedStyle(name).lineHeight)+1||rect.top>eco.getBoundingClientRect().top+2;
 if(name.textContent&&wrapped){name.title=name.textContent;name.setAttribute('role','button');name.tabIndex=0;}else{window.ChessilTooltip?.close(name);name.removeAttribute('title');name.removeAttribute('role');name.removeAttribute('tabindex');name.removeAttribute('aria-expanded');}
}
class Book{
 constructor(play){
  this.play=play;this.epoch=0;
  const panel=this.panel=document.createElement('section');panel.id='analysis-book-panel';panel.className='book-panel';panel.setAttribute('aria-label','Opening book');panel.innerHTML='<header id="analysis-book-header" class="book-header" title=""><span class="book-opening"><span id="analysis-book-eco"></span><span id="analysis-book-name" data-tap-tooltip></span></span><span id="analysis-book-prior-label" class="book-source-label">Lc0</span><span id="analysis-book-engine-label" class="book-source-label"></span></header><div id="analysis-book-moves" aria-label="Book moves"></div><small id="analysis-book-note" role="status"></small>';
  const observer=new ResizeObserver(bookNameTooltip);observer.observe(panel.querySelector('.book-opening'));window.addEventListener('pagehide',()=>observer.disconnect(),{once:true});
 }
 // The book chosen in the options. False when the catalog cannot be read.
 async open(){
  const catalog=await ChessilPreferences.engineCatalog().catch(()=>null);if(!catalog)return false;
  const chosen=catalog.books.find(item=>item.id===ChessilPreferences.get().analysis.book)||catalog.books[0];
  if(chosen.id!==this.selected){if(this.view)this.view.epoch++;this.selected=chosen.id;this.source=new ChessilOpeningBook(chosen.manifest);this.view=new ChessilAnalysisBook(this.panel.querySelector('#analysis-book-moves'),this.source,{play:this.play,scoreText:sideText});}
  return true;
 }
 async render({positions,lines=[],current=[],perspective='both'}){
  const {panel}=this;if(panel.hidden)return;
  const epoch=++this.epoch,fen=positions.at(-1);
  if(!await this.open()){if(epoch===this.epoch)$('book-note').textContent='Book choices unavailable';return;}
  if(epoch!==this.epoch)return;
  const [eco,name]=opening(positions)||['',''];$('book-eco').textContent=eco;if($('book-name').textContent!==name){$('book-name').textContent=name;requestAnimationFrame(bookNameTooltip);}
  panel.setAttribute('aria-busy','true');
  try{
   const result=await this.view.render({fen,ply:positions.length-1,lines,current,perspective});if(epoch!==this.epoch)return;
   $('book-prior-label').classList.toggle('is-unavailable',!result.hasPolicy);$('book-prior-label').setAttribute('aria-label',result.hasPolicy?'Lc0 policy probabilities':'Lc0 policy probabilities unavailable');panel.classList.toggle('is-empty',!result.moves.length);panel.title=result.name+' · '+($('book-moves').dataset.ranking==='policy'?'policy order':'engine order');$('book-note').textContent='';
  }catch(_){if(epoch===this.epoch)$('book-note').textContent='Book unavailable';}
  if(epoch===this.epoch)panel.setAttribute('aria-busy','false');
 }
}
return {magnitude,whiteScore,scoreText,san,pvText,iconButton,loadNames,opening,engine,engineName,Lines,Book};
})();
