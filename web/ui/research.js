/* Explore: the analysis board first, then other ways into the game. */
const copy={
 en:{title:'Explore',analysis:'Analysis board',text:'Study any position with Stockfish and the opening book, right in your browser.',open:'Open the analysis board',
  cards:[['Openings','Rehearse your first moves with the book beside the board.'],['Strategy','AlphaZero’s ideas: restrict, improve, open lines and attack.'],['Live games','Watch games as they are being played.']]},
 es:{title:'Explorar',analysis:'Tablero de análisis',text:'Estudia cualquier posición con Stockfish y el libro de aperturas, en tu navegador.',open:'Abrir el tablero de análisis',
  cards:[['Aperturas','Practica tus primeras jugadas con el libro junto al tablero.'],['Estrategia','Las ideas de AlphaZero: restringir, mejorar, abrir líneas y atacar.'],['Partidas en vivo','Mira las partidas mientras se juegan.']]},
 zh:{title:'探索',analysis:'分析棋盘',text:'在浏览器中借助 Stockfish 和开局库研究任何局面。',open:'打开分析棋盘',
  cards:[['开局','对照开局库练习最初的几步棋。'],['战略','AlphaZero 的思路：限制、改善、打开线路与进攻。'],['实时对局','观看正在进行的对局。']]}
};
const boards=[
 ['training/openings','rnbqkb1r/pppp1ppp/4pn2/8/2PP4/8/PP2PPPP/RNBQKBNR w KQkq - 0 3','g2g3 g1f3'],
 ['training/strategy','r1bq1r1k/pp2bpp1/2n1p2p/3pP2n/3P3P/2PB1N2/P4PP1/R1BQK2R w KQ - 0 12','g2g4 d3h7'],
 ['lobby?mode=watch','r2q1rk1/ppp2ppp/2np1n2/2b1p1B1/2B1P1b1/2NP1N2/PPP2PPP/R2Q1RK1 w - - 0 8','c3d5'],
];
const board=(fen,arrows)=>`<span class="live-board-frame"><cg-board aria-hidden="true" data-preview-fen="${fen}" data-preview-arrows="${arrows}"></cg-board></span>`;
exports.render=language=>{
 const lang=copy[language]?language:'en',t=copy[lang];
 return `<main id="main-content" class="ui-page explore-page"><h1 class="board-sr-only">${t.title}</h1>
  <section class="explore-hero"><div class="explore-hero-text"><h2>${t.analysis}</h2><p>${t.text}</p><a class="ui-button ui-primary" href="/${lang}/analysis">${t.open}</a></div>
   <a class="explore-hero-board live-board" href="/${lang}/analysis" tabindex="-1" aria-hidden="true"><span class="explore-eval"><span></span></span>${board('r1bq1rk1/4bppp/p2p1n2/npp1p3/4P3/2P2N1P/PPBP1PP1/RNBQR1K1 w - - 0 11','d2d4 b1d2')}</a></section>
  <div class="explore-cards">${boards.map(([path,fen,arrows],i)=>`<a class="explore-card" href="/${lang}/${path}"><span class="live-board">${board(fen,arrows)}</span><span><strong>${t.cards[i][0]}</strong><small>${t.cards[i][1]}</small></span></a>`).join('')}</div>
 </main>`;
};
