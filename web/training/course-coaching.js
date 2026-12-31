'use strict';

// Original lesson notes. A cue's move sequence starts at the lesson position,
// so a note about a book continuation cannot fire in an unrelated variation.
const lessons = {
 'handicap-all-pieces': [
  ['All your pieces','Todas tus piezas','全部棋子'],
  ['You have every piece. Black has only pawns. Capture them all, then checkmate the king.','Tienes todas las piezas. Las negras solo tienen peones. Captúralos y da mate al rey.','你拥有全部棋子，黑方只有兵。吃掉它们，然后将杀黑王。']
 ],
 'handicap-no-queen': [
  ['Without the queen','Sin la dama','没有后'],
  ['Your queen stays home this time. You still have far more pieces, so work together with them.','Esta vez juegas sin dama. Aún tienes muchas más piezas: haz que trabajen juntas.','这次没有后。你的棋子仍然多得多，让它们互相配合。']
 ],
 'handicap-one-rook': [
  ['One rook less','Una torre menos','再少一个车'],
  ['No queen and only one rook. Take every pawn that is not protected.','Sin dama y con una sola torre. Captura todo peón que no esté defendido.','没有后，只有一个车。吃掉每一个没有保护的兵。']
 ],
 'handicap-no-rooks': [
  ['Bishops and knights','Alfiles y caballos','象和马'],
  ['Two bishops and two knights. Win some pawns, then turn one of yours into a queen.','Dos alfiles y dos caballos. Gana algunos peones y convierte uno tuyo en dama.','双象和双马。先赢几个兵，再让自己的兵升变为后。']
 ],
 'handicap-two-knights': [
  ['Two knights','Dos caballos','两个马'],
  ['Only two extra knights. Keep them safe and attack one pawn with both.','Solo dos caballos de más. Mantenlos a salvo y ataca un peón con los dos.','只多两个马。保护好它们，用两个马一起攻击一个兵。']
 ],
 'handicap-one-knight': [
  ['One knight','Un caballo','一个马'],
  ['One extra piece is enough to win. Win pawns, make a queen and checkmate.','Una pieza de más basta para ganar. Gana peones, corona una dama y da mate.','多一个子就足以取胜。赢得兵，升变出后，然后将杀。']
 ],
 'endgame-queen-net': [
  ['Queen checkmate','Mate con dama','后的将杀'],
  ['Checkmate the lone king with your queen and king. Be careful not to stalemate him.','Da mate al rey solo con tu dama y tu rey. Cuidado con ahogarlo.','用后和王将杀单王。小心不要逼和。']
 ],
 'endgame-rook-box': [
  ['Rook checkmate','Mate con torre','车的将杀'],
  ['Checkmate the lone king with your rook and king. Drive him to the edge first.','Da mate al rey solo con tu torre y tu rey. Primero llévalo al borde.','用车和王将杀单王。先把他赶到棋盘边上。']
 ],
 'endgame-key-squares': [
  ['King and pawn','Rey y peón','王和单兵'],
  ['Win by turning your pawn into a queen. Bring your king in front of the pawn first.','Gana convirtiendo tu peón en dama. Primero pon tu rey delante del peón.','让兵升变为后来取胜。先让王走到兵的前面。']
 ],
 'endgame-rook-pawn-draw': [
  ['Stop the edge pawn','Frena el peón del borde','挡住边兵'],
  ['You play Black. Hold the draw by keeping your king in the corner.','Juegas con negras. Consigue tablas manteniendo tu rey en la esquina.','你执黑棋。把王守在角落里，就能守和。']
 ],
 'endgame-lucena': [
  ['Lucena position','Posición de Lucena','卢塞纳局面'],
  ['Your pawn is one step from becoming a queen. Use your rook to shelter your king from checks as he steps out.','A tu peón le falta un paso para ser dama. Usa la torre para proteger a tu rey de los jaques cuando salga.','你的兵只差一步就能升后。王走出来时，用车替他挡住将军。']
 ],
 'endgame-philidor': [
  ['Philidor position','Posición de Philidor','菲利多局面'],
  ['You play Black. Hold the draw: keep your rook on the sixth rank until the pawn moves forward, then check from behind.','Juegas con negras. Consigue tablas: deja la torre en la sexta fila hasta que avance el peón y luego da jaques por detrás.','你执黑棋，目标是守和。把车放在第六横线，等兵前进后，再从后方将军。']
 ],
 'endgame-pawns-3v2': [
  ['Three pawns against two','Tres peones contra dos','三兵对两兵'],
  ['You have an extra pawn and a winning position. Use your king and make a new queen.','Tienes un peón de más y la posición está ganada. Usa tu rey y corona una dama.','你多一个兵，已是必胜局面。发挥王的作用，升变出新的后。']
 ],
 'endgame-pawns-2v1': [
  ['Two pawns against one','Dos peones contra uno','两兵对一兵'],
  ['You are winning with two pawns against one. Turn one of them into a queen.','Vas ganando con dos peones contra uno. Convierte uno de ellos en dama.','你以两兵对一兵，已是必胜局面。让其中一个兵升变为后。']
 ],
 'endgame-rook-2v1': [
  ['Rooks, two pawns against one','Torres, dos peones contra uno','车兵残局：两兵对一兵'],
  ['Both sides have a rook, and you have an extra pawn. This position is winning: convert it.','Cada bando tiene una torre y tú un peón de más. La posición está ganada: conviértela.','双方各有一车，你多一个兵。这是必胜局面，把它赢下来。']
 ],
 'endgame-rook-2v0': [
  ['Rook and two pawns against rook','Torre y dos peones contra torre','车双兵对车'],
  ['You have two pawns more in a rook ending. Bring one of them home and win.','Tienes dos peones de más en un final de torres. Corona uno de ellos y gana.','车残局中你多两个兵。护送其中一个升变并取胜。']
 ]
};

