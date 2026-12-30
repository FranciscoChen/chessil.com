const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const puppeteer=require('puppeteer'),start=require('./helpers/board-server'),matches=require('../matches');
const answer=async()=>{let status,body;await matches.serve({writeHead(code){status=code;},end(text){body=JSON.parse(text);}},{});return{status,body};};
test('test games API: the published games, and a plain error',async()=>{
 const {status,body}=await answer();assert.equal(status,200);assert.ok(body.matches.length&&body.matches.every(m=>m.name&&m.games.length));
 const file=matches.file;matches.file=path.join(os.tmpdir(),'no-such-games.json');
 try{assert.equal((await answer()).status,503);}finally{matches.file=file;}
});
test('test games page: every published game replays, the list and the buttons work',async()=>{
 const f=await start(),browser=await puppeteer.launch({headless:'new',args:['--no-sandbox']});
 try{
  const p=await browser.newPage(),errors=[],data=JSON.parse(fs.readFileSync(matches.file)),all=data.matches.flatMap(m=>m.games);p.on('pageerror',e=>errors.push(e.message));await p.setViewport({width:1440,height:1000});
  let reply={status:200,data};
  await p.setRequestInterception(true);
  p.on('request',r=>r.url().endsWith('/admin/api/matches')?r.respond({status:reply.status,contentType:'application/json',body:JSON.stringify(reply.data)}):r.continue());
  await p.goto(f.url+'/en/admin/matches',{waitUntil:'networkidle0'});
  const text=id=>p.$eval('#matches-'+id,e=>e.textContent),ply=async()=>Number((await p.$$eval('.a1t',e=>e.map(x=>x.getAttribute('ply'))))[0]||0),wait=ms=>new Promise(r=>setTimeout(r,ms)),label=()=>p.$eval('#matches-play',e=>e.getAttribute('aria-label'));
  assert.deepEqual(await p.$$eval('#matches-game optgroup',e=>e.map(g=>[g.label,g.children.length])),data.matches.map(m=>[m.name,m.games.length]));
  await p.screenshot({path:os.tmpdir()+'/matches-1440.png'});
  for(let i=0;i<all.length;++i){
   if(i)await p.click('#matches-next');const g=all[i];
   assert.equal(await p.$eval('#matches-game',e=>e.value),String(i));assert.equal(await p.$eval('#matches-status',e=>e.hidden),true);
   assert.equal(await p.$$eval('moves-list move-entry',e=>e.length),g.moves.split(' ').length);assert.ok((await text('result')).startsWith(g.white+' (White)'));
   if(g.reason==='Checkmate')assert.ok((await p.$$eval('moves-list move-entry',e=>e.at(-1).textContent)).endsWith('#'));
  }
  assert.equal(await p.$eval('#matches-next',e=>e.disabled),true);
  await p.select('#matches-game','1');assert.ok((await text('result')).startsWith(all[1].white+' (White)'));
  await p.keyboard.press('ArrowRight');assert.equal(await ply(),1);
  await p.select('#matches-speed','125');assert.equal(await label(),'Play');await p.click('#matches-play');assert.equal(await label(),'Stop');await wait(700);await p.click('#matches-play');const stopped=await ply();assert.ok(stopped>=4&&stopped<=8,'ply '+stopped);await wait(300);assert.equal(await ply(),stopped);
  await p.click('#ff');assert.equal(await ply(),all[1].moves.split(' ').length);await p.screenshot({path:os.tmpdir()+'/matches-end.png'});
  assert.equal(await p.evaluate(()=>document.querySelector('moves-panel').getBoundingClientRect().bottom<=document.querySelector('cg-board').getBoundingClientRect().bottom+2),true);
  for(const width of [320,390]){await p.setViewport({width,height:844});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);}
  await p.screenshot({path:os.tmpdir()+'/matches-390.png'});
  reply={status:503,data:{error:'The test games are unavailable. Try again.'}};await p.reload({waitUntil:'networkidle0'});assert.equal(await text('status'),reply.data.error);
  assert.deepEqual(errors,[]);
 }finally{await browser.close();await f.close();}
});
