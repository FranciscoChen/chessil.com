// Allowlist shared by the web API and tests. Unknown keys never reach storage.
const defaults = Object.freeze({ board:'auto', pieces:'sculpted', slide:180, autoQueen:false,checkIndicator:true,
 analysis:{engine:'stockfish-lite',network:'default',policy:'default',book:'lc0-bt4',multiPV:3,hash:32,threads:1,idleMinutes:15,plan:false,threat:false},
 sound:'auto', volume:45, muted:false, events:{move:'on',capture:'on',start:'theme',end:'theme',clock:'theme',check:'theme'} });
function normalize(value={}) {
 const choices=(v,allowed,fallback)=>allowed.includes(v)?v:fallback;
 const number=(v,min,max,fallback)=>typeof v==='number' && Number.isFinite(v)?Math.round(Math.max(min,Math.min(max,v))):fallback;
 if(!value || typeof value!=='object' || Array.isArray(value))value={};
 const identifier=(v,fallback)=>typeof v==='string'&&/^[a-z0-9][a-z0-9_-]{0,63}$/.test(v)?v:fallback;
 return {analysis:{book:identifier(value.analysis?.book,'lc0-bt4'),idleMinutes:choices(value.analysis?.idleMinutes,[0,5,10,15,30],15),plan:value.analysis?.plan===true,threat:value.analysis?.threat===true,engine:identifier(value.analysis?.engine,defaults.analysis.engine),network:identifier(value.analysis?.network,'default'),policy:identifier(value.analysis?.policy,'default'),multiPV:number(value.analysis?.multiPV,1,8,3),hash:number(value.analysis?.hash,8,256,32),threads:number(value.analysis?.threads,1,16,1)},checkIndicator:value.checkIndicator!==false,autoQueen:typeof value.autoQueen==='boolean'?value.autoQueen:defaults.autoQueen,board:choices(value.board,['auto','ivory','midnight','walnut'],defaults.board),
  pieces:choices(value.pieces,['classic','sculpted'],defaults.pieces),
  slide:number(value.slide,0,600,defaults.slide),sound:choices(value.sound,['auto','ivory','midnight'],defaults.sound),
  volume:number(value.volume,0,100,defaults.volume),muted:typeof value.muted==='boolean'?value.muted:false,
  events:Object.fromEntries(Object.keys(defaults.events).map(key=>[key,choices(value.events?.[key],defaults.events[key]==='on'?['on','off']:['theme','ivory','midnight','off'],defaults.events[key])]))};
}
module.exports={defaults,normalize};
