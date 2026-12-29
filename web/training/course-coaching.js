'use strict';

// Original lesson notes. A cue's move sequence starts at the lesson position,
// so a note about a book continuation cannot fire in an unrelated variation.
const lessons = {
 'endgame-queen-net': [
  ['King and queen', 'Rey y dama', '王后对单王'],
  ['Capablanca moves the queen from h1 to c6. Trace the squares she covers from there. The black king has less room even though it is not in check. This gives your king time to come closer.',
   'Capablanca mueve la dama de h1 a c6. Fíjate en las casillas que domina desde allí. El rey negro tiene menos espacio aunque no esté en jaque. Así, tu rey gana tiempo para acercarse.',
   '卡帕布兰卡先把后从 h1 走到 c6。看看后从那里守住了哪些格子。黑王虽然没有被将军，能走的地方却少了。白王就有时间靠近。'],
  {line:['h1c6','e5d4'], square:'e1', text:[
   'The queen is already doing her job. In the book White brings the king to d2 instead of giving another queen move. The two pieces can take away more squares together.',
   'La dama ya cumple su tarea. En el libro, las blancas acercan el rey a d2 en vez de volver a mover la dama. Juntas, las dos piezas pueden quitarle más salidas al rey negro.',
   '后已经守住了许多格子。书里接着把白王走到 d2，让后留在原处。王和后一起，能封住更多的逃生格。']}
 ],
 'endgame-rook-box': [
  ['King and rook', 'Rey y torre', '王车对单王'],
  ['Put the rook on a7. The black king can still walk along the top row, but it cannot cross the seventh rank. Bring your king forward while the rook holds that line.',
   'Pon la torre en a7. El rey negro aún puede caminar por la última fila, pero no puede cruzar la séptima. Acerca tu rey mientras la torre vigila esa línea.',
   '把车摆到 a7。黑王还能沿最上面一行走，却过不了第七横线。让车守住这条线，白王趁机靠近。'],
  {line:['a1a7','h8g8'], square:'h1', text:[
   'The black king went to g8. Capablanca replies by moving the white king to g2. Working up the same file helps the white king get close enough to cover escapes when the rook gives check.',
   'El rey negro fue a g8. Capablanca responde llevando el rey blanco a g2. Subir por la misma columna ayuda al rey blanco a acercarse lo suficiente para cubrir las salidas cuando la torre dé jaque.',
   '黑王走到 g8。卡帕布兰卡把白王走到 g2，沿同一条纵线靠近。等车将军时，白王就能守住黑王的逃生格。']}
 ],
 'endgame-key-squares': [
  ['The king leads the pawn', 'El rey guía al peón', '王在兵前开路'],
  ['Your pawn on e2 is safe behind your king. Start by moving the king from f4 to e4. Capablanca advances the king as far as it can safely go while the pawn is still protected. Then the pawn can catch up.',
   'Tu peón de e2 está seguro detrás del rey. Empieza llevando el rey de f4 a e4. Capablanca adelanta el rey todo lo posible mientras el peón está a salvo. Después avanza el peón.',
   'e2 的白兵在王身后很安全。先把王从 f4 走到 e4。只要兵还是安全的，卡帕布兰卡就尽量让王先往前走，再让兵跟上。'],
  {line:['f4e4','f6e6'], square:'e2', text:[
   'The kings face each other across e5, so your king cannot go straight ahead. Move the pawn one square to e3. That hands Black the move without giving up your king’s place in front.',
   'Los reyes están frente a frente, con e5 en medio. Tu rey no puede seguir de frente. Avanza el peón una casilla hasta e3. Así les toca mover a las negras y tu rey sigue delante.',
   '两王隔着 e5 正对，白王不能再直走。把兵推进一格到 e3。这样轮到黑方走，而白王还能留在前面。']}
 ],
 'endgame-rook-pawn-draw': [
  ['The pawn on the edge', 'El peón del borde', '边兵与角落'],
  ['Your black king stands on a8, where White’s pawn must go to become a queen. Stay near that corner. The white king cannot step next to yours to push it away, and the pawn cannot drive you out of a8 by moving straight ahead.',
   'Tu rey negro está en a8, la casilla a la que el peón blanco debe llegar para convertirse en dama. Quédate cerca. El rey blanco no puede ponerse al lado del tuyo para echarlo, y el peón no puede expulsarte avanzando de frente.',
   '白兵必须走到 a8 才能升变。让黑王留在这个角落附近。白王不能贴到黑王身边把它赶走，白兵也不能靠直走把守在 a8 的王赶出去。']
 ],
 'endgame-lucena': [
  ['Lucena position', 'Posición de Lucena', '卢塞纳局面'],
  ['The pawn on f7 is one step from becoming a queen, but your king is standing on f8. If your king steps aside too soon, the black rook can chase it with checks. First give check with your rook from d1 to send the black king away.',
   'Al peón de f7 le falta un paso para convertirse en dama, pero tu rey ocupa f8. Si se aparta demasiado pronto, la torre negra podrá perseguirlo a base de jaques. Primero da jaque con tu torre desde d1 para alejar al rey negro.',
   'f7 的兵再走一步就能升后，可白王正站在 f8。如果白王急着让路，黑车就会连续将军。先把白车走到 d1 将军，把黑王赶远。'],
  {line:['e1d1','d7c7'], square:'d1', text:[
   'Now lift the rook to d4. From that row it can slide across and stand between your king and the checking rook. That is the “bridge”: the rook gives your king shelter so the pawn can reach f8.',
   'Ahora sube la torre a d4. Desde esa fila podrá cruzar y ponerse entre tu rey y la torre que da jaque. A eso se le llama «puente»: la torre protege al rey para que el peón llegue a f8.',
   '现在把白车提到 d4。它可以沿第四横线横移，挡在白王和将军的黑车之间。这就是所谓的「搭桥」：车给王挡将，让兵有机会走到 f8。']},
  {line:['e1d1','d7c6'], square:'f8', text:[
   'The black king has gone to c6. Your king can now step to e7 and guard the pawn from beside it. That frees f8 without leaving the pawn alone.',
   'El rey negro ha ido a c6. Tu rey ya puede pasar a e7 y proteger el peón desde al lado. Así deja libre f8 sin abandonar el peón.',
   '黑王走到了 c6。白王现在可以走到 e7，从旁边护住兵。这样既让出了 f8，又没有丢下白兵。']}
 ],
 'endgame-philidor': [
  ['Philidor position', 'Posición de Philidor', '菲利多局面'],
  ['You are defending with Black. Put the rook on b6. Along that row it stops the white king from coming forward. Wait for the e-pawn to advance before sending the rook behind White’s king to give checks.',
   'Defiendes con negras. Coloca la torre en b6. Desde esa fila impide que avance el rey blanco. Espera a que el peón de e avance antes de llevar la torre detrás del rey blanco para darle jaques.',
   '你执黑防守。先把车放到 b6，用第六横线挡住白王。等 e 兵向前走后，再把车移到白王后方连续将军。'],
  {line:['b8b6','e5e6'], square:'e6', text:[
   'The pawn has stepped ahead of its king. It can no longer shield the king from checks from below. Drop the rook back to b1 so it can give those checks from a distance.',
   'El peón se ha adelantado a su rey. Ya no lo protege de los jaques desde abajo. Retira la torre a b1 para poder dar esos jaques desde lejos.',
   '白兵已经走到王的前面，挡不住从下方来的将军了。把黑车撤到 b1，准备从远处将军。']}
 ],
 'endgame-two-bishops': [
  ['King and two bishops', 'Rey y dos alfiles', '王与双象'],
  ['Move the bishop from f1 to h3. After Black’s king steps to e7 in the book, the bishop from c1 goes to f4. Trace their neighboring diagonals. The black king cannot cross them, so your own king can walk up to help.',
   'Mueve el alfil de f1 a h3. En el libro, tras ir el rey negro a e7, el alfil de c1 va a f4. Sigue las dos diagonales vecinas: el rey negro no puede cruzarlas, así que tu rey puede acercarse para ayudar.',
   '先把 f1 的象走到 h3。书里黑王走到 e7 后，c1 的象再走到 f4。看看这两条相邻的斜线：黑王过不来，白王就能一步步靠近。']
 ],
 'endgame-bishop-knight': [
  ['King, bishop and knight', 'Rey, alfil y caballo', '王、象与马'],
  ['The black king is already on the edge near h8. That corner is dark, but your bishop moves on light squares. Send the bishop from f5 to h7 to keep the king from going toward h8. Your aim is to guide it toward a8, where the bishop can help give mate.',
   'El rey negro ya está en el borde, cerca de h8. Esa esquina es oscura y tu alfil va por casillas claras. Lleva el alfil de f5 a h7 para cerrar el camino hacia h8. Guía al rey hacia a8, donde el alfil sí podrá ayudar a dar mate.',
   '黑王已在边上，靠近深色角 h8，你的象却只走浅色格。先把象从 f5 走到 h7，堵住通往 h8 的路。争取把黑王赶到浅色角 a8，象才帮得上忙。'],
  {line:['f5h7','f8e8'],square:'f7',text:[
   'The black king has started moving left. Jump the knight to e5 to cover d7. That closes a route back toward the middle while you guide the king along the edge.',
   'El rey negro ha empezado a ir hacia la izquierda. Salta con el caballo a e5 para vigilar d7. Así cierras un camino hacia el centro mientras llevas al rey por el borde.',
   '黑王开始往左走了。把马跳到 e5，守住 d7。这样就能堵住黑王返回中央的一条路，继续沿着边线赶它。']}
 ],
 'endgame-rook-bishop-vs-rook-knight': [
  ['Bishop against knight with rooks', 'Alfil contra caballo con torres', '车象对车马'],
  ['Black’s b3-pawn is close to promotion. Try Be5. Your bishop can cover squares on both wings while the knight at the edge of the board has trouble finding a useful post. Hold the position.',
   'El peón negro de b3 está cerca de coronar. Prueba Ae5. Tu alfil puede cubrir casillas en ambos flancos, mientras al caballo del borde le cuesta encontrar una casilla útil. Mantén la posición.',
   'b3 的黑兵快要升变了。试走象到 e5。白象能兼顾两翼，边线上的黑马却很难找到好位置。目标是守住局面。']
 ],
 'endgame-rooks-pawn-majority': [
  ['Rook ending with an extra pawn', 'Final de torres con un peón de más', '多一兵的车残局'],
  ['White has two pawns to one, but the black king is already in front of them. Start with Rb6+ to push it away. Keep the rook active and look for a chance for your king to advance.',
   'Las blancas tienen dos peones contra uno, pero el rey negro ya está delante de ellos. Empieza con Tb6+ para apartarlo. Mantén la torre activa y busca una oportunidad para avanzar con el rey.',
   '白方二兵对一兵，但黑王已经挡在兵前。先车到 b6 将军，赶开黑王。保持车的活跃，再找机会推进白王。']
 ],
 'endgame-double-rooks-seventh': [
  ['Double rooks on the seventh rank', 'Dos torres en séptima', '双车占据第七横线'],
  ['Your rook on d7 already reaches behind Black’s pawns. Bring the second rook to e7. The two rooks can work together against the king on the back rank, even while Black’s rook attacks your pawns.',
   'Tu torre de d7 ya está detrás de los peones negros. Lleva la segunda torre a e7. Las dos pueden coordinarse contra el rey de la última fila aunque la torre negra ataque tus peones.',
   'd7 的白车已经深入黑兵后方，把另一辆车也调到 e7。即使黑车在攻击你的兵，双车也能配合威胁底线上的黑王。']
 ],
 'endgame-bishop-against-knight': [
  ['Bishop and passed pawn against knight', 'Alfil y peón pasado contra caballo', '象与通路兵对马'],
  ['Your king is keeping Black away from d8. Start with Bb4+ to drive the defending king farther from the pawn. The bishop can change the line of attack while the white pawn stays ready to promote.',
   'Tu rey mantiene al negro lejos de d8. Empieza con Ab4+ para alejar al rey defensor del peón. El alfil puede cambiar la línea de ataque mientras el peón sigue listo para coronar.',
   '白王挡住了黑王接近 d8 的路。先象到 b4 将军，赶远黑王。白象能调整攻击方向，让白兵继续等待升变机会。']
 ],
 'endgame-pawn-fortress': [
  ['Pawn fortress at the edge', 'Fortaleza de peones en el borde', '边线兵的堡垒'],
  ['The h6-pawn blocks the h7-pawn. Try g4 and see why an extra pawn cannot break this corner setup. When the white king takes away all the black king’s moves without giving check, the result is stalemate.',
   'El peón de h6 bloquea al de h7. Prueba g4 y observa por qué el peón de más no rompe esta defensa de esquina. Si el rey blanco quita todas las jugadas negras sin dar jaque, es ahogado.',
   'h6 白兵和 h7 黑兵互相挡住。试着走 g4，看看多一个兵为什么也打不开这个角落。白王封住黑方所有合法步却没有将军时，就是逼和。']
 ],
 'endgame-queen-checks-and-promotion': [
  ['Queen checks before promotion', 'Da jaques antes de coronar', '先用后将军再升变'],
  ['Your g7-pawn is one square from promotion, but the black queen can cause trouble with checks. Start with Qb8+. The forcing check gives you time to improve the queen before committing the pawn.',
   'Tu peón de g7 está a una casilla de coronar, pero la dama negra puede complicarlo con jaques. Empieza con Db8+. El jaque te da tiempo para mejorar la posición de tu dama antes de avanzar el peón.',
   'g7 白兵离升变只差一步，但黑后还有连续将军的机会。先后到 b8 将军。逼黑方应将，就有时间调整白后，再决定如何推进兵。']
 ],
 'endgame-rook-bishop-cochrane-defense': [
  ['Rook and bishop versus rook', 'Torre y alfil contra torre', '车象对车'],
  ['As Black, move your rook to e1. The bishop on e4 sits in front of its king on the same file, so moving the bishop would expose the king to your rook. Stay flexible and hold the draw.',
   'Con negras, lleva la torre a e1. El alfil de e4 está delante de su rey en la misma columna. Si se apartara, dejaría al rey expuesto a tu torre. Mantén la flexibilidad y defiende las tablas.',
   '执黑，把车走到 e1。e4 的白象正挡在白王前面，同处一条纵线。象若离开，白王就会被黑车将军。保持灵活，争取守和。']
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
