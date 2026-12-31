const {coordinates,historyRail,iconButton,trainingBack}=require('./components');
// Practising an opening: its own layout around the same board, history, engine and book.
function practice(lang,{side,move,level}){
 const t={en:['Moves','moves','Hint','Restart','Openings'],es:['Jugadas','jugadas','Pista','Reiniciar','Aperturas'],zh:['回合','回合','提示','重新开始','开局']}[lang];
 return `<div class="study-practice" data-side="${side}" data-move="${move}" data-level="${level}">${trainingBack(lang,'/openings'+(side==='b'?'?side=b':''),t[4])}<select id="practice-moves" aria-label="${t[0]}">${[2,4,6,8].map(n=>`<option value="${n}"${n===4?' selected':''}>${n} ${t[1]}</option>`).join('')}</select>${iconButton({id:'practice-hint',label:t[2],path:'M9 18h6m-5 3h4M9 15c0-2-4-3.5-4-7a7 7 0 0 1 14 0c0 3.5-4 5-4 7H9z'})}${iconButton({id:'practice-restart',label:t[3],path:'M3 11a9 9 0 1 1 2 6M3 4v7h7'})}</div>`;
}
exports.render=(language,opening=null)=>{
 const lang=['en','es','zh'].includes(language)?language:'en';
 const files={en:['Import PGN','Export PGN'],es:['Importar PGN','Exportar PGN'],zh:['导入 PGN','导出 PGN']}[lang];
 const t=opening?{en:['Openings','Variations'],es:['Aperturas','Variantes'],zh:['开局','变化']}[lang]:{en:['Analysis board','Variations'],es:['Tablero de análisis','Variantes'],zh:['分析棋盘','变化']}[lang];
 return `<main id="main-content" class="game-shell" data-analysis-board><h1 class="analysis-sr-only">${t[0]}</h1><p id="study-load-status" role="alert" hidden></p><div class="round__app">${historyRail(lang)}<div class="round__app__board"><div class="cg-wrap"><cg-container><cg-board aria-label="${t[0]}"></cg-board>${coordinates()}</cg-container></div></div><div class="study-actions">${opening?practice(lang,opening):`<div class="study-files">
 ${iconButton({id:'study-import',label:files[0],path:'M12 16V3m-4 4 4-4 4 4M5 13v7h14v-7'})}
 ${iconButton({id:'study-export',label:files[1],path:'M12 3v13m-4-4 4 4 4-4M5 16v4h14v-4'})}
 <input id="study-pgn-file" type="file" accept=".pgn,application/x-chess-pgn,text/plain" hidden><output id="study-pgn-status" role="status"></output>
 </div>`}</div></div><dialog id="study-tree-dialog" class="board-settings-dialog study-tree-dialog" aria-labelledby="study-tree-title"><div class="study-tree-heading"><h2 id="study-tree-title">${t[1]}</h2>${iconButton({id:'study-tree-close',label:lang==='es'?'Cerrar':lang==='zh'?'关闭':'Close',path:'M6 6l12 12M18 6 6 18'})}</div><p id="study-tree-error" role="alert" hidden></p><div id="study-tree-content" class="variation-tree"></div></dialog></main>`;
};
