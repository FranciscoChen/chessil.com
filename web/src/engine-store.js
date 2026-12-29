/* Engine files live in Cache Storage, so they download once per release and
 * survive browser and device restarts. URLs are content-addressed. */
window.ChessilEngineStore={
 async open(){return window.caches?.open('chessil-engine').catch(()=>null);},
 async get(url,manifest,signal){return await (await this.open())?.match(url)||this.download(url,manifest,signal);},
 async download(url,manifest,signal){
  const cache=await this.open(),response=await fetch(url,{signal,cache:cache?'no-store':'default'});if(!response.ok)throw Error('Engine download failed');
  // Saving from memory also works on nearly full disks, where streamed saves fail.
  const data=await response.arrayBuffer(),file=()=>new Response(data,{headers:{'Content-Type':response.headers.get('Content-Type'),'X-Engine-Manifest':manifest.url}});
  // Without storage (private mode, full disk) the engine still runs from this download.
  if(cache)await cache.put(url,file()).then(()=>this.replaced(cache,manifest)).then(old=>old&&this.prune(cache)).catch(()=>{});
  return file();
 },
 async remove(url){await (await this.open())?.delete(url);},
 wasm(manifest){return manifest.worker.replace(/\.js$/,'.wasm');},
 // Replace the stored copy of one engine with the version the site offers now.
 async update(manifestUrl){
  const response=await fetch(manifestUrl,{cache:'no-store'});if(!response.ok)throw Error('Engine manifest unavailable');
  const manifest={...await response.json(),url:manifestUrl},files=manifest.weights?Object.values(manifest.weights).map(file=>file.url):[this.wasm(manifest),...(manifest.policy?[manifest.policy.url]:[])];
  for(const url of files)await this.download(url,manifest);
  const cache=await this.open();if(cache)await this.prune(cache);
 },
 folder(url){return new URL(url,location.origin).pathname.replace(/[^/]+$/,'');},
 // Does the store hold files of an earlier release of this engine?
 async replaced(cache,manifest){
  const current=JSON.stringify(manifest);
  for(const request of await cache.keys())if((await cache.match(request))?.headers.get('X-Engine-Manifest')===manifest.url&&!current.includes(this.folder(request.url)))return true;
  return false;
 },
 // Drop releases that no installed engine refers to.
 async prune(cache){
  const read=async url=>{const response=await fetch(url,{cache:'no-store'});if(!response.ok)throw Error('Engine manifest unavailable');return response.text();};
  const catalog=await read('/engine/catalog.json'),manifests=await Promise.all([...new Set(catalog.match(/\/engine\/manifest[\w-]*\.json/g))].map(read)),current=manifests.join();
  for(const request of await cache.keys())if(!current.includes(this.folder(request.url)))await cache.delete(request);
 }
};
