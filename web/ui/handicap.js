/* Handicap games: start with every piece against pawns, then with fewer and fewer. */
const {practiceCard,trainingBack}=require('./components');
const copy={
 en:{title:'Play with extra pieces',intro:'More pieces means more power. Beat Stockfish while it has only pawns, then try again with fewer pieces of your own.',extra:'extra',pieces:['Queen','Rook','Bishop','Knight','Pawn']},
 es:{title:'Juega con más piezas',intro:'Más piezas significan más fuerza. Gana a Stockfish cuando solo tiene peones y repite con cada vez menos piezas.',extra:'de ventaja',pieces:['Dama','Torre','Alfil','Caballo','Peón']},
 zh:{title:'多子对局',intro:'棋子越多，力量越大。先战胜只有兵的 Stockfish，再用更少的棋子继续挑战。',extra:'子力优势',pieces:['后','车','象','马','兵']}
};
const values=[9,5,3,3,1];
exports.render=lang=>{
 const t=copy[lang];
 return `<main id="main-content" class="ui-page endgames-page handicap-page"><header>${trainingBack(lang)}<h1>${t.title}</h1><p>${t.intro}</p><ul class="piece-values">${t.pieces.map((name,i)=>`<li>${name} <strong>${values[i]}</strong></li>`).join('')}</ul></header><div class="practice-cards">${require('../training/curriculum').courses.handicap.map(lesson=>practiceCard(lang,'handicap',lesson,`<span class="practice-goal">+${lesson.advantage} ${t.extra}</span>`)).join('')}</div></main>`;
};
