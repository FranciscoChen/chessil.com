const test=require('node:test'),assert=require('node:assert/strict'),puppeteer=require('puppeteer'),start=require('./helpers/board-server');
test('playable learning: real local engine, coordinates, guided rules, responsive library and outcomes',async t=>{
 const fixture=await start(),browser=await puppeteer.launch({headless:'new',args:['--no-sandbox']});try{
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewport({width:1440,height:1000});
 const snapshot=()=>page.evaluate(()=>ChessilLearning.snapshot());
 async function load(section='tutorial',id){await page.goto(fixture.url+'/en/training/'+section+(id?'?lesson='+id:''),{waitUntil:'networkidle0'});await page.waitForFunction(()=>window.ChessilLearning?.snapshot().lesson);}
 async function ack(){await page.waitForSelector('.learning-continue');await page.click('.learning-continue');await page.waitForFunction(()=>!ChessilLearning.snapshot().busy,{timeout:30000});}
 async function move(uci){for(const square of [uci.slice(0,2),uci.slice(2,4)]){const point=await page.$eval('cg-board',(el,s)=>{const r=el.getBoundingClientRect(),flipped=el.dataset.orientation==='b',file=s.charCodeAt(0)-97,rank=Number(s[1])-1;return [r.left+((flipped?7-file:file)+.5)*r.width/8,r.top+((flipped?rank:7-rank)+.5)*r.height/8];},square);await page.mouse.click(...point);}await page.waitForFunction(()=>!ChessilLearning.snapshot().busy,{timeout:30000});}
 await t.test('hub orders the courses and has no interactive board',async()=>{await page.goto(fixture.url+'/en/training',{waitUntil:'networkidle0'});assert.deepEqual(await page.$$eval('.learning-course',links=>links.map(l=>l.getAttribute('href').split('/').pop())),['tutorial','special','rules','endgames','tactics','strategy','openings']);assert.equal(await page.$('cg-board'),null);await page.screenshot({path:'/tmp/training-hub.png'});});
 await t.test('tutorial: two moves per piece, a queen checkmate and the celebration',async()=>{await load();
 for(const id of ['piece-rook','piece-bishop','piece-queen','piece-king','piece-knight','piece-pawn']){
  await page.waitForFunction(id=>ChessilLearning.snapshot().lesson===id,{},id);assert.equal((await snapshot()).awaiting,true);
  // One press on the board closes the message and already drags the piece.
  const direct=id==='piece-rook';
  if(direct){const at=square=>page.$eval('cg-board',(el,square)=>{const r=el.getBoundingClientRect();return [r.left+(square.charCodeAt(0)-96.5)*r.width/8,r.top+(8.5-square[1])*r.height/8];},square);
   await page.mouse.move(...await at('d4'));await page.mouse.down();assert.equal((await snapshot()).awaiting,false);await page.mouse.move(...await at('d7'),{steps:4});assert.ok(await page.$('piece.dragging'));await page.mouse.up();
   await page.waitForFunction(()=>ChessilLearning.snapshot().moves[0]==='d4d7');}
  else{await ack();assert.ok(await page.$('square.guide-source'));}
  for(let i=direct?1:0;i<2;i++){assert.equal((await snapshot()).fen.split(' ')[1],'w');await move(await page.evaluate(()=>mg(ChessilLearning.snapshot().fen).at(-1)));}
 }
 await page.waitForFunction(()=>ChessilLearning.snapshot().lesson==='first-checkmate');await ack();
 await move('b1g1');assert.deepEqual((await snapshot()).moves,[]);
 await move('b1b7');await ack();assert.deepEqual((await snapshot()).moves,['b1b7','h8g8']);await move('b7g7');
 await page.waitForSelector('.ui-result-dialog[open] .learning-confetti');assert.equal(await page.$eval('#result-title',el=>el.textContent),'Tutorial complete!');
 assert.equal(await page.$$eval('.ui-result-dialog .ui-actions button',els=>els.length),3);await page.screenshot({path:'/tmp/tutorial-complete.png'});
 assert.equal(await page.evaluate(()=>Object.values(JSON.parse(localStorage.getItem('chessil.training.v1'))).filter(p=>p.completed).length),7);
 await page.click('.ui-result-dialog .ui-actions button');assert.equal((await snapshot()).lesson,'piece-rook');
 });
 await t.test('special moves: both castles, en passant and promotion, then the celebration',async()=>{await load('special');
 for(const [id,m] of [['castle-short','e1g1'],['castle-long','e1c1'],['en-passant','e5d6'],['promotion','a7a8']]){
  await page.waitForFunction(id=>ChessilLearning.snapshot().lesson==='special-'+id,{},id);await ack();await move(m);
  if(id==='promotion'&&!(await snapshot()).moves.length){await page.screenshot({path:'/tmp/special-promotion.png'});await page.click('.promotion-choices button');}
 }
 await page.waitForSelector('.ui-result-dialog[open] .learning-confetti');assert.equal(await page.$eval('#result-title',el=>el.textContent),'Special moves complete!');
 });
 await t.test('special rules: every lesson plays until its draw, then the celebration',async()=>{await load('rules');
  for(const [id,...parts] of [['stalemate',['g2g6']],['repetition',['h5e8','e8h5'],['h5e8','e8h5']],['material',['d4e4']],['fifty',['e1e2']]]){
   await page.waitForFunction(id=>ChessilLearning.snapshot().lesson==='rule-'+id,{},id);await ack();
   for(const part of parts){for(const m of part){await page.waitForFunction(()=>ChessilLearning.snapshot().fen.split(' ')[1]==='w'&&!ChessilLearning.snapshot().busy);await move(m);}await page.waitForFunction(()=>ChessilLearning.snapshot().awaiting);await ack();}
  }
  await page.waitForSelector('.ui-result-dialog[open] .learning-confetti');assert.equal(await page.$eval('#result-title',el=>el.textContent),'Special rules complete!');
 });
 await t.test('endgames: three levels, a fresh position every time, and the shared practice board',async()=>{
 await page.goto(fixture.url+'/en/training/endgames',{waitUntil:'networkidle0'});
 assert.deepEqual(await page.$$eval('.endgame-level',levels=>levels.map(level=>[level.querySelector('h2').textContent,level.querySelectorAll('.endgame-card').length])),[['Beginner',2],['Intermediate',4],['Advanced',4]]);
 assert.ok(await page.$$eval('.endgame-board',boards=>boards.every(board=>board.querySelectorAll('piece').length>=3)));
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.click('.endgame-card');await page.waitForFunction(()=>window.ChessilLearning?.snapshot().lesson==='endgame-queen-net');
 const deals=new Set();for(let i=0;i<4;i++){await page.reload({waitUntil:'load'});await page.waitForFunction(()=>window.ChessilLearning?.snapshot().lesson==='endgame-queen-net');const fen=(await snapshot()).fen;assert.equal(fen.split(' ')[0].replace(/[^a-z]/gi,'').split('').sort().join(''),'KQk');assert.equal(fen.split(' ')[1],'w');deals.add(fen);}
 assert.ok(deals.size>1);
 });
 await t.test('Lucena is translated and the engine keeps to the instructive defence',async()=>{
 await page.goto(fixture.url+'/zh/training/endgames?lesson=endgame-lucena',{waitUntil:'networkidle0'});
 await page.waitForFunction(()=>window.ChessilLearning?.snapshot().lesson==='endgame-lucena');
 assert.equal(await page.$eval('#learning-title',el=>el.textContent),'卢塞纳局面');
 assert.match(await page.$eval('.learning-callout',el=>el.getAttribute('aria-label')),/升后/);
 await page.evaluate(()=>{
  const command=ChessilLocalEngine.prototype.command;
  ChessilLocalEngine.prototype.command=function(message,match,timeout,onLine){
   if(!String(message).startsWith('go '))return command.call(this,message,match,timeout,onLine);
   (window.trainingSearches||=[]).push(message);
   if(!message.includes('searchmoves'))return Promise.resolve('bestmove g2g1');
   onLine('info depth 20 multipv 1 score cp -500 pv d7c6');
   return Promise.resolve('bestmove d7c7');
  };
 });
 await ack();assert.equal(await page.$('.learning-callout'),null);
 await move('e1d1');
 const defences=()=>page.evaluate(()=>trainingSearches.filter(command=>command.includes('searchmoves')));
 assert.equal((await defences()).length,1);assert.match((await defences())[0],/movetime 700 searchmoves (d7c[78] ?){2}$/);
 assert.equal((await snapshot()).moves.at(-1),'d7c7');
 assert.equal(await page.$('.learning-callout'),null);
 await move('d1g1');
 assert.equal((await snapshot()).moves.at(-1),'g2g1');
 assert.equal((await defences()).length,1);assert.match(await page.evaluate(()=>trainingSearches.at(-1)),/movetime 700$/);
 });
 await t.test('Retry from the result immediately restores board input',async()=>{
 await load('strategy','strategy-az-h-file-trap');await ack();await move('h4g5');await move('c2h7');await ack();
 await page.waitForSelector('.ui-result-dialog[open]');await page.click('.ui-result-dialog .ui-secondary');
 await page.waitForFunction(()=>!ChessilLearning.snapshot().busy);
 assert.equal((await snapshot()).awaiting,false);
 assert.equal((await snapshot()).moves.length,0);
 await move('h4g5');
 assert.deepEqual((await snapshot()).moves,['h4g5','f6d5']);
 });
 await t.test('Restart ignores a stale opponent reply and Retry engine resumes the same position',async()=>{
 await load('endgames','endgame-lucena');await ack();
 await page.evaluate(()=>{
  let searches=0;
  ChessilLocalEngine.prototype.bestMove=async function(){
   searches++;
   if(searches===1)return new Promise(resolve=>{window.finishOldReply=resolve;});
   if(searches===2)throw Error('Simulated worker failure');
   return 'd7c7';
  };
 });
 // Submit by pointer without waiting for the blocked Stockfish search.
 const pending=move('e1d1');
 await page.waitForFunction(()=>typeof window.finishOldReply==='function');
 await page.click('#learning-restart');
 await pending;
 assert.equal((await snapshot()).awaiting,false);
 await page.evaluate(()=>finishOldReply('d7c7'));
 assert.equal((await snapshot()).moves.length,0);
 await move('e1d1');
 await page.waitForSelector('#learning-reconnect',{visible:true});
 assert.deepEqual((await snapshot()).moves,['e1d1']);
 await page.click('#learning-reconnect');
 await page.waitForFunction(()=>ChessilLearning.snapshot().moves.length===2);
 assert.deepEqual((await snapshot()).moves,['e1d1','d7c7']);
 assert.equal(await page.$eval('#learning-reconnect',el=>el.hidden),true);
 });
 await t.test('winning queen lesson can be completed against the actual browser engine',async()=>{
 await load('endgames','endgame-queen-net');await ack();await page.evaluate(async()=>{window.solver=new ChessilLocalEngine();await solver.load({engine:'stockfish-lite',multiPV:1,hash:16,threads:1});});
 for(let i=0;i<32;i++){const s=await snapshot();if(s.ended)break;if(s.awaiting){if(await page.evaluate(()=>incheck(ChessilLearning.snapshot().fen))){assert.ok(await page.$('square.king-in-check'));await page.evaluate(()=>ChessilPreferences.update({checkIndicator:false}));assert.equal(await page.$('square.king-in-check'),null);await page.evaluate(()=>ChessilPreferences.update({checkIndicator:true}));}await ack();continue;}const m=await page.evaluate(async()=>{const lines=await solver.search(ChessilLearning.snapshot().fen,{multiPV:1,nodes:1000000,movetime:250});return lines[0].pv[0];});await move(m);}
 if((await snapshot()).awaiting)await ack();await page.waitForSelector('.ui-result-dialog[open]');assert.equal(await page.$eval('.ui-result-dialog',el=>el.dataset.outcome),'win');await page.evaluate(()=>solver.close());
 });
 await t.test('losing the queen draws and requires retry',async()=>{
 await load('endgames','endgame-queen-net');await ack();for(let i=0;i<12;i++){const state=await snapshot();if(state.ended)break;if(state.awaiting){await ack();continue;}const m=await page.evaluate(()=>{const fen=ChessilLearning.snapshot().fen,p=boardgen(fen),queen=Object.keys(p).find(s=>p[s].p==='q'&&p[s].c==='w'),king=Object.keys(p).find(s=>p[s].p==='k'&&p[s].c==='b'),options=mg(fen).filter(m=>m.startsWith(queen));const sacrifice=options.find(m=>{const after=ucifen(m,fen,p,{}).f;return mg(after).some(reply=>reply.slice(2,4)===m.slice(2,4));});return sacrifice||options.sort((a,b)=>{const d=m=>Math.max(Math.abs(m.charCodeAt(2)-king.charCodeAt(0)),Math.abs(Number(m[3])-Number(king[1])));return d(a)-d(b);})[0];});if(m)await move(m);}
 if((await snapshot()).awaiting)await ack();await page.waitForSelector('.ui-result-dialog[open]');assert.equal(await page.$eval('.ui-result-dialog',el=>el.dataset.outcome),'draw');assert.equal(await page.$eval('.ui-result-dialog .ui-primary',el=>el.disabled),true);
 });
 await t.test('strategy shows the final coaching note even after a checkmate', async () => {
  await load('strategy', 'strategy-az-h-file-trap');
  await page.waitForSelector('.learning-continue');
  assert.ok(await page.$('square.last-move[data-square="g5"]'));
  await ack();
  await move('h4g5');
  assert.deepEqual((await snapshot()).moves, ['h4g5', 'f6d5']);
  await move('c2h7');
  assert.match(await page.$eval('.learning-callout', el => el.getAttribute('aria-label')), /rook guards h7/);
  assert.equal(await page.$('.ui-result-dialog[open]'), null);
  await ack();
  await page.waitForSelector('.ui-result-dialog[open]');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('chessil.training.v1'))[
   'strategy-az-h-file-trap'].completed), true);
 });
 await t.test('mobile Strategy library filters by chapter and loads a Black exercise', async () => {
  await page.setViewport({ width: 390, height: 844 });
  await page.goto(fixture.url + '/es/training/strategy', { waitUntil: 'networkidle0' });
  await page.waitForFunction(() => window.ChessilLearning?.snapshot().lesson === 'strategy-az-king-target');
  await page.click('#learning-library-open');
  await page.waitForSelector('#learning-library-dialog[open]');
  await page.type('#learning-search', 'planes para atacar');
  assert.deepEqual(await page.$$eval('.learning-lesson-group', headings => headings.map(el => el.textContent)),
   ['Planes para atacar al rey']);
  assert.equal(await page.$$eval('.learning-lesson', buttons => buttons.length), 10);
  await page.screenshot({ path: '/tmp/strategy-library-mobile.png' });
  await page.evaluate(() => [...document.querySelectorAll('.learning-lesson')]
   .find(button => button.textContent.includes('Con negras, rompe contra h3')).click());
  assert.equal(await page.$eval('cg-board', el => el.dataset.orientation), 'b');
  await ack();
  await move('g5g4');
  await move('e6g4');
  assert.match(await page.$eval('.learning-callout', el => el.getAttribute('aria-label')), /dama toma el lugar/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await page.screenshot({ path: '/tmp/strategy-black-mobile.png' });
 });
 await t.test('mobile library retains the same controls and stays within the viewport',async()=>{await page.setViewport({width:390,height:844});await load('endgames','endgame-philidor');assert.equal(await page.$eval('cg-board',el=>el.dataset.orientation),'b');await page.click('#learning-library-open');await page.waitForSelector('#learning-library-dialog[open]');assert.equal(await page.$$eval('#learning-sidebar',els=>els.length),1);await page.click('#learning-library-close');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:'/tmp/training-new-mobile.png'});});
 await t.test('opening practice supports Black and independent round depth',async()=>{await page.setViewport({width:1440,height:1000});await load('openings');await page.select('#learning-depth','1');await page.select('#learning-side','b');await page.waitForFunction(()=>ChessilLearning.snapshot().moves.length===1&&!ChessilLearning.snapshot().busy,{timeout:30000});const legal=await page.evaluate(()=>mg(ChessilLearning.snapshot().fen)[0]);await move(legal);await page.waitForSelector('#learning-autoplay:not([hidden])');assert.equal((await snapshot()).side,'b');assert.notEqual(await page.$eval('#learning-title',el=>el.textContent),'Openings');await page.waitForFunction(()=>ChessilLearning.snapshot().moves.length===1&&!ChessilLearning.snapshot().ended,{timeout:8000});});
 await t.test('opening practice names the opening, recommends the first book move and shares the analysis cards',async()=>{
 await load('openings');await page.waitForSelector('.learning-sidebar .book-move .book-policy');
 const first=()=>page.waitForFunction(()=>{const row=document.querySelector('.book-move'),from=document.querySelector('square.guide-source')?.dataset.square,s=ChessilLearning.snapshot();return !s.busy&&from&&row?.dataset.move.startsWith(from)&&mg(s.fen).includes(row.dataset.move)&&row.dataset.move;}).then(handle=>handle.jsonValue());
 const recommended=await first();await page.waitForSelector('.engine-line');
 await move(recommended);await page.waitForFunction(()=>ChessilLearning.snapshot().moves.length===2);
 assert.notEqual(await page.$eval('#learning-title',el=>el.textContent),'Openings');await first();
 await page.click('#analysis-engine-toggle');assert.equal(await page.$eval('#analysis-engine-toggle',el=>el.getAttribute('aria-label')),'Start engine');
 await page.setViewport({width:390,height:844});assert.ok(await page.$('.learning-board-area>.board-tools .book-move'));assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.setViewport({width:1440,height:1000});
 });
 await t.test('tactics selects curated levels without duplicating mobile controls',async()=>{await page.goto(fixture.url+'/en/training/tactics',{waitUntil:'networkidle0'});await page.waitForFunction(()=>!document.querySelector('#puzzle-hint').disabled);assert.equal(await page.$eval('#puzzle-app',el=>el.dataset.curated),'true');assert.ok(await page.evaluate(()=>{const board=document.querySelector('cg-board').getBoundingClientRect(),rail=document.querySelector('#puzzle-sidebar').getBoundingClientRect();return rail.left>=board.right&&Math.abs(rail.top-board.top)<2&&rail.right<=innerWidth;}));assert.deepEqual(await page.$$eval('#puzzle-type option',els=>els.map(el=>el.value)),['discoveredAttack','fork','pin','skewer','mixed']);assert.equal(await page.$eval('#puzzle-type',el=>el.value),'discoveredAttack');await page.select('#puzzle-level','intermediate');await page.waitForFunction(()=>document.querySelector('#puzzle-type option[value="overloading"]'));assert.equal(await page.$('#puzzle-type option[value="fork"]'),null);await page.screenshot({path:'/tmp/training-tactics-desktop.png'});await page.setViewport({width:390,height:844});await page.click('#puzzle-library-open');await page.waitForSelector('#puzzle-library-dialog[open]');assert.equal(await page.$$eval('#puzzle-sidebar',els=>els.length),1);await page.screenshot({path:'/tmp/training-tactics-mobile.png'});});
 assert.deepEqual(errors,[]);
 }finally{await browser.close();await fixture.close();}
});
