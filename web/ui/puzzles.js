const {coordinates,progress,iconButton,historyRail}=require('./components');
const labels={
 en:{training:'Training',puzzles:'Puzzles',type:'Puzzle type',mixed:'Mixed',hint:'Hint',retry:'Restart puzzle',next:'Next puzzle',solution:'Show solution',retryLoad:'Retry loading',moves:'Puzzle moves',loading:'Loading…',level:'Difficulty',beginner:'Beginner',intermediate:'Intermediate',advanced:'Advanced'},
 es:{training:'Entrenamiento',puzzles:'Problemas',type:'Tipo de problema',mixed:'Mixto',hint:'Pista',retry:'Reiniciar problema',next:'Siguiente problema',solution:'Mostrar solución',retryLoad:'Reintentar carga',moves:'Jugadas del problema',loading:'Cargando…',level:'Dificultad',beginner:'Principiante',intermediate:'Intermedio',advanced:'Avanzado'},
 zh:{training:'训练',puzzles:'习题',type:'习题类型',mixed:'混合',hint:'提示',retry:'重新开始',next:'下一题',solution:'显示答案',retryLoad:'重新加载',moves:'习题着法',loading:'加载中…',level:'难度',beginner:'初级',intermediate:'中级',advanced:'高级'}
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
 forks:{
  en:['Forks','Attack two pieces with one move. Your opponent can save only one of them.'],
  es:['Ataque doble','Ataca dos piezas con una sola jugada. Tu rival solo puede salvar una.'],
  zh:['捉双','一步棋同时攻击两个棋子。对方只能救走一个。']},
 backRank:{
  en:['Back-rank mates','The king is stuck behind his own pawns. Checkmate him on the last rank.'],
  es:['Mate del pasillo','El rey está encerrado tras sus propios peones. Dale mate en la última fila.'],
  zh:['底线将杀','王被自己的兵挡住了去路。在底线将杀他。']}
};
exports.render=function(language,level=''){
 const lang=labels[language]?language:'en',t=labels[lang],lesson=lessons[level]?.[lang];
 const icon=(id,label,path)=>iconButton({id:'puzzle-'+id,label,path,disabled:true});
 return `<main id="main-content" class="ui-page learning-page"><section id="puzzle-app" class="learning-workspace" data-level="${level}"><section class="learning-board-area"><div class="learning-mobile-bar"><h1>${lesson?lesson[0]:t.puzzles}</h1>${icon('library-open',t.training,'M12 5c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1zm0 0v15')}${icon('mobile-hint',t.hint,'M9 18h6m-5 3h4M9 15c0-2-4-3.5-4-7a7 7 0 0 1 14 0c0 3.5-4 5-4 7H9z')}${icon('mobile-restart',t.retry,'M3 11a9 9 0 1 1 2 6M3 4v7h7')}</div><div class="learning-board-wrap"><cg-board aria-label="${t.puzzles}"></cg-board>${coordinates()}</div></section><aside id="puzzle-sidebar" class="learning-sidebar puzzle-details">${lesson?`<h1>${lesson[0]}</h1><p id="puzzle-lesson">${lesson[1]}</p>`:`${level?`<label class="ui-field">${t.level}<select id="puzzle-level"><option value="beginner">${t.beginner}</option><option value="intermediate">${t.intermediate}</option><option value="advanced">${t.advanced}</option></select></label>`:''}<label class="ui-field">${t.type}<select id="puzzle-type"><option value="mixed">${t.mixed}</option></select></label>`}<span id="puzzle-rating" class="ui-muted"></span><p id="puzzle-status" role="status" aria-live="polite">${t.loading}</p>${progress({id:'puzzle-progress',label:t.moves})}${historyRail(lang)}<div class="ui-actions"><button id="puzzle-hint" class="ui-button">${t.hint}</button><button id="puzzle-restart" class="ui-button">${t.retry}</button>${icon('next',t.next,'M4 12h15m-6-6 6 6-6 6')}<button id="puzzle-solution" class="ui-button ui-quiet" disabled>${t.solution}</button><button id="puzzle-reload" class="ui-button" hidden>${t.retryLoad}</button></div><p id="puzzle-connection" role="status" hidden></p><p id="puzzle-themes" class="ui-muted"></p></aside></section><dialog id="puzzle-library-dialog" class="learning-library-dialog"><button id="puzzle-library-close" class="ui-icon-button" aria-label="Close">×</button><div id="puzzle-library-slot"></div></dialog></main>`;

};
