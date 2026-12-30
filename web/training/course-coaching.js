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
 'strategy-rook-pawn-march': [
  ['Push the h-pawn', 'Avanza el peón de h', '推进 h 兵'],
  ['Look at the pawns on d4, d5, e5 and e6. They cannot move straight past each other. That gives White time to push the pawn on h2 toward the black king. Black can still look for play on the other side, where the white pawn on c3 is a target.',
   'Mira los peones de d4, d5, e5 y e6. Se estorban y no pueden avanzar de frente. Eso da tiempo a las blancas para llevar el peón de h2 hacia el rey negro. Las negras aún pueden buscar juego en el otro lado, donde está el peón blanco de c3.',
   '看看 d4、d5、e5、e6 的兵。它们彼此挡住，不能直着往前走。白方因此有时间把 h2 的兵推向黑王。黑方仍可在另一翼找机会，那里的 c3 白兵就是一个目标。']
 ],
 'strategy-provoke-a-target': [
  ['A knight asks a question', 'El caballo plantea un problema', '用马给黑方出题'],
  ['AlphaZero jumped from f3 to g5. Notice how close the knight gets to the pawns in front of the black king. The e5 pawn also protects f6, so a white piece that reaches f6 can be hard to chase away.',
   'AlphaZero saltó de f3 a g5. Fíjate en lo cerca que queda el caballo de los peones que protegen al rey negro. El peón de e5 también protege f6, así que una pieza blanca que llegue allí puede ser difícil de desalojar.',
   'AlphaZero 把马从 f3 跳到 g5。注意它离黑王前面的兵有多近。e5 的白兵还守着 f6，白子一旦落在 f6，黑方就不容易把它赶走。']
 ],
 'strategy-restrict-and-reroute': [
  ['Give the knight a new route', 'Busca otra ruta para el caballo', '给马换条路'],
  ['Black just moved the h-pawn to h6 to attack the knight. AlphaZero tucked the knight away on h3. That square looks quiet, but it leaves the queen free to go to f3, and the knight can later come back through f4 toward h5.',
   'Las negras acaban de mover el peón a h6 para atacar al caballo. AlphaZero lo retiró a h3. Parece una casilla tranquila, pero deja libre f3 para la dama y el caballo podrá volver por f4 hacia h5.',
   '黑方刚把兵推到 h6，攻击白马。AlphaZero 把马退到 h3。这个位置看似不起眼，却给白后腾出了 f3，马以后还能经 f4 转到 h5。']
 ],
 'strategy-open-g-file': [
  ['Use the column your pawn left', 'Aprovecha la columna que dejó el peón', '利用兵让出的纵线'],
  ['White’s g-pawn took a piece on f3, leaving no white pawn in the g-file. That opens a path for a white rook toward the black king. The pawn now on f3 does another job: it guards e4, where a black knight might otherwise land.',
   'El peón blanco de g capturó en f3 y dejó su columna sin peones blancos. Por allí podrá acercarse una torre al rey negro. El peón que ahora está en f3 cumple otra tarea: vigila e4, donde podría instalarse un caballo negro.',
   '白方的 g 兵吃到 f3 后，g 纵线让了出来，白车可以沿它接近黑王。现在 f3 的兵还守住了 e4，不让黑马轻易跳到那里。']
 ],
 'strategy-center-before-wing': [
  ['Secure the middle first', 'Asegura primero el centro', '先稳住中央'],
  ['AlphaZero pushed the f3 pawn to f4. The bishop on d3 and knight on c3 still cover e4. The pawn now controls e5 and has made f3 available for the queen. From f3 the queen can head to h3, closer to the black king.',
   'AlphaZero avanzó el peón de f3 a f4. El alfil de d3 y el caballo de c3 siguen vigilando e4. El peón ahora controla e5 y deja f3 libre para la dama. Desde allí puede ir a h3, más cerca del rey negro.',
   'AlphaZero 把 f3 的兵推进到 f4。d3 的象和 c3 的马仍守着 e4。白兵改守 e5，腾出 f3 给白后。白后可以从 f3 转到 h3，朝黑王靠近。']
 ],
 'strategy-active-bishop': [
  ['Move the bishop with a purpose', 'Mueve el alfil con un propósito', '让象走得有用'],
  ['Your bishop is already looking at h7 from d3. Can it stay on that diagonal and also threaten the queen on d7? Look for the square where those two diagonals meet.',
   'Tu alfil ya apunta a h7 desde d3. ¿Puede quedarse en esa diagonal y amenazar también a la dama de d7? Busca la casilla donde se cruzan las dos diagonales.',
   'd3 的白象已经瞄着 h7。它能不能留在这条斜线上，同时威胁 d7 的黑后？找一找这两条斜线的交点。'],
  {line:['d3f5'],square:'f5',text:['Trace both diagonals from f5. One goes to the queen on d7 and the other toward h7. A move like this gives the other side an immediate problem while preparing a longer attack.','Sigue las dos diagonales desde f5. Una llega a la dama de d7 y la otra apunta a h7. Esta jugada plantea un problema inmediato mientras prepara un ataque más largo.','从 f5 看两条斜线：一条通向 d7 的后，另一条指向 h7。一步棋既让对方立即有事要处理，也为后续进攻做准备。']}
 ],
 'strategy-file-and-diagonal': [
  ['Two paths to the king', 'Dos caminos hacia el rey', '从两条线接近王'],
  ['When the bishop returns to d3, trace its diagonal through e4, f5 and g6 toward h7. The g1 rook approaches along a different line. Black has to watch both the h7 pawn and the squares in front of the rook.',
   'Cuando el alfil vuelva a d3, sigue su diagonal por e4, f5 y g6 hasta h7. La torre de g1 se acerca por otra línea. Las negras deben vigilar tanto el peón de h7 como las casillas delante de la torre.',
   '象退回 d3 后，沿 e4、f5、g6 看向 h7。g1 的车则从另一条线上接近。黑方得同时照看 h7 的兵和白车前方的格子。']
 ],
 'strategy-rook-lift': [
  ['Make room for the second rook', 'Haz sitio a la segunda torre', '给第二辆车腾地方'],
  ['The rook on a1 is far from the black king. AlphaZero sent its other rook from g1 to g5. That clears g1 so the a1 rook can travel across the bottom row and support it.',
   'La torre de a1 queda lejos del rey negro. AlphaZero llevó su otra torre de g1 a g5. Así dejó g1 libre para que la torre de a1 cruzara la primera fila y la apoyara.',
   'a1 的车离黑王很远。AlphaZero 先把另一辆车从 g1 提到 g5，腾出 g1，让 a1 的车沿底线横过来接应。'],
  {line:['g1g5','h7h6'],square:'g5',text:['Black’s pawn attacks the front rook. In the game AlphaZero brought the second rook to g1 anyway. With both rooks lined up, White can take back on g5 if Black captures there.','El peón negro ataca a la primera torre. En la partida, AlphaZero llevó la segunda torre a g1 de todos modos. Con las dos torres en la misma columna, las blancas pueden recapturar en g5 si las negras toman allí.','黑兵攻击前面的车。实战中，AlphaZero 仍然把第二辆车摆到 g1。两车排在同一条纵线上，黑兵若吃到 g5，后面的车就能吃回去。']}
 ],
 'strategy-sacrifice-for-lines': [
  ['Bring the rook into the game', 'Incorpora la torre al ataque', '让车加入进攻'],
  ['Black’s queen took on f3 and White is a pawn down. Look at the g-file: White’s g-pawn is gone, so the rook from h1 can aim straight at Black’s pawn on g7. White’s own king is still in the middle. In the game it later castled toward the a-file to get away from the fight.',
   'La dama negra capturó en f3 y las blancas tienen un peón menos. Mira la columna g: el peón blanco de g ya no está, así que la torre de h1 puede apuntar directamente al peón negro de g7. El rey blanco sigue en el centro. En la partida enrocó largo más adelante para alejarse de la lucha.',
   '黑后吃到 f3，白方少了一个兵。看看 g 纵线：白方的 g 兵已经不在，h1 的车可以从这条线直指 g7 的黑兵。白王还在中央；实战中，它后来向 a 纵线方向长易位，避开了交战的地方。']
 ]
});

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
  ['Castling moves two pieces at once and keeps your king safe. Move the king two squares toward the rook. It only works if neither has moved yet.','El enroque mueve dos piezas a la vez y protege a tu rey. Mueve el rey dos casillas hacia la torre. Solo vale si ninguno de los dos se ha movido.','王车易位一步走两枚棋子，让王更安全。把王向车的方向走两格。王和车都没动过才可以。']
 ],
 'special-castle-long': [
  ['Castle long','Enroque largo','长易位'],
  ['You can castle on the other side too. Move the king two squares toward this rook.','También puedes enrocar hacia el otro lado. Mueve el rey dos casillas hacia esta torre.','另一边也能易位。把王向这个车的方向走两格。']
 ],
 'special-en-passant': [
  ['En passant','Captura al paso','吃过路兵'],
  ['The black pawn just jumped two squares and landed beside yours. Capture it by moving diagonally behind it. You can only do this right away.','El peón negro acaba de avanzar dos casillas y quedó al lado del tuyo. Captúralo moviendo en diagonal, justo detrás de él. Solo puedes hacerlo ahora mismo.','黑兵刚走了两格，停在你的兵旁边。斜着走到它身后就能吃掉它。这个机会只有现在这一步。']
 ],
 'special-promotion': [
  ['Promotion','Coronación','兵的升变'],
  ['Your pawn is one step from the last row. Move it there to turn it into a queen.','Tu peón está a un paso de la última fila. Llévalo allí para convertirlo en dama.','你的兵离底线只差一步。走到底线，把它变成后。']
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
