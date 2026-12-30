'use strict';
/* Practice games with extra pieces. The opponent always has a king and eight
 * pawns; the learner starts with everything and gives up pieces game by game.
 * `advantage` is the extra material in pawns, `skill` the strength of Stockfish. */
const game=(id,back,castling,advantage)=>({id:'handicap-'+id,fen:`4k3/pppppppp/8/8/8/8/PPPPPPPP/${back} w ${castling} - 0 1`,piece:'k',goal:'win',skill:0,advantage});
module.exports=[
 game('all-pieces','RNBQKBNR','KQ',31),
 game('no-queen','RNB1KBNR','KQ',22),
 game('one-rook','1NB1KBNR','K',17),
 game('no-rooks','1NB1KBN1','-',12),
 game('two-knights','1N2K1N1','-',6),
 game('one-knight','1N2K3','-',3)
];