Object.assign(lessons, {
 'piece-rook': [
  ['The rook','La torre','认识车'],
  ['This is a rook. It moves in straight lines. Move it twice.','Esta es la torre. Se mueve en línea recta. Muévela dos veces.','这是车，走直线。请走两步。']
 ],
 'piece-bishop': [
  ['The bishop','El alfil','认识象'],
  ['This is a bishop. It moves diagonally. Move it twice.','Este es el alfil. Se mueve en diagonal. Muévelo dos veces.','这是象，走斜线。请走两步。']
 ],
 'piece-queen': [
  ['The queen','La dama','认识后'],
  ['This is the queen, the strongest piece. She moves straight or diagonally. Move her twice.','Esta es la dama, la pieza más fuerte. Se mueve en línea recta o en diagonal. Muévela dos veces.','这是后，最强的棋子，直线和斜线都能走。请走两步。']
 ],
 'piece-king': [
  ['The king','El rey','认识王'],
  ['This is the king. He moves one square in any direction. Move him twice.','Este es el rey. Avanza una casilla en cualquier dirección. Muévelo dos veces.','这是王，每次朝任意方向走一格。请走两步。']
 ],
 'piece-knight': [
  ['The knight','El caballo','认识马'],
  ['This is a knight. It jumps in an L: two squares, then one to the side. Move it twice.','Este es el caballo. Salta en L: dos casillas y una hacia el lado. Muévelo dos veces.','这是马，走“L”形：先走两格，再向旁边走一格。请走两步。']
 ],
 'piece-pawn': [
  ['The pawn','El peón','认识兵'],
  ['This is a pawn. It moves forward, two squares at first if you like, and captures diagonally. Move it twice.','Este es el peón. Avanza de frente, dos casillas la primera vez si quieres, y captura en diagonal. Muévelo dos veces.','这是兵，向前走，第一步可以走两格，吃子时走斜线。请走两步。']
 ],
 'first-checkmate': [
  ['Checkmate','Jaque mate','将杀黑王'],
  ['Now win a game! Trap the black king: move your queen to b7.','¡Ahora gana una partida! Encierra al rey negro: lleva tu dama a b7.','现在来赢一盘！困住黑王：把后走到 b7。'],
  {line:['b1b7','h8g8'], square:'b7', text:['The king is trapped. Move your queen to g7, next to him. Your king protects her.','El rey está encerrado. Lleva tu dama a g7, a su lado. Tu rey la protege.','黑王被困住了。把后走到 g7，贴近黑王，你的王会保护她。']}
 ]
});

