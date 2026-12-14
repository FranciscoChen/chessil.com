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

test('verify reversed pairs, score from BT4 perspective and stop at either boundary',()=>{
  const game=(w,b,r)=>`[Event "Show"]\n[White "${w}"]\n[Black "${b}"]\n[FEN "same"]\n[Result "${r}"]\n\n${r}\n\n`;
  for (const win of [true,false]) {
    const pair = parse(game('BT4','Base',win?'1-0':'0-1')+game('Base','BT4','1/2-1/2'));
    const s={batch:0,records:{},bins:[0,0,0,0,0],ldw:[0,0,0]};
    assert.throws(()=>update(s,pair));
    for(let i=0;i<500 && !s.decision;i++) update(s,Array(16).fill(pair).flat());
    assert.equal(s.decision,win?'accepted':'rejected');
    assert.equal(s.bins[win?3:1],16*s.batch);
  }
});

const {claim,apply,readPair} = require('../show/run');
test('fleet claims disjoint ranges, skipping durable pairs and recovering missing slots',()=>{
  const taken = new Set([62,65]);
  assert.deepEqual(claim(60,taken),[61]);
  assert.deepEqual(claim(60,taken),[63,64]);
  const slots = Array.from({length:12},()=>claim(60,taken)).flat();
  assert.equal(new Set(slots).size,slots.length);
  assert.equal(slots[0],66);
  taken.delete(63);
  assert.deepEqual(claim(60,taken),[63]);
  assert.deepEqual(claim(399998,new Set()),[399999,400000]);
  assert.deepEqual(claim(400000,new Set()),[]);
});
test('resume partial Show batch with the same seed and only score contiguous pairs',()=>{
  const pgn = ['BT4','Base'].map((name,i)=>`[Event "Show"]\n[White "${name}"]\n[Black "${i?'BT4':'Base'}"]\n[FEN "same"]\n[TimeControl "8+0.08"]\n[Result "1-0"]\n\n1-0\n\n`).join('');
  const row = {pair:16,pgn,worker:3,tc:'8.000+0.080',nps:840000};
  const games = readPair(pgn,row.tc);
  const state={pair:15,seed:'12345',pending:Array(15).fill(games).flat(),
    records:{},batch:0,ldw:[0,0,0],bins:[0,0,0,0,0]};
  assert.throws(()=>apply(state,{...row,pair:17}));
  assert.throws(()=>apply(state,{...row,tc:'10+0.1'}));
  apply(state,row);
  assert.deepEqual(state.bins,[0,0,16,0,0]);
  assert.deepEqual(state.ldw,[16,0,16]);
  assert.equal(state.batch,1);
  assert.equal(state.seed,'12345');
  assert.equal(state.pending.length,0);
  assert.throws(()=>apply(state,row));
});

test('parallel assignments stay disjoint across SPRT boundaries and retry holes',()=>{
  const taken = new Set([67,69]);
  const first = claim(61,taken,5);
  assert.deepEqual(first,[62,63,64,65,66]);
  assert.deepEqual(claim(61,taken,3),[68]);
  const ranges = [1,1,1,3,3,3,3,3,3,3,3,5].map(n=>claim(61,taken,n));
  assert.equal(new Set(ranges.flat()).size,ranges.flat().length);
  assert.equal(ranges.at(-1).length,16);
  taken.delete(63);
  taken.delete(65);
  assert.deepEqual(claim(61,taken,5),[63]);
  assert.deepEqual(claim(61,taken,5),[65]);
});
