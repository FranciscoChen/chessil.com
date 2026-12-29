/* Serial UCI transport. A single dedicated worker owns all engine memory.
 * Engine/network manifests are replaceable; no requests go to engine servers. */
window.ChessilLocalEngine=class {
 constructor(){this.queue=Promise.resolve();this.pending=null;this.closed=false;this.abort=new AbortController();}
 async load(settings=window.ChessilPreferences?.get().analysis||{}){
  if(typeof WebAssembly==='undefined')throw Error('This browser has WebAssembly disabled or unavailable');
  const catalogResponse=await fetch('/engine/catalog.json',{signal:this.abort.signal});if(!catalogResponse.ok)throw Error('Engine catalog unavailable');
  const catalog=await catalogResponse.json(),selected=catalog.engines.find(e=>e.id===(settings.engine||catalog.defaultEngine||catalog.engines[0]?.id));if(!selected)throw Error('Selected engine is not installed');
  const build=ChessilPreferences.engineBuild(selected,settings.policy);
  try {
   return await this.loadSelection(settings, build);
  } catch (error) {
   const fallback=catalog.engines.find(e=>e.id===build.fallback);
   if(this.stopped||!fallback)throw error;
   this.closed=false;this.abort=new AbortController();
   return this.loadSelection({...settings,engine:fallback.id,network:'default',policy:'none'},ChessilPreferences.engineBuild(fallback,'none'));
  }
 }
 async loadSelection(settings,selected){
  this.engineId=selected.id;this.policyId=selected.policyId;this.engineName=selected.name;
  const networkChoice=selected.networks.find(n=>n.id===(settings.network||'default'))||(settings.network==='embedded'?selected.networks.find(n=>n.id==='default'&&n.mode==='embedded'):null);if(!networkChoice)throw Error('Selected network is not compatible with this engine');
  const supported=ChessilPreferences.engineThreads(selected);this.settings={...settings,multiPV:settings.multiPV||3,hash:settings.hash||32,threads:supported.includes(settings.threads)?settings.threads:1};

  // Probe the actual instruction, not browser names. A failed optimized worker
  // also falls back: isolation alone cannot guarantee pthread startup succeeds.
  const simd=WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11]));
  const variants=[...(simd&&this.settings.threads>1&&selected.threadedManifest?[selected.threadedManifest]:[]),...(simd?[selected.manifest]:[]),selected.scalarManifest].filter(Boolean);
  if(!variants.length)throw Error('A compatible browser engine is unavailable');
  let options;
  for(let i=0;i<variants.length;i++){
   try{
    const response=await fetch(variants[i],{cache:'no-store',signal:this.abort.signal});if(!response.ok)throw Error('Engine manifest unavailable');this.manifest={...await response.json(),url:variants[i]};
    if(variants[i]!==selected.threadedManifest)this.settings.threads=1;
    const {weights}=this.manifest;let wasm='';
    // The full hybrid worker reads its large weights from the store; the others accept a Wasm address.
    if(weights)for(const file of Object.values(weights))await ChessilEngineStore.get(file.url,this.manifest,this.abort.signal);
    else wasm=URL.createObjectURL(await (await ChessilEngineStore.get(ChessilEngineStore.wasm(this.manifest),this.manifest,this.abort.signal)).blob());
    this.worker=new Worker(this.manifest.worker+(wasm&&'#'+encodeURIComponent(wasm)));this.worker.onmessage=e=>this.line(String(e.data));this.worker.onerror=event=>{event.preventDefault();this.fail(Error('Browser engine could not start'+(event.message?': '+event.message:'. Please check browser permissions and available memory.')));};
    options=new Set();await this.command('uci',line=>line==='uciok',this.manifest.startupTimeout||30000,line=>{const match=line.match(/^option name (.+?) type /);if(match)options.add(match[1]);}).finally(()=>URL.revokeObjectURL(wasm));
    const files=networkChoice.mode==='embedded'?[]:(networkChoice.files||this.manifest.networks||[]);
    for(const network of [...files,...(this.manifest.policy?[this.manifest.policy]:[])]){
     if(!options.has(network.option||'EvalFile'))throw Error('This engine does not support the configured network option');
     const data=await (await ChessilEngineStore.get(network.url,this.manifest,this.abort.signal)).arrayBuffer();
     const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),n=>n.toString(16).padStart(2,'0')).join('');if(digest!==network.sha256){await ChessilEngineStore.remove(network.url);throw Error('Neural network checksum mismatch');}
     await this.command({type:'loadNetwork',name:network.name,option:network.option||'EvalFile',data},line=>line==='networkready',15000);
    }
    if(options.has('Skill Level'))this.worker.postMessage('setoption name Skill Level value 20');
    if(options.has('UCI_LimitStrength'))this.worker.postMessage('setoption name UCI_LimitStrength value false');
    this.worker.postMessage('setoption name UCI_ShowWDL value true');this.worker.postMessage('setoption name Hash value '+this.settings.hash);if(options.has('Threads'))this.worker.postMessage('setoption name Threads value '+this.settings.threads);if(options.has('UCI_AnalyseMode'))this.worker.postMessage('setoption name UCI_AnalyseMode value true');await this.command('isready',line=>line==='readyok');return this.manifest;
   }catch(error){
    this.fail(error);if(this.stopped||i===variants.length-1)throw error;
    this.closed=false;this.abort=new AbortController();
   }
  }
 }
 line(line){if(/networkerror|ERROR:|Aborted\(/.test(line)){this.fail(Error(line));return;}const p=this.pending;if(!p)return;p.onLine?.(line);if(p.match(line)){clearTimeout(p.timer);this.pending=null;p.resolve(line);}}
 command(message,match,timeout=15000,onLine){return new Promise((resolve,reject)=>{if(this.closed)return reject(Error('Analysis stopped'));if(this.pending)return reject(Error('Engine command overlap'));const timer=timeout?setTimeout(()=>this.fail(Error('Browser analysis timed out. Try restarting.')),timeout):null;this.pending={resolve,reject,match,onLine,timer};this.worker.postMessage(message);});}
 async search(position,options){
  const {lines,stopped}=await this.runSearch(position,options);
  if(!lines.length&&!stopped)throw Error('Engine returned no evaluation');
  return lines;
 }
 async bestMove(position,options){
  const {move}=await this.runSearch(position,{...options,multiPV:1});
  if(!move)throw Error('Engine returned no legal move');
  return move;
 }
 runSearch(position,{multiPV=this.settings?.multiPV||3,nodes=120000,movetime=700,searchmoves=[],history,startFen,onUpdate,infinite=false}={}){
  const task=async()=>{if(this.closed)throw Error('Analysis stopped');this.worker.postMessage('setoption name MultiPV value '+multiPV);this.worker.postMessage(history?(startFen?'position fen '+startFen:'position startpos')+(history.length?' moves '+history.join(' '):''):'position fen '+position);const lines=new Map(),job={infinite,stopped:false};this.active=job;let lastUpdate=0;
   const best=await this.command((infinite?'go infinite':`go nodes ${nodes} movetime ${movetime}`)+(searchmoves.length?' searchmoves '+searchmoves.join(' '):''),line=>line.startsWith('bestmove '),infinite?0:15000,line=>{const score=line.match(/\bscore (cp|mate) (-?\d+)/),pv=line.match(/\bpv (.+)/),depth=line.match(/\bdepth (\d+)/),rank=line.match(/\bmultipv (\d+)/);if(!score||!pv||!depth||/\b(?:upperbound|lowerbound)\b/.test(line))return;const moves=pv[1].trim().split(/\s+/);if(!moves.every(m=>/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m)))return;lines.set(Number(rank?.[1]||1),{kind:score[1],value:Number(score[2]),depth:Number(depth[1]),nodes:Number(line.match(/\bnodes (\d+)/)?.[1]||0),pv:moves,wdl:line.match(/\bwdl (\d+) (\d+) (\d+)/)?.slice(1).map(Number)});if(onUpdate&&Date.now()-lastUpdate>=100){lastUpdate=Date.now();onUpdate([...lines].sort((a,b)=>a[0]-b[0]).map(pair=>pair[1]));}});
   const seen=new Set(),result=[...lines].sort((a,b)=>a[0]-b[0]).map(pair=>pair[1]).filter(line=>{const move=line.pv[0];if(seen.has(move))return false;seen.add(move);return true;});if(this.active===job)this.active=null;return {lines:result,move:best.match(/^bestmove ([a-h][1-8][a-h][1-8][qrbn]?)(?: |$)/)?.[1],stopped:job.stopped};};
  const result=this.queue.then(task);this.queue=result.catch(()=>{});return result;
 }
 interruptContinuous(){if(this.active?.infinite&&!this.active.stopped&&!this.closed){this.active.stopped=true;this.worker.postMessage('stop');return true;}return false;}
 fail(error){const p=this.pending;this.pending=null;if(p){clearTimeout(p.timer);p.reject(error);}this.closed=true;this.abort.abort();this.worker?.terminate();}
 close(){this.stopped=true;this.fail(Error('Analysis stopped'));}
};
