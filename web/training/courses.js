'use strict';
/* Playable concept lessons. Seed FENs and objective metadata are rules-validated.
 * Explanations are original; source references identify ideas and game positions. */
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
 {id:'special-castle-short',mode:'guided',fen:'4k3/8/8/8/8/8/8/4K2R w K - 0 1',side:'w',piece:'k',moves:['e1g1']},
 {id:'special-castle-long',mode:'guided',fen:'4k3/8/8/8/8/8/8/R3K3 w Q - 0 1',side:'w',piece:'k',moves:['e1c1']},
 {id:'special-en-passant',mode:'guided',fen:'4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2',side:'w',piece:'p',setup:{fen:'4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1',move:'d7d5'},moves:['e5d6']},
 {id:'special-promotion',mode:'guided',fen:'8/P6k/8/8/8/8/8/4K3 w - - 0 1',side:'w',piece:'p',moves:['a7a8q']}
];
module.exports={tutorial,special,endgames:require('./course-endgames'),strategy:require('./course-strategy')};