Object.assign(lessons, {
 'special-castle-short': [
  ['Castle short','Enroque corto','短易位'],
  ['Castling moves two pieces at once and keeps your king safe. Move the king two squares toward the rook. It only works if neither has moved yet and the squares between them are empty.','El enroque mueve dos piezas a la vez y protege a tu rey. Mueve el rey dos casillas hacia la torre. Solo vale si ninguno de los dos se ha movido y no hay piezas entre ellos.','王车易位一步走两枚棋子，让王更安全。把王向车的方向走两格。王和车都没动过，而且中间没有棋子，才可以。']
 ],
 'special-castle-long': [
  ['Castle long','Enroque largo','长易位'],
  ['You can castle on the other side too. Move the king two squares toward the rook on a1.','También puedes enrocar hacia el otro lado. Mueve el rey dos casillas hacia la torre de a1.','另一边也能易位。把王向 a1 的车走两格。']
 ],
 'special-castle-attacked': [
  ['When you cannot castle','Cuándo no puedes enrocar','什么时候不能易位'],
  ['The king may not cross or land on an attacked square. The marked squares are his path, and the black bishop on a6 attacks f1. So you cannot castle yet. Block the bishop with your d-pawn.','El rey no puede pasar por una casilla atacada ni terminar en ella. Las casillas marcadas son su camino, y el alfil negro de a6 ataca f1. Por eso aún no puedes enrocar. Tapa al alfil con tu peón de d.','王不能经过或停在被攻击的格子上。标出的格子是王要走的路，a6 的黑象正攻击 f1，所以现在还不能易位。用 d 兵挡住黑象。'],
  {line:['d2d3','e8g8'],square:'d3',text:['Your pawn blocks the bishop, so no black piece attacks f1 or g1. Now castle.','Tu peón tapa al alfil y ninguna pieza negra ataca f1 ni g1. Ahora enroca.','兵挡住了黑象，f1 和 g1 都不再受攻击。现在可以易位了。']},
  {line:['d2d3','e8g8','e1g1'],square:'g1',text:['Well done. Remember one more rule: you cannot castle while your king is in check.','Bien hecho. Recuerda otra regla: no puedes enrocar mientras tu rey está en jaque.','做得好。再记住一条规则：王正被将军时，不能易位。']}
 ],
 'special-en-passant': [
  ['En passant','Captura al paso','吃过路兵'],
  ['The black pawn just moved two squares and stopped beside yours. Capture it by moving diagonally behind it. You can only do this right away.','El peón negro acaba de avanzar dos casillas y quedó al lado del tuyo. Captúralo moviendo en diagonal, justo detrás de él. Solo puedes hacerlo ahora mismo.','黑兵刚走了两格，停在你的兵旁边。斜着走到它身后就能吃掉它。这个机会只有现在这一步。']
 ],
 'special-promotion': [
  ['Promotion','Coronación','兵的升变'],
  ['Your pawn is one step from the last row. Move it there to turn it into a queen.','Tu peón está a un paso de la última fila. Llévalo allí para convertirlo en dama.','你的兵离底线只差一步。走到底线，把它变成后。'],
  {line:['a7a8q','h7h6'],square:'a8',text:['Your pawn is now a queen, the strongest piece. The black king is stuck at the edge. Enjoy your new queen and give checkmate!','Tu peón ya es una dama, la pieza más fuerte. El rey negro está atrapado en el borde. ¡Disfruta de tu nueva dama y da jaque mate!','你的兵变成了后，也就是最强的棋子。黑王被困在棋盘边上。用你的新后将杀吧！']},
  {line:['a7a8q','h7h6','a8h8'],square:'h8',text:['Checkmate! One small pawn became a queen and won the game. That is why promoting a pawn is so strong.','¡Jaque mate! Un pequeño peón se convirtió en dama y ganó la partida. Por eso coronar un peón es tan fuerte.','将杀！一个小兵变成后，赢下了整盘棋。这就是兵升变的威力。']},
  {line:['a7a8q','h7h6','a8h1'],square:'h1',text:['Checkmate from the other side of the board! A moment ago this queen was only a pawn. That is why promoting a pawn is so strong.','¡Jaque mate desde el otro lado del tablero! Hace un momento esta dama era solo un peón. Por eso coronar un peón es tan fuerte.','从棋盘另一头将杀！刚才这个后还只是一个小兵。这就是兵升变的威力。']}
 ]
});

