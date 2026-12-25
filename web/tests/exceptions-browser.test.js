const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const puppeteer=require('puppeteer'),start=require('./helpers/board-server'),exceptions=require('../exceptions');
const answer=async()=>{let status,body;await exceptions.serve({writeHead(code){status=code;},end(text){body=JSON.parse(text);}},{});return{status,body};};
test('exceptions API: every position is complete, and a plain error',async()=>{
 const {status,body}=await answer();assert.equal(status,200);assert.ok(body.length);
 for(const item of body){
  assert.match(item.fen,/^([1-8pnbrqkPNBRQK]+\/){7}[1-8pnbrqkPNBRQK]+ [wb] - - 0 1$/);assert.ok(item.fen.includes('k')&&item.fen.includes('K'));
  for(const key of ['teacher','stockfish','engine'])assert.ok(Math.abs(item[key])<=1);
  assert.ok(Math.abs(item.teacher-item.stockfish)<Math.abs(item.teacher-item.engine));
 }
 assert.equal(new Set(body.map(item=>item.fen)).size,body.length);
 const file=exceptions.file;exceptions.file=path.join(os.tmpdir(),'no-such-positions.json');
 try{assert.equal((await answer()).status,503);}finally{exceptions.file=file;}
});
test('exceptions page: list, arrows and address choose the position',async()=>{
 const f=await start(),browser=await puppeteer.launch({headless:'new',args:['--no-sandbox']}),{body}=await answer();
 try{
  const p=await browser.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.setViewport({width:1440,height:1000});
  let reply={status:200,data:body};
  await p.setRequestInterception(true);
  p.on('request',r=>r.url().endsWith('/admin/api/exceptions')?r.respond({status:reply.status,contentType:'application/json',body:JSON.stringify(reply.data)}):r.continue());
  await p.goto(f.url+'/en/admin/exceptions',{waitUntil:'networkidle0'});
  const text=id=>p.$eval('#exceptions-'+id,e=>e.textContent),men=()=>p.$$eval('cg-board piece',e=>e.length),turn=n=>body[n].fen.split(' ')[1]==='w'?'White to move':'Black to move',signed=v=>v>0?'+'+v.toFixed(2):v<0?'−'+(-v).toFixed(2):'0.00',count=n=>body[n].fen.split(' ')[0].replace(/[^a-z]/gi,'').length;
  assert.equal(await text('number'),'1 / '+body.length);assert.equal(await text('turn'),turn(0));
  for(const key of ['teacher','stockfish','engine'])assert.equal(await text(key),signed(body[0][key]));assert.equal(await men(),count(0));
  assert.equal(await p.$$eval('#exceptions-list button',e=>e.length),body.length);assert.equal(await p.$eval('#exceptions-previous',e=>e.disabled),true);
  await p.screenshot({path:os.tmpdir()+'/exceptions-1440.png'});
  await p.keyboard.press('ArrowRight');assert.equal(await text('number'),'2 / '+body.length);assert.equal(await men(),count(1));
  await p.click('#exceptions-next');assert.equal(await text('turn'),turn(2));assert.equal(new URL(p.url()).hash,'#3');
  await p.click('#exceptions-previous');assert.equal(await text('number'),'2 / '+body.length);
  await p.evaluate(()=>{location.hash='#'+document.querySelectorAll('#exceptions-list button').length;});await p.waitForFunction(()=>document.querySelector('#exceptions-next').disabled);
  assert.equal(await men(),count(body.length-1));assert.equal(await p.evaluate(()=>{const l=document.querySelector('#exceptions-list').getBoundingClientRect(),b=document.querySelector('#exceptions-list [aria-current]').getBoundingClientRect();return b.top>=l.top-1&&b.bottom<=l.bottom+1;}),true);
  await p.click('#exceptions-copy');await p.waitForFunction(()=>!document.querySelector('#exceptions-status').hidden);
  for(const width of [320,390]){await p.setViewport({width,height:844});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);}
  await p.screenshot({path:os.tmpdir()+'/exceptions-390.png'});
  reply={status:503,data:{error:'The positions are unavailable. Try again.'}};await p.reload({waitUntil:'networkidle0'});assert.equal(await text('status'),'The positions are unavailable. Try again.');
  assert.deepEqual(errors,[]);
 }finally{await browser.close();await f.close();}
});
