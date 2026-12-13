const test = require('node:test');
const assert = require('node:assert/strict');
const {likelihood,update,parse} = require('../show/sprt');
const {command} = require('../show/run');

test('normalized pentanomial likelihood agrees with Fishtest LLR_normalized',()=>{
  for (const [bins,expected] of [
    [[1,3,7,3,2],.014922809251111224],
    [[0,2,9,5,0],.03634684882245479],
    [[123,456,780,490,164],.8599505165202501]
  ]) {
    const counts=bins.map(n=>n||.001);
    assert.ok(Math.abs(likelihood(counts,2)-likelihood(counts,0)-expected)<1e-9);
  }
});

test('restart resumes the seeded shuffle at the next pair and finishes the current batch',()=>{
  const args=command({pair:21,seed:'12345',tc:'10.000+0.100'});
  assert.equal(args[args.indexOf('-srand')+1],'12345');
  assert.equal(args[args.indexOf('-rounds')+1],'11');
  for(const arg of ['-repeat','order=random','plies=16','start=22','format=epd']) assert.ok(args.includes(arg));
});

test('verify reversed pairs, score from V12 perspective and stop at either boundary',()=>{
  const game=(w,b,r)=>`[Event "Show"]\n[White "${w}"]\n[Black "${b}"]\n[FEN "same"]\n[Result "${r}"]\n\n${r}\n\n`;
  for (const win of [true,false]) {
    const pair = parse(game('V12','Base',win?'1-0':'0-1')+game('Base','V12','1/2-1/2'));
    const s={batch:0,records:{},bins:[0,0,0,0,0],ldw:[0,0,0]};
    assert.throws(()=>update(s,pair));
    for(let i=0;i<500 && !s.decision;i++) update(s,Array(16).fill(pair).flat());
    assert.equal(s.decision,win?'accepted':'rejected');
    assert.equal(s.bins[win?3:1],16*s.batch);
  }
});
