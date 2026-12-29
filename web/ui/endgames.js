/* Endgame chooser: three levels of practice games, each card opens the board. */
const copy={
 en:{title:'Endgames',intro:'Pick a position and play it out against the engine.',win:'Win',draw:'Hold the draw',levels:['Checkmate a lone king. Every game starts from a new position.','The key ideas behind pawn and rook endings.','Won positions from real games, the kinds that come up most. Convert them.']},
 es:{title:'Finales',intro:'Elige una posición y juégala contra el motor.',win:'Gana',draw:'Consigue tablas',levels:['Da mate a un rey solo. Cada partida empieza en una posición nueva.','Las ideas clave de los finales de peones y torres.','Posiciones ganadas de partidas reales, las que más aparecen. Conviértelas.']},
 zh:{title:'残局',intro:'选择一个局面，与引擎对弈到底。',win:'取胜',draw:'守和',levels:['将杀单王。每一局都从新的局面开始。','兵残局和车残局的关键思路。','来自真实对局、最常出现的必胜局面。把优势变成胜利。']}
};
const locales={en:0,es:1,zh:2};
exports.render=lang=>{
 const t=copy[lang]||copy.en,locale=locales[lang]??0,groups=new Map();
 for(const lesson of require('../training/curriculum').courses.endgames){if(!groups.has(lesson.group))groups.set(lesson.group,[]);groups.get(lesson.group).push(lesson);}
 const card=lesson=>`<a class="endgame-card" href="/${lang}/training/endgames?lesson=${lesson.id}"><span class="endgame-board"><cg-board aria-hidden="true" data-endgame-fen="${lesson.fen}"></cg-board></span><strong>${lesson.coaching.titles[locale]}</strong><span class="endgame-goal" data-goal="${lesson.goal}">${t[lesson.goal]}</span></a>`;
 return `<main id="main-content" class="ui-page endgames-page"><header><h1>${t.title}</h1><p>${t.intro}</p></header>${[...groups].map(([name,lessons],index)=>`<section class="endgame-level"><div><h2>${name[locale]}</h2><p>${t.levels[index]}</p></div><div class="endgame-cards">${lessons.map(card).join('')}</div></section>`).join('')}</main>`;
};
