const test=require('node:test'),assert=require('node:assert/strict'),{classify}=require('../../database/beginner-puzzles');
test('beginner puzzles tell free pieces, good trades and everything else apart',()=>{
 assert.deepEqual(classify({fen:'8/8/8/5BK1/7p/6k1/8/8 w - - 0 49',moves:'f5h3 g3h3 g5f4 h3g2'}),['hanging','b']);
 // The rook takes a guarded queen.
 assert.deepEqual(classify({fen:'8/p7/1b1p4/3B3p/2P4P/3rk1PK/3r4/1Q5R w - - 13 79',moves:'b1d1 d2d1 h1d1 d3d1'}),['trades','rq']);
 // The queen is free, but a rook is lost elsewhere.
 assert.equal(classify({fen:'5kr1/5p2/p2qp2p/1p1PR1r1/5Q2/2P4P/PP3PP1/4R1K1 w - - 1 28',moves:'e5g5 d6f4 g5g8 f8g8'}),null);
});
