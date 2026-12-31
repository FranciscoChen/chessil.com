/* Puzzle types by their Lichess theme: name and idea in English, Spanish and Chinese order.
 * A puzzle carries many themes; its type is the first of these it has. */
exports.types={
 fork:[['Fork','Ataque doble','捉双'],['Attack two pieces with one move.','Ataca dos piezas con una sola jugada.','一步棋同时攻击两个棋子。']],
 skewer:[['Skewer','Enfilada','串击'],['Attack a valuable piece and win the one behind it.','Ataca una pieza valiosa y gana la que está detrás.','攻击价值高的棋子，赢得它身后的棋子。']],
 pin:[['Pin','Clavada','牵制'],['A piece cannot move without exposing the one behind it.','Una pieza no puede moverse sin exponer a la de atrás.','棋子一动，身后的棋子就会暴露。']],
 doubleCheck:[['Double check','Jaque doble','双将'],['Check with two pieces at once. The king must move.','Da jaque con dos piezas a la vez. El rey tiene que moverse.','两个棋子同时将军，王只能走开。']],
 discoveredAttack:[['Discovered attack','Ataque a la descubierta','闪击'],['Move one piece to open the line of another.','Mueve una pieza para abrir la línea de otra.','走开一个棋子，打开另一个棋子的线路。']],
 xRayAttack:[['X-ray attack','Rayos X','透视攻击'],['Attack or defend through an enemy piece.','Ataca o defiende a través de una pieza rival.','隔着对方棋子进攻或防守。']],
 capturingDefender:[['Capture the defender','Captura del defensor','消除防守子'],['Take the piece that holds the position together.','Captura la pieza que sostiene la posición.','吃掉支撑局面的防守棋子。']],
 trappedPiece:[['Trapped piece','Pieza atrapada','困子'],['Attack a piece that has nowhere to go.','Ataca una pieza que no tiene adónde ir.','攻击无路可走的棋子。']],
 smotheredMate:[['Smothered mate','Mate de la coz','闷杀'],['A knight mates a king boxed in by his own pieces.','Un caballo da mate a un rey encerrado por sus propias piezas.','王被己方棋子围住，用马将杀。']],
 backRankMate:[['Back-rank mate','Mate del pasillo','底线将杀'],['The king is stuck behind his own pawns.','El rey está encerrado tras sus propios peones.','王被自己的兵挡住了去路。']],
 mateIn1:[['Mate in 1','Mate en 1','一步杀'],['Find the move that ends the game.','Encuentra la jugada que termina la partida.','找出结束对局的一步棋。']],
 mateIn2:[['Mate in 2','Mate en 2','两步杀'],['Two moves, and every reply loses.','Dos jugadas, y toda respuesta pierde.','两步将杀，任何应对都无济于事。']],
 mateIn3:[['Mate in 3','Mate en 3','三步杀']],
 mateIn4:[['Mate in 4','Mate en 4','四步杀']],
 mateIn5:[['Mate in 5','Mate en 5','五步杀']],
 deflection:[['Deflection','Desviación','引离'],['Pull a defender away from its job.','Aleja a un defensor de su tarea.','把防守棋子从岗位上引开。']],
 attraction:[['Attraction','Atracción','引入']],
 interference:[['Interference','Interferencia','阻断']],
 clearance:[['Clearance','Despeje','腾挪']],
 intermezzo:[['In-between move','Jugada intermedia','过渡着法']],
 zugzwang:[['Zugzwang','Zugzwang','逼走劣着']],
 sacrifice:[['Sacrifice','Sacrificio','弃子']],
 hangingPiece:[['Hanging piece','Pieza colgada','无保护的棋子'],['Take what nobody defends.','Captura lo que nadie defiende.','吃掉没有保护的棋子。']],
 promotion:[['Promotion','Coronación','兵的升变'],['Bring a pawn to the last rank.','Lleva un peón a la última fila.','把兵送到底线。']],
 enPassant:[['En passant','Captura al paso','吃过路兵']],
 quietMove:[['Quiet move','Jugada tranquila','安静的强着']],
 defensiveMove:[['Defensive move','Jugada defensiva','防守着法']],
 exposedKing:[['Exposed king','Rey expuesto','暴露的王']],
 kingsideAttack:[['Kingside attack','Ataque en el flanco de rey','王翼进攻']],
 queensideAttack:[['Queenside attack','Ataque en el flanco de dama','后翼进攻']],
 advancedPawn:[['Advanced pawn','Peón avanzado','深入的兵']],
 pawnEndgame:[['Pawn endgame','Final de peones','兵残局'],['Kings and pawns only.','Solo reyes y peones.','只有王和兵。']],
 rookEndgame:[['Rook endgame','Final de torres','车残局'],['Rooks and pawns only.','Solo torres y peones.','只有车和兵。']],
 queenEndgame:[['Queen endgame','Final de damas','后残局'],['Queens and pawns only.','Solo damas y peones.','只有后和兵。']],
 bishopEndgame:[['Bishop endgame','Final de alfiles','象残局']],
 knightEndgame:[['Knight endgame','Final de caballos','马残局']],
 mate:[['Checkmate','Jaque mate','将杀']],
 endgame:[['Endgame','Final','残局']],
 middlegame:[['Middlegame','Medio juego','中局']],
 opening:[['Opening','Apertura','开局']]
};
// The types to choose from, in four groups: an example position and what to see in it.
exports.groups=[
 [['Attack two things','Ataca dos cosas','同时攻击'],{
  fork:['3q2nr/1b1pkpBp/2pNp1p1/2P5/1n6/6P1/3PPPBP/Q3K1NR b K - 0 14','b4c2 c2e1 c2a1'],
  pin:['r1bqkbnr/ppp2ppp/2np4/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4','b5e8'],
  skewer:['1r2k3/7R/pp4pp/2p5/6b1/P5N1/1P6/2K5 w - - 0 38','h7h8 h8b8'],
  discoveredAttack:['6rk/6np/p3Q1p1/1p2B3/8/PP5P/2P3PK/4q3 w - - 1 35','e5g7 e6e1']}],
 [['Beat the defence','Supera la defensa','突破防守'],{
  hangingPiece:['rnbqkb1r/pppp1ppp/8/4p3/4P1n1/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3','d1g4'],
  capturingDefender:['1r1qr1k1/1b2bppp/p1p2n2/6B1/P2pN3/1P1Q1B2/2P2PPP/R4RK1 b - - 1 16','f6e4 e7g5'],
  deflection:['4r1k1/2p1q3/5pp1/1p3b1p/1P2N3/2P1Q3/6PP/4R1K1 w - - 3 29','e4f6 e3e8'],
  trappedPiece:['r1b2rk1/pp3ppp/2nb1n2/2pqp3/8/1PP2N2/P2PBPPP/RNBQR1K1 w - - 1 9','e2c4']}],
 [['Checkmate','Jaque mate','将杀'],{
  mateIn1:['4k2r/pp3pbp/2b1p1p1/4P1Bn/8/2N2N2/PP3PPP/3R2K1 w k - 1 16','d1d8'],
  mateIn2:['7k/pp4pp/2n4r/8/2Np4/1P3rP1/P1P2P1q/R3RK2 w - - 0 28','e1e8'],
  backRankMate:['6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1','d1d8'],
  smotheredMate:['2kr3r/ppp3pp/1bn1R3/8/Q1B3n1/B1N5/P5PP/6RK b - - 0 19','g4f2']}],
 [['Endgames','Finales','残局'],{
  pawnEndgame:['8/8/5P2/1K6/3p4/2p3P1/3k4/8 w - - 2 82','f6f7'],
  rookEndgame:['3rr1k1/2p2p1p/p5p1/1pR1P3/8/PP2R3/1P3PPP/6K1 b - - 0 26','d8d1'],
  queenEndgame:['6k1/2p2pp1/7p/3Pq3/2P1Pp2/1Q6/6PP/7K b - - 0 30','e5a1'],
  promotion:['8/kp5p/p4p2/2r3bP/3R4/8/PP1p2P1/1K1R4 b - - 1 38','c5c1 d2c1']}]
];
