/* Strategy chooser: the two ways to win a middlegame, four short lessons each. */
const {practiceCard,trainingBack}=require('./components');
const copy={
 en:{title:'Strategy',intro:'Two plans win most middlegames. Build a net around the king, or around the road of a passed pawn.',nets:[['king','King attack net','Count your pieces that aim at the squares around the king. Three or more, few defenders and no exits: look for checkmate.'],['pawn','Passed pawn net','Look at the squares between the pawn and promotion. Once your pieces control them, the pawn becomes a queen.']],more:'More ideas from AlphaZero'},
 es:{title:'Estrategia',intro:'Dos planes ganan la mayoría de los medios juegos. Teje una red alrededor del rey o en el camino de un peón pasado.',nets:[['king','Red de ataque al rey','Cuenta tus piezas que apuntan a las casillas que rodean al rey. Tres o más, pocos defensores y ninguna salida: busca el mate.'],['pawn','Red del peón pasado','Mira las casillas entre el peón y la coronación. Cuando tus piezas las controlan, el peón se convierte en dama.']],more:'Más ideas de AlphaZero'},
 zh:{title:'战略',intro:'中局取胜主要靠两种计划：围绕王织网，或沿着通路兵的道路织网。',nets:[['king','攻王之网','数一数瞄准王周围格子的己方棋子。达到三个以上、防守子少、又没有出路时，就寻找将杀。'],['pawn','通路兵之网','观察兵到升变格之间的格子。当你的棋子控制了它们，兵就能变成后。']],more:'更多 AlphaZero 的思路'}
};
exports.render=lang=>{
 const t=copy[lang],lessons=require('../training/curriculum').courses.strategy;
 return `<main id="main-content" class="ui-page endgames-page"><header>${trainingBack(lang)}<h1>${t.title}</h1><p>${t.intro}</p></header>${t.nets.map(([net,name,text])=>`<section class="endgame-level"><div><h2>${name}</h2><p>${text}</p></div><div class="practice-cards">${lessons.filter(lesson=>lesson.net===net).map(lesson=>practiceCard(lang,'strategy',lesson,'')).join('')}</div></section>`).join('')}<a class="ui-button ui-secondary" href="/${lang}/training/strategy?lesson=${lessons.find(lesson=>!lesson.net).id}">${t.more}</a></main>`;
};
