'use strict';
/* Playable concept lessons. Seed FENs and objective metadata are rules-validated.
 * Explanations are original. */
// Tutorial: meet each piece alone and move it twice, then mate with the queen.
const tutorial=[
 {id:'piece-rook',mode:'free',fen:'8/8/8/8/3R4/8/8/8 w - - 0 1',side:'w',piece:'r'},
 {id:'piece-bishop',mode:'free',fen:'8/8/8/8/3B4/8/8/8 w - - 0 1',side:'w',piece:'b'},
 {id:'piece-queen',mode:'free',fen:'8/8/8/8/3Q4/8/8/8 w - - 0 1',side:'w',piece:'q'},
 {id:'piece-king',mode:'free',fen:'8/8/8/8/3K4/8/8/8 w - - 0 1',side:'w',piece:'k'},
 {id:'piece-knight',mode:'free',fen:'8/8/8/8/3N4/8/8/8 w - - 0 1',side:'w',piece:'n'},
 {id:'piece-pawn',mode:'free',fen:'8/8/8/3p4/8/8/4P3/8 w - - 0 1',side:'w',piece:'p'},
 {id:'first-checkmate',mode:'guided',fen:'7k/8/5K2/8/8/8/8/1Q6 w - - 0 1',side:'w',piece:'q',moves:['b1b7','h8g8','b7g7']}
];
const special=[
 {id:'special-castle-short',mode:'guided',fen:'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4',side:'w',piece:'k',moves:['e1g1']},
 {id:'special-castle-long',mode:'guided',fen:'r3kbnr/pppqpppp/2n5/3p1b2/3P1B2/2N5/PPPQPPPP/R3KBNR w KQkq - 0 5',side:'w',piece:'k',moves:['e1c1']},
 {id:'special-castle-attacked',mode:'guided',fen:'rn1qk2r/p1ppbppp/bp2pn2/8/4P3/5NP1/PPPP1PBP/RNBQK2R w KQkq - 0 6',side:'w',focus:'e1',path:['f1','g1'],moves:['d2d3','e8g8','e1g1']},
 {id:'special-en-passant',mode:'guided',fen:'4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2',side:'w',piece:'p',setup:{fen:'4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1',move:'d7d5'},moves:['e5d6']},
 {id:'special-promotion',mode:'guided',fen:'8/P6k/5K2/8/8/8/8/8 w - - 0 1',side:'w',piece:'p',moves:['a7a8q','h7h6','a8h8']}
];
// Each lesson ends in the draw it explains.
const rules=[
 {id:'rule-stalemate',mode:'guided',fen:'7k/8/8/5K2/8/8/6Q1/8 w - - 0 1',side:'w',piece:'q',moves:['g2g6']},
 {id:'rule-repetition',mode:'guided',fen:'6k1/6p1/8/7Q/8/8/rr6/7K w - - 0 1',side:'w',piece:'q',moves:['h5e8','g8h7','e8h5','h7g8','h5e8','g8h7','e8h5','h7g8']},
 {id:'rule-material',mode:'guided',fen:'8/8/4k3/8/3Kp3/8/8/8 w - - 0 1',side:'w',piece:'k',moves:['d4e4']},
 {id:'rule-fifty',mode:'guided',fen:'4k3/7r/8/8/8/8/R7/4K3 w - - 99 100',side:'w',piece:'k',moves:['e1e2']}
];
module.exports={tutorial,handicap:require('./course-handicap'),special,rules,endgames:require('./course-endgames')};
