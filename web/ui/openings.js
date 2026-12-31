/* Openings: one first move per card, by difficulty. White plays it, or Black answers it. */
const {practiceCard,trainingBack}=require('./components');
const copy={
 en:{title:'Openings',side:'Your side',sides:['White','Black'],answer:'Answer ',levels:['Beginner','Advanced','Expert'],about:['Easy to understand.','The best move.','Expand your repertoire.']},
 es:{title:'Aperturas',side:'Tu bando',sides:['Blancas','Negras'],answer:'Responde a ',levels:['Principiante','Avanzado','Experto'],about:['Fácil de entender.','La mejor jugada.','Amplía tu repertorio.']},
 zh:{title:'开局',side:'执棋方',sides:['白棋','黑棋'],answer:'应对 ',levels:['初级','高级','专家'],about:['容易理解。','最佳着法。','拓展你的开局库。']}
};
// Level, move and the pawn or knight it leaves on the board.
const moves=[['1.e4','e2e4',0,'pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR'],['1.d4','d2d4',1,'pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR'],['1.Nf3','g1f3',2,'pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R'],['1.c4','c2c4',2,'pppppppp/8/8/2P5/8/PP1PPPPP/RNBQKBNR']];
// The side to move in a preview is the side at the bottom.
const lessons=['w','b'].flatMap(side=>moves.map(([name,move,level,rest])=>({id:move+side,side,move,level,name,fen:`rnbqkbnr/${rest} ${side} KQkq - 0 1`})));
exports.find=id=>lessons.find(lesson=>lesson.id===id);
exports.render=(lang,side)=>{
 const t=copy[lang],locale=Object.keys(copy).indexOf(lang),black=side==='b';
 const card=lesson=>{const titles=[];titles[locale]=(lesson.side==='b'?t.answer:'')+lesson.name;
  return practiceCard(lang,'openings',{...lesson,coaching:{titles}},`<span class="opening-about">${t.about[lesson.level]}</span><span class="practice-goal">${t.levels[lesson.level]}</span>`);};
 const tab=(value,i)=>`<label><input type="radio" name="side" value="${value}"${(value==='b')===black?' checked':''}>${t.sides[i]}</label>`;
 return `<main id="main-content" class="ui-page endgames-page openings-page"><header>${trainingBack(lang)}<h1>${t.title}</h1><fieldset class="opening-sides"><legend class="board-sr-only">${t.side}</legend>${['w','b'].map(tab).join('')}</fieldset></header>${['w','b'].map(value=>`<div class="practice-cards" data-side="${value}">${lessons.filter(lesson=>lesson.side===value).map(card).join('')}</div>`).join('')}</main>`;
};
