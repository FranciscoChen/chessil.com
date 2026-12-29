/* Engine and opening book files live in Cache Storage, so they download once per release and
 * survive browser and device restarts. URLs are content-addressed. */
window.ChessilEngineStore={
 async open(){return window.caches?.open('chessil-engine').catch(()=>null);},
 async get(url,manifest,signal){return await (await this.open())?.match(url)||this.download(url,manifest,signal);},
 async download(url,manifest,signal){
  const cache=await this.open(),response=await fetch(url,{signal,cache:cache?'no-store':'default'});if(!response.ok)throw Error('Download failed');
  // Saving from memory also works on nearly full disks, where streamed saves fail.
  const data=await response.arrayBuffer(),file=()=>new Response(data,{headers:{'Content-Type':response.headers.get('Content-Type'),'X-Engine-Manifest':manifest.url}});
  // Without storage (private mode, full disk) the engine still runs from this download.
  if(cache)await cache.put(url,file()).then(()=>this.replaced(cache,manifest)).then(old=>old&&this.prune(cache)).catch(()=>{});
  return file();
 },
 async remove(url){await (await this.open())?.delete(url);},
 wasm(manifest){return manifest.worker.replace(/\.js$/,'.wasm');},
 bookFile(manifest){return manifest.gzip_url&&typeof DecompressionStream==='function'?manifest.gzip_url:manifest.url;},
 // Replace the stored copy of one engine or book with the version the site offers now.
 async update(manifestUrl){
  const response=await fetch(manifestUrl,{cache:'no-store'});if(!response.ok)throw Error('Engine manifest unavailable');
  const data=await response.json(),manifest={...data,url:manifestUrl},url=data.format==='polyglot'?this.bookFile(data):this.wasm(data);
  await this.download(url,manifest);
  const cache=await this.open();if(cache)await this.prune(cache);
 },
 // Engine releases own a folder; all book releases share one, so those match by file.
 refersTo(manifests,url){const path=new URL(url,location.origin).pathname;return manifests.includes(path.startsWith('/engine/book/')?path:path.replace(/[^/]+$/,''));},
 // Does the store hold an earlier release of this engine or book, or one the site no longer offers?
 async replaced(cache,manifest){
  const current=JSON.stringify(manifest),response=await fetch('/engine/catalog.json');if(!response.ok)return false;
  const catalog=await response.text();
  for(const request of await cache.keys()){const owner=(await cache.match(request))?.headers.get('X-Engine-Manifest');if(!catalog.includes(owner)||owner===manifest.url&&!this.refersTo(current,request.url))return true;}
  return false;
 },
 // Drop releases that no installed engine or book refers to.
 async prune(cache){
  const read=async url=>{const response=await fetch(url,{cache:'no-store'});if(!response.ok)throw Error('Engine manifest unavailable');return response.text();};
  const catalog=await read('/engine/catalog.json'),manifests=await Promise.all([...new Set(catalog.match(/\/engine\/[\w\/-]*manifest[\w-]*\.json/g))].map(read)),current=manifests.join();
  for(const request of await cache.keys())if(!this.refersTo(current,request.url))await cache.delete(request);
 }
};