Object.assign(lessons, {
 'rule-stalemate': [
  ['Stalemate','Ahogado','逼和规则'],
  ['You are winning easily, but look out for this trap. Move your queen to g6.','Vas ganando fácilmente, pero cuidado con esta trampa. Lleva tu dama a g6.','你优势很大，但要小心这个陷阱。把后走到 g6。'],
  {line:['g2g6'], square:'g6', text:['Stalemate! The black king is not in check, but Black has no legal move. The game is a draw.','¡Ahogado! El rey negro no está en jaque, pero las negras no tienen ninguna jugada legal. Son tablas.','逼和！黑王没有被将军，但黑方无棋可走。这盘棋是和棋。']}
 ],
 'rule-repetition': [
  ['Threefold repetition','Triple repetición','三次重复'],
  ['Black has two rooks and is about to checkmate you. Save the game: give check on e8.','Las negras tienen dos torres y están a punto de darte mate. Salva la partida: da jaque en e8.','黑方有两个车，马上就要将杀你。挽救这盘棋：到 e8 将军。'],
  {line:['h5e8','g8h7','e8h5','h7g8'], square:'h5', text:['This is the same position as before, for the second time. Give the same checks again.','Es la misma posición de antes, por segunda vez. Repite los mismos jaques.','同样的局面第二次出现了。再用同样的方法将军。']},
  {line:['h5e8','g8h7','e8h5','h7g8','h5e8','g8h7','e8h5','h7g8'], square:'h5', text:['The same position three times: the game is a draw. You saved it!','La misma posición tres veces: son tablas. ¡Te has salvado!','同一局面出现三次，就是和棋。你成功守和了！']}
 ],
 'rule-material': [
  ['Not enough pieces','Material insuficiente','子力不足'],
  ['Capture the last black pawn with your king.','Captura el último peón negro con tu rey.','用你的王吃掉黑方最后一个兵。'],
  {line:['d4e4'], square:'e4', text:['Only the kings are left, so nobody can checkmate. The game is a draw. A king with a single bishop or knight cannot win either.','Solo quedan los reyes, así que nadie puede dar mate. Son tablas. Un rey con un solo alfil o caballo tampoco puede ganar.','只剩下两个王，谁也无法将杀，所以是和棋。王加单象或单马也无法取胜。']}
 ],
 'rule-fifty': [
  ['Fifty moves','Cincuenta jugadas','五十回合'],
  ['Nobody has captured a piece or moved a pawn for almost fifty moves each. Move your king to e2.','Nadie ha capturado ni movido un peón durante casi cincuenta jugadas por bando. Lleva tu rey a e2.','双方已经将近五十回合没有吃子，也没有走兵。把王走到 e2。'],
  {line:['e1e2'], square:'e2', text:['That makes fifty moves each. The game is a draw. Any capture or pawn move would have started the count again.','Ya son cincuenta jugadas por bando. Son tablas. Cualquier captura o avance de peón habría reiniciado la cuenta.','双方都满五十回合，这盘棋是和棋。只要吃子或走兵，就会重新计数。']}
 ]
});

module.exports = lessons;
