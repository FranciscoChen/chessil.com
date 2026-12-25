const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const puppeteer=require('puppeteer'),start=require('./helpers/board-server'),selfplay=require('../selfplay');
const answer=async()=>{let status,body;await selfplay.serve({writeHead(code){status=code;},end(text){body=JSON.parse(text);}},{});return{status,body};};
const game={finished:Date.now()-2000,result:'1-0',reason:'Checkmate',fen:'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',moves:['e2e4','e7e5','f1c4','b8c6','g1f3','g8f6','e1g1','f6e4','d1e2','e4d6','e2e5','f8e7','e5g7','d6c4','g7h8','e7f8','f1e1','c6e7','h8f8','e8f8']};
test('selfplay API: the file as it is now, and plain errors',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'selfplay-')),file=selfplay.file;selfplay.file=path.join(dir,'game.json');
 try{
  assert.equal((await answer()).status,404);
  fs.writeFileSync(selfplay.file,JSON.stringify(game));
  const {status,body}=await answer();assert.equal(status,200);assert.deepEqual(body.moves,game.moves);assert.ok(body.age>=2000&&body.age<10000);
  fs.writeFileSync(selfplay.file,'{');assert.equal((await answer()).status,503);
 }finally{selfplay.file=file;fs.rmSync(dir,{recursive:true});}
});
test('selfplay page: replays the latest game, reloads another and keeps the last one on failure',async()=>{
 const f=await start(),browser=await puppeteer.launch({headless:'new',args:['--no-sandbox']});
 try{
  const p=await browser.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.setViewport({width:1440,height:1000});
  const long=process.env.SELFPLAY_GAME?JSON.parse(fs.readFileSync(process.env.SELFPLAY_GAME)):{...game,result:'1/2-1/2',reason:'Threefold repetition',moves:Array.from({length:400},(_,i)=>['g1f3','g8f6','f3g1','f6g8'][i%4])};
  let reply={status:200,data:{age:1200,...game}};
  await p.setRequestInterception(true);
  p.on('request',r=>r.url().endsWith('/admin/api/selfplay')?r.respond({status:reply.status,contentType:'application/json',body:JSON.stringify(reply.data)}):r.continue());
  await p.goto(f.url+'/en/admin/selfplay',{waitUntil:'networkidle0'});
  const text=id=>p.$eval('#selfplay-'+id,e=>e.textContent),current=()=>p.$$eval('.a1t',e=>e.map(x=>x.getAttribute('ply')));
  assert.equal(await text('result'),'1–0');assert.equal(await text('reason'),'Checkmate');assert.equal(await text('moves'),'10 moves');assert.equal(await text('age'),'1 s ago');
  assert.equal(await p.$$eval('moves-list move-entry',e=>e.length),20);assert.equal(await p.$eval('moves-list move-entry[ply="7"]',e=>e.textContent),'O-O');
  assert.deepEqual(await current(),[]);await p.keyboard.press('ArrowRight');assert.deepEqual(await current(),['1']);
  await p.click('#ff');assert.deepEqual(await current(),['20']);assert.equal(await p.$eval('#fw',e=>e.disabled),true);
  await p.click('moves-list move-entry[ply="7"]');assert.deepEqual(await current(),['7']);
  await p.screenshot({path:os.tmpdir()+'/selfplay-1440.png'});
  // Play from move 7 at 8x, stop, then play to the end; at the end it starts over.
  const label=()=>p.$eval('#selfplay-play',e=>e.getAttribute('aria-label')),ply=async()=>Number((await current())[0]||0),wait=ms=>new Promise(r=>setTimeout(r,ms));
  assert.equal(await label(),'Play');await p.select('#selfplay-speed','250');await p.click('#selfplay-play');assert.equal(await label(),'Stop');await wait(650);assert.equal(await ply(),9);
  await p.select('#selfplay-speed','125');await wait(450);await p.click('#selfplay-play');const stopped=await ply();assert.ok(stopped>=11&&stopped<=13,'ply '+stopped);assert.equal(await label(),'Play');await wait(300);assert.equal(await ply(),stopped);
  await p.click('#selfplay-play');await p.waitForFunction(()=>document.querySelector('#selfplay-play').title==='Play',{timeout:5000});assert.equal(await ply(),20);
  await p.click('#selfplay-play');await wait(200);assert.ok(await ply()<=2);await p.screenshot({path:os.tmpdir()+'/selfplay-play.png'});
  reply.data={age:90000,...long};const before=Date.now();await p.click('#selfplay-next');
  await p.waitForFunction(n=>document.querySelectorAll('moves-list move-entry').length===n,{timeout:15000},long.moves.length);console.log(long.moves.length+' plies in '+(Date.now()-before)+' ms');
  assert.equal(await label(),'Play');await p.click('#ff');await wait(500);const seen=await p.evaluate(()=>{const l=document.querySelector('moves-list').getBoundingClientRect(),e=document.querySelector('.a1t').getBoundingClientRect(),m=document.querySelector('moves-panel').getBoundingClientRect(),b=document.querySelector('cg-board').getBoundingClientRect();return{visible:e.top>=l.top-1&&e.bottom<=l.bottom+1,fits:m.bottom<=b.bottom+2};});assert.deepEqual(seen,{visible:true,fits:true});
  reply={status:503,data:{error:'The training game is unavailable. Try again.'}};await p.click('#selfplay-next');await p.waitForFunction(()=>!document.querySelector('#selfplay-status').hidden);
  assert.equal(await text('status'),'The training game is unavailable. Try again.');assert.equal(await p.$$eval('moves-list move-entry',e=>e.length),long.moves.length);
  for(const width of [320,390]){await p.setViewport({width,height:844});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);}
  await p.screenshot({path:os.tmpdir()+'/selfplay-390.png'});
  assert.deepEqual(errors,[]);
 }finally{await browser.close();await f.close();}
});
