/* One shared server-sent stream; individual views subscribe without extra sockets. */
(()=>{
'use strict';
const listeners=new Set(),cache=new Map();let source,reconnect,offset=0,boardAssets;
function connect(){clearTimeout(reconnect);source?.close();source=null;if(document.hidden||!listeners.size)return;const ids=[...new Set([...listeners].map(item=>item.id).filter(Boolean))].slice(0,16),featured=[...listeners].some(item=>item.featured!==undefined),query=new URLSearchParams();if(ids.length)query.set('ids',ids.join(','));if(featured)query.set('featured','1');let initial=true;source=new EventSource('/live/games?'+query);source.onmessage=event=>{try{const data=JSON.parse(event.data);if(data.type!=='games')return;if(initial){cache.clear();initial=false;}offset=(Number(data.serverNow)||Date.now())-Date.now();for(const id of data.removed||[])cache.delete(id);for(const game of data.games||[])cache.set(game.gameid,game);deliver();}catch(_){}};source.onerror=()=>{cache.clear();deliver();};source.addEventListener('unavailable',()=>{cache.clear();deliver();});}
function deliver(){const featured=[...cache.values()].sort((a,b)=>Number(!!b.development)-Number(!!a.development)||b.plies-a.plies).slice(0,8);for(const item of listeners)item.receive(item.id?cache.get(item.id)||null:featured[item.featured||0]||null);}
function subscribe({id,featured,receive}){if(typeof EventSource==='undefined')return()=>{};const item={id,featured,receive};listeners.add(item);if(cache.size)queueMicrotask(()=>{if(listeners.has(item))item.receive(id?cache.get(id)||null:[...cache.values()].sort((a,b)=>Number(!!b.development)-Number(!!a.development)||b.plies-a.plies)[featured||0]||null);});clearTimeout(reconnect);reconnect=setTimeout(connect,40);return()=>{listeners.delete(item);clearTimeout(reconnect);reconnect=setTimeout(connect,40);};}
document.addEventListener('visibilitychange',()=>{if(document.hidden){source?.close();source=null;}else connect();});window.addEventListener('pagehide',event=>{clearTimeout(reconnect);source?.close();source=null;if(!event.persisted){cache.clear();listeners.clear();for(const view of views.values())view.board?.destroy();views.clear();clearInterval(clockTimer);clockTimer=null;}});window.addEventListener('pageshow',event=>{if(event.persisted){connect();clocks();}});
function assets(){if(window.ChessilBoard)return Promise.resolve();if(!boardAssets)boardAssets=new Promise((resolve,reject)=>{const css=document.createElement('link');css.rel='stylesheet';css.href=window.ChessilBoardAssets.css;document.head.append(css);const script=document.createElement('script');script.src=window.ChessilBoardAssets.js;script.onload=resolve;script.onerror=()=>{boardAssets=null;reject(Error('Board could not load'));};document.head.append(script);});return boardAssets;}
// Fixed positions in cards: <cg-board data-preview-fen="…" data-preview-arrows="d2d4 …">.
async function preview(root){
 await assets();const fen=root.dataset.previewFen,turn=fen.split(' ')[1];
 const board=new ChessilBoard(root,{state:()=>({fen,turn,side:turn,moves:[],watcher:true,connected:false,finished:true}),readOnly:true,showContext:false});
 board.setOrientation(turn);board.render(boardgen(fen));board.setArrows((root.dataset.previewArrows||'').split(' ').filter(Boolean).map(move=>({from:move.slice(0,2),to:move.slice(2),type:'plan'})));root.removeAttribute('tabindex');
}
document.addEventListener('DOMContentLoaded',()=>{for(const root of document.querySelectorAll('[data-preview-fen]'))preview(root).catch(()=>{});});
const views=new Map();let clockTimer;
const format=ms=>{const seconds=Math.max(0,Math.ceil(ms/1000));return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');};
function clocks(){if(document.hidden)return;for(const [host,view] of views){if(!host.isConnected){view.unsubscribe?.();view.board?.destroy();views.delete(host);continue;}if(!view.game||!view.clocks)continue;const game=view.game,elapsed=game.clockRunning?Math.max(0,Date.now()+offset-game.lastMoveAt):0;for(const side of ['w','b']){const clock=view.clocks.querySelector('[data-side="'+side+'"]');clock.textContent=format((side==='w'?game.whiteMs:game.blackMs)-(game.turn===side?elapsed:0));clock.classList.toggle('is-turn',game.turn===side);}}if(!views.size){clearInterval(clockTimer);clockTimer=null;}}
function mount(host, {
 id = host.dataset.liveBoard,
 featured = host.dataset.liveFeatured === undefined ? undefined : Number(host.dataset.liveFeatured),
 boardOnly = host.hasAttribute('data-board-only'),
 orientation = host.dataset.orientation || 'w'
} = {}) {
 if(views.has(host))return;
 const persistent = host.hasAttribute('data-development-board');
 const view = {game:null,rendered:null,fallback:[...host.childNodes],href:host.getAttribute('href'),label:host.getAttribute('aria-label')};
 views.set(host,view);

 function makeBoard(){
  let root = host.querySelector('cg-board');
  if(!root){
   const frame = document.createElement('span');
   frame.className = 'live-board-frame';
   root = document.createElement('cg-board');
   frame.append(root);
   host.replaceChildren(frame);
  }
  view.board = new ChessilBoard(root,{
   state:()=>({fen:view.game?.fen,turn:view.game?.turn,watcher:true,connected:false,finished:false}),
   readOnly:true,showContext:!boardOnly
  });
  view.board.setOrientation(orientation);
  if(boardOnly)return;
  view.clocks = document.createElement('span');
  view.clocks.className = 'live-board-clocks';
  for(const side of ['w','b']){
   const clock = document.createElement('span');
   clock.dataset.side = side;
   view.clocks.append(clock);
  }
  host.append(view.clocks);
 }

 async function receive(game){
  if(!host.isConnected)return;
  if(persistent && !game?.development)game = null;
  view.game = game;
  host.classList.toggle('is-unavailable',!persistent && !game);
  if(!game){
   if(view.href !== null)host.setAttribute('href',view.href);
   host.setAttribute('aria-label',view.label || 'Game is no longer live');
   if(!persistent){
    view.board?.destroy();
    if(view.board)host.replaceChildren(...view.fallback);
    view.board = view.clocks = view.rendered = null;
    return;
   }
  }
  try{
   await assets();
   if(view.game !== game || !host.isConnected)return;
   if(!view.board){
    makeBoard();
    if(!game)view.board.render(ucifen().b);
   }
   if(!game){
    // Hold the last position through the handoff and show startpos on a cold load.
    view.rendered = null;
    return;
   }
   if(host.tagName === 'A')host.href = '/game/' + game.gameid;
   if(!persistent)host.setAttribute('aria-label','Watch live game · ' + Math.ceil(game.plies/2) + ' moves');
   const previous = view.rendered;
   if(previous?.gameid !== game.gameid || previous.plies !== game.plies || previous.fen !== game.fen){
    const nextPly = previous?.gameid === game.gameid && previous.plies + 1 === game.plies;
    view.board.render(boardgen(game.fen),game.lastMove || '',nextPly);
    view.rendered = game;
   }
   clocks();
  }catch(_){host.setAttribute('aria-label',view.label || 'Live board unavailable');}
 }
 if(persistent)receive(null);
 view.unsubscribe = subscribe({id,featured,receive});
 if(!clockTimer)clockTimer = setInterval(clocks,500);
 return ()=>{
  view.unsubscribe();view.board?.destroy();views.delete(host);clocks();
 };
}
function hydrate(root=document){root.querySelectorAll('[data-live-board],[data-live-featured]').forEach(host=>mount(host));}
window.ChessilLiveGames={subscribe,snapshot:id=>cache.get(id),mount,hydrate};document.addEventListener('DOMContentLoaded',()=>hydrate());
})();
