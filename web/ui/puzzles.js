/* Puzzles: a page to choose the type, and one board layout for every puzzle. */
const {coordinates,historyRail,backLink,trainingBack,boardCard}=require('./components');
const {types,groups}=require('./puzzle-types');
const locales=['en','es','zh'];
const copy={
 en:{title:'Puzzles',intro:'Choose what to practise, or play a mix.',mix:'Mix',about:'A bit of everything. Each puzzle tells you what to look for.',start:'Play the mix',about4:['Win material with one strong move.','Remove, distract or trap what holds the position.','End the game on the spot.','Few pieces, exact moves.'],
  tactics:'Tactics',advanced:'Advanced tactics',hint:'Hint',restart:'Restart',solution:'Solution',next:'Next',board:'Board',
  text:{right:'Correct.',wrong:'Try another move.',solved:'Solved',hinted:'Solved with a hint',shown:'Here is the solution',retry:'Retry',next:'Continue',loading:'Loading…',none:'Nothing to play here right now.',failed:'Could not load. Reconnect and retry.',reload:'Retry loading'}},
 es:{title:'Problemas',intro:'Elige qué practicar o juega una mezcla.',mix:'Mezcla',about:'Un poco de todo. Cada problema te dice qué buscar.',start:'Jugar la mezcla',about4:['Gana material con una jugada fuerte.','Elimina, distrae o atrapa lo que sostiene la posición.','Termina la partida en el acto.','Pocas piezas, jugadas exactas.'],
  tactics:'Táctica',advanced:'Táctica avanzada',hint:'Pista',restart:'Reiniciar',solution:'Solución',next:'Siguiente',board:'Tablero',
  text:{right:'Correcto.',wrong:'Prueba otra jugada.',solved:'Resuelto',hinted:'Resuelto con una pista',shown:'Esta es la solución',retry:'Reintentar',next:'Continuar',loading:'Cargando…',none:'Ahora mismo no hay nada que jugar aquí.',failed:'No se pudo cargar. Vuelve a conectarte y reintenta.',reload:'Reintentar carga'}},
 zh:{title:'习题',intro:'选择想练习的类型，或者混合练习。',mix:'混合',about:'各种类型都有。每道题都会告诉你该找什么。',start:'开始混合练习',about4:['用一步强着赢得子力。','消除、引开或困住防守棋子。','当场结束对局。','棋子不多，着法要准。'],
  tactics:'战术',advanced:'高级战术',hint:'提示',restart:'重新开始',solution:'答案',next:'下一题',board:'棋盘',
  text:{right:'正确。',wrong:'换一步试试。',solved:'已解出',hinted:'借助提示解出',shown:'答案如下',retry:'重试',next:'继续',loading:'加载中…',none:'这里暂时没有习题。',failed:'无法加载，请重新连接后再试。',reload:'重新加载'}}
};
// Beginner lessons: one idea each, its name and what to look for, with easy puzzles of that kind only.
const lessons={
 hanging:{
  en:['Hanging pieces','One of your opponent’s pieces has no defender. Take it for free.'],
  es:['Piezas colgadas','Una pieza rival no tiene defensa. Captúrala gratis.'],
  zh:['无保护的棋子','对方有一个棋子没有保护。直接吃掉它。']},
 trades:{
  en:['Good trades','Give up a cheaper piece for a more valuable one. Queen 9, rook 5, bishop 3, knight 3, pawn 1.'],
  es:['Buenos cambios','Entrega una pieza barata por otra más valiosa. Dama 9, torre 5, alfil 3, caballo 3, peón 1.'],
  zh:['有利的交换','用价值低的棋子换价值高的棋子。后9，车5，象3，马3，兵1。']},
 forks:{type:'fork',
  en:['Forks','Attack two pieces with one move. Your opponent can save only one of them.'],
  es:['Ataque doble','Ataca dos piezas con una sola jugada. Tu rival solo puede salvar una.'],
  zh:['捉双','一步棋同时攻击两个棋子。对方只能救走一个。']},
 backRank:{type:'backRankMate',
  en:['Back-rank mates','The king is stuck behind his own pawns. Checkmate him on the last rank.'],
  es:['Mate del pasillo','El rey está encerrado tras sus propios peones. Dale mate en la última fila.'],
  zh:['底线将杀','王被自己的兵挡住了去路。在底线将杀他。']}
};
const data=value=>JSON.stringify(value).replace(/&/g,'&amp;').replace(/"/g,'&quot;');
// `type` stays the same for the whole page; without it, every puzzle names its own.
function board(lang,{level='',theme='mixed',type='',title,idea='',back}){
 const t=copy[lang],locale=locales.indexOf(lang);
 const names=Object.fromEntries(Object.entries(types).map(([id,texts])=>[id,texts.map(text=>text[locale])]));
 const action=(id,label,path)=>`<button type="button" id="puzzle-${id}" class="puzzle-action" disabled><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg><span>${label}</span></button>`;
 return `<main id="main-content" class="game-shell"><div id="puzzle-app" class="round__app" data-level="${level}" data-theme="${theme}" data-type="${type}" data-types="${data(names)}" data-copy="${data(t.text)}">
 <header class="puzzle-heading">${back}<h1 id="puzzle-title">${title}</h1><p id="puzzle-idea">${idea}</p></header>
 <div class="round__app__board"><div class="cg-wrap"><cg-container><cg-board aria-label="${t.board}"></cg-board>${coordinates()}</cg-container></div></div>
 ${historyRail(lang)}
 <div class="study-actions"><p id="puzzle-status" role="status" aria-live="polite"></p><button type="button" id="puzzle-reload" class="ui-button" hidden>${t.text.reload}</button><div class="puzzle-actions">${action('hint',t.hint,'M9 18h6m-5 3h4M9 15c0-2-4-3.5-4-7a7 7 0 0 1 14 0c0 3.5-4 5-4 7H9z')}${action('restart',t.restart,'M3 11a9 9 0 1 1 2 6M3 4v7h7')}${action('solution',t.solution,'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zm7 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0')}${action('next',t.next,'M4 12h15m-6-6 6 6-6 6')}</div></div>
 </div></main>`;
}
exports.training=(lang,level)=>{
 const lesson=lessons[level],[title,idea]=lesson?.[lang]||[copy[lang][level==='advanced'?'advanced':'tactics']];
 return board(lang,{level,type:lesson?lesson.type||level:'',title,idea,back:trainingBack(lang)});
};
exports.render=(lang,type)=>{
 const t=copy[lang],locale=locales.indexOf(lang),offered=Object.assign({},...groups.map(([,items])=>items));
 if(type==='mix'||Object.hasOwn(offered,type||'')){
  const [name,idea]=type==='mix'?[]:types[type];
  return board(lang,{theme:type==='mix'?'mixed':type,type:type==='mix'?'':type,title:name?.[locale]||t.mix,idea:idea?.[locale],back:backLink(`/${lang}/puzzles`,t.title)});
 }
 const link=id=>`/${lang}/puzzles?type=${id}`,[mixFen,mixArrows]=offered.discoveredAttack;
 const card=([id,[fen,arrows]])=>boardCard(link(id),{fen,arrows,title:types[id][0][locale]},`<small>${types[id][1][locale]}</small>`);
 return `<main id="main-content" class="ui-page endgames-page puzzles-page"><header>${trainingBack(lang)}<h1>${t.title}</h1><p>${t.intro}</p></header>
 <a class="training-start" href="${link('mix')}"><span><strong>${t.mix}</strong><span>${t.about}</span><span class="ui-button ui-primary">${t.start}</span></span><span class="practice-board"><cg-board aria-hidden="true" data-preview-fen="${mixFen}" data-preview-arrows="${mixArrows}"></cg-board></span></a>
 ${groups.map(([name,items],i)=>`<section class="endgame-level"><div><h2>${name[locale]}</h2><p>${t.about4[i]}</p></div><div class="practice-cards">${Object.entries(items).map(card).join('')}</div></section>`).join('')}</main>`;
};
