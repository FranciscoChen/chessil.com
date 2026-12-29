'use strict';
/* Practice games against the engine, in three levels.
 * `random` deals a new legal position with that piece against the lone king.
 * `positions` were reached in rated Lichess games and are tablebase wins. */
const beginner=['Beginner','Principiante','初级'],intermediate=['Intermediate','Intermedio','中级'],advanced=['Advanced','Avanzado','高级'];
module.exports=[
 {id:'endgame-queen-net',group:beginner,random:'q',fen:'8/8/8/4k3/8/8/8/4K2Q w - - 0 1',piece:'q',goal:'win'},
 {id:'endgame-rook-box',group:beginner,random:'r',fen:'8/8/3k4/8/8/8/8/R3K3 w - - 0 1',piece:'r',goal:'win'},
 {id:'endgame-key-squares',group:intermediate,fen:'8/8/5k2/8/5K2/8/4P3/8 w - - 0 1',piece:'k',goal:'win'},
 {id:'endgame-rook-pawn-draw',group:intermediate,fen:'k7/8/P7/1K6/8/8/8/8 b - - 0 1',piece:'k',goal:'draw'},
 {id:'endgame-lucena',group:intermediate,fen:'5K2/3k1P2/8/8/8/8/6r1/4R3 w - - 0 1',piece:'r',goal:'win'},
 {id:'endgame-philidor',group:intermediate,fen:'1r3k2/R7/8/4PK2/8/8/8/8 b - - 0 1',piece:'r',goal:'draw'},
 {id:'endgame-pawns-3v2',group:advanced,fen:'8/8/8/3p1p2/2k2Pp1/6P1/4K3/8 b - - 0 1',piece:'p',goal:'win',positions:[
  '8/8/8/3p1p2/2k2Pp1/6P1/4K3/8 b - - 0 1',
  '8/pp6/2p2K2/1P1k4/8/P7/8/8 b - - 0 1',
  '8/8/8/1K3p1p/1P3k1P/5P2/8/8 w - - 0 1',
  '8/8/1p3k2/1P3pp1/8/4K1P1/8/8 b - - 0 1',
  '8/8/8/pK2k3/4p3/4P3/P5P1/8 w - - 0 1'
 ]},
 {id:'endgame-pawns-2v1',group:advanced,fen:'8/p7/7p/8/K7/1P4k1/8/8 b - - 0 1',piece:'p',goal:'win',positions:[
  '8/p7/7p/8/K7/1P4k1/8/8 b - - 0 1',
  '8/6k1/8/4p2K/7P/6P1/8/8 w - - 0 1',
  '8/8/8/1p6/5pk1/2P5/6K1/8 b - - 0 1',
  '8/1k6/1p6/1P6/2PK4/8/8/8 w - - 0 1',
  '8/8/2K5/1p2k3/8/1P5P/8/8 w - - 0 1'
 ]},
 {id:'endgame-rook-2v1',group:advanced,fen:'8/8/2p5/4K1P1/kp6/6R1/8/5r2 b - - 0 1',piece:'r',goal:'win',positions:[
  '8/8/2p5/4K1P1/kp6/6R1/8/5r2 b - - 0 1',
  '8/5p2/6pk/1r6/8/7K/1P3R2/8 b - - 0 1',
  '8/8/3p4/5p1R/1P3k2/8/3r4/4K3 b - - 0 1',
  '8/8/4kpK1/7R/5P2/6P1/8/4r3 w - - 0 1',
  '8/R6p/8/6k1/2r2p2/8/1P6/1K6 b - - 0 1'
 ]},
 {id:'endgame-rook-2v0',group:advanced,fen:'8/8/p4k2/5p2/8/r5R1/5K2/8 b - - 0 1',piece:'r',goal:'win',positions:[
  '8/8/p4k2/5p2/8/r5R1/5K2/8 b - - 0 1',
  '8/3k4/5RK1/8/5P2/6P1/8/7r w - - 0 1',
  '8/8/4k2r/6R1/5PKP/8/8/8 w - - 0 1',
  '8/8/3pk3/4p2r/8/8/2KR4/8 b - - 0 1',
  '8/8/5r2/8/3k4/6PK/R6P/8 w - - 0 1'
 ]}
];
