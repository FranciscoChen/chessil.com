const test=require('node:test'),assert=require('node:assert/strict'),puppeteer=require('puppeteer'),start=require('./helpers/board-server');
test('Explore leads with the analysis board, draws its boards and fits every width',async()=>{
 const fixture=await start(),browser=await puppeteer.launch({headless:'new',args:['--no-sandbox']});
 try{
  const page=await browser.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  for(const lang of ['en','es','zh'])for(const width of [320,1200]){
   await page.setViewport({width,height:900});await page.goto(fixture.url+'/'+lang+'/research',{waitUntil:'networkidle2'});
   assert.deepEqual(await page.$$eval('main a:not([aria-hidden])',links=>links.map(link=>link.getAttribute('href'))),['analysis','training/openings','training/strategy','lobby?mode=watch'].map(path=>'/'+lang+'/'+path));
   assert.ok(await page.$$eval('[data-preview-fen]',boards=>boards.length===4&&boards.every(board=>board.querySelector('piece')&&board.querySelector('.board-arrows'))));
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   assert.doesNotMatch(await page.$eval('main',main=>main.textContent),/hybrid/i);
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close();await fixture.close();}
});
