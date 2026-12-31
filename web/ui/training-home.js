/* Training: the tutorial first, then every lesson by level. */
const {courses}=require('../training/curriculum');
const start=id=>courses.endgames.find(lesson=>lesson.id===id).fen;
const copy={
 en:{title:'Training',tutorial:'Tutorial',text:'New to chess? Move every piece, then give your first checkmate.',open:'Start the tutorial',levels:['Beginner','Intermediate','Expert']},
 es:{title:'Entrenamiento',tutorial:'Tutorial',text:'¿Empiezas en el ajedrez? Mueve cada pieza y da tu primer jaque mate.',open:'Empezar el tutorial',levels:['Principiante','Intermedio','Experto']},
 zh:{title:'训练',tutorial:'教程',text:'刚开始学棋？走一走每种棋子，然后完成你的第一次将杀。',open:'开始教程',levels:['初级','中级','高级']}
};
// Each lesson: path, position, arrows, then its name and idea in every language.
const levels=[[
 ['endgames#level-1','4k3/8/4K3/8/8/8/7Q/8 w - - 0 1','h2h8',{en:['Basic checkmates','Queen or rook against a lone king.'],es:['Mates básicos','Dama o torre contra rey solo.'],zh:['基本杀法','用后或车将杀单王。']}],
 ['handicap','4k3/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQ - 0 1','',{en:['Material advantage','Win with a bigger army.'],es:['Ventaja material','Gana con un ejército mayor.'],zh:['子力优势','用更多的棋子取胜。']}],
 ['special','r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4','e1g1',{en:['Special moves','Castling, en passant, promotion.'],es:['Jugadas especiales','Enroque, al paso, coronación.'],zh:['特殊走法','王车易位、吃过路兵、升变。']}],
 ['rules','7k/8/6Q1/5K2/8/8/8/8 w - - 0 1','',{en:['Special rules','Stalemate and other draws.'],es:['Reglas especiales','Ahogado y otras tablas.'],zh:['特殊规则','逼和与其他和棋。']}],
 ['hanging-pieces','rnbqkb1r/pppp1ppp/8/4p3/4P1n1/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3','d1g4',{en:['Hanging pieces','Take what nobody defends.'],es:['Piezas colgadas','Captura lo que nadie defiende.'],zh:['无保护的棋子','吃掉没有保护的棋子。']}],
 ['trades','rnbqkb1r/pppppppp/5n2/4P3/8/8/PPPP1PPP/RNBQKBNR w KQkq - 1 3','e5f6',{en:['Good trades','Give less, get more.'],es:['Buenos cambios','Entrega menos, gana más.'],zh:['有利的交换','以小换大。']}],
 ['forks','r1b1kb1r/pp1p1ppp/2n1pq2/1N6/4P3/8/PPPP1PPP/R1BQKBNR w KQkq - 0 6','b5c7 c7e8 c7a8',{en:['Forks','Attack two pieces at once.'],es:['Ataque doble','Ataca dos piezas a la vez.'],zh:['捉双','同时攻击两个棋子。']}],
 ['back-rank','6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1','d1d8',{en:['Back-rank mates','Checkmate in one move.'],es:['Mate del pasillo','Jaque mate en una jugada.'],zh:['底线将杀','一步将杀。']}]
],[
 ['openings','rnbqkb1r/pppp1ppp/4pn2/8/2PP4/8/PP2PPPP/RNBQKBNR w KQkq - 0 3','g2g3 g1f3',{en:['Openings','Rehearse your first moves.'],es:['Aperturas','Practica tus primeras jugadas.'],zh:['开局','练习最初的几步棋。']}],
 ['tactics','r1bqkbnr/ppp2ppp/2np4/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4','b5e8',{en:['Tactics','A mix of forks, pins, skewers and more.'],es:['Táctica','Una mezcla de ataques dobles, clavadas, enfiladas y más.'],zh:['战术','捉双、牵制、串击等混合练习。']}],
 ['endgames#level-2',start('endgame-lucena'),'',{en:['Endgames','The key pawn and rook endings.'],es:['Finales','Los finales clave de peones y torres.'],zh:['残局','关键的兵残局和车残局。']}],
 ['/puzzles','6rk/6np/p3Q1p1/1p2B3/8/PP5P/2P3PK/4q3 w - - 1 35','e5g7 e6e1',{en:['Puzzles','Choose a type, or play a mix.'],es:['Problemas','Elige un tipo o juega una mezcla.'],zh:['习题','选择类型，或混合练习。']}]
],[
 ['tactics?level=advanced','r6k/pp2r2p/4Rp1Q/3p4/8/1N1P2b1/PqP3PP/7K w - - 0 25','e6e7',{en:['Advanced tactics','A harder mix of every other kind.'],es:['Táctica avanzada','Una mezcla más difícil de todo lo demás.'],zh:['高级战术','其他各类更难的混合练习。']}],
 ['endgames#level-3',start('endgame-rook-2v1'),'',{en:['Winning endgames','Convert won positions from real games.'],es:['Finales ganados','Convierte posiciones ganadas de partidas reales.'],zh:['必胜残局','把真实对局中的胜势变成胜利。']}],
 ['strategy','r4rk1/pb3p1p/1qn1p1pQ/1p1pP3/3P4/P2B1N2/1P3PPP/R4RK1 w - - 0 18','h6h7 d3h7 f3g5',{en:['Strategy','Attack the king or push a passed pawn.'],es:['Estrategia','Ataca al rey o avanza un peón pasado.'],zh:['战略','进攻王，或推进通路兵。']}]
]];
const address=(lang,path)=>`/${lang}${path[0]==='/'?path:'/training/'+path}`;
// The site menu lists the same lessons.
exports.links=lang=>levels.map(lessons=>lessons.map(([path,,,words])=>[address(lang,path),words[lang][0]]));
const board=(fen,arrows)=>`<span class="practice-board"><cg-board aria-hidden="true" data-preview-fen="${fen}" data-preview-arrows="${arrows}"></cg-board></span>`;
exports.render=lang=>{
 const t=copy[lang];
 const card=([path,fen,arrows,words])=>`<a class="practice-card" href="${address(lang,path)}">${board(fen,arrows)}<span><strong>${words[lang][0]}</strong><small>${words[lang][1]}</small></span></a>`;
 return `<main id="main-content" class="ui-page training-home"><h1>${t.title}</h1>
  <a class="training-start" href="/${lang}/training/tutorial"><span><strong>${t.tutorial}</strong><span>${t.text}</span><span class="ui-button ui-primary">${t.open}</span></span>${board('8/8/8/8/3R4/8/8/8 w - - 0 1','d4d8 d4h4 d4d1 d4a4')}</a>
  ${levels.map((lessons,i)=>`<section class="training-level"><h2>${t.levels[i]}</h2><div>${lessons.map(card).join('')}</div></section>`).join('')}
 </main>`;
};
