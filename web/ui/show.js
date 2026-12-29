const {parent,book} = require('../../shared/show-stc');
const labels = {
  en:{loading:'Loading…',totals:'Series results',games:'Games',score:'Score',pairs:'Opening pairs',wins:'Wins',draws:'Draws',losses:'Losses',opening:'Opening',bins:'Points per opening pair',method:'Method'},
  es:{loading:'Cargando…',totals:'Resultados de la serie',games:'Partidas',score:'Puntuación',pairs:'Pares de aperturas',wins:'Victorias',draws:'Tablas',losses:'Derrotas',opening:'Apertura',bins:'Puntos por par de aperturas',method:'Método'},
  zh:{loading:'加载中…',totals:'系列赛战绩',games:'对局数',score:'得分率',pairs:'开局配对数',wins:'胜',draws:'和',losses:'负',opening:'开局',bins:'各开局对的得分',method:'统计方法'}
};
exports.render = lang => {
  const t = labels[lang];
  const runLabel = {en:'Show run',es:'Serie de Show',zh:'展示赛批次'}[lang] || 'Show run';
  const metric = (id,title) => `<div><dt>${title}</dt><dd id="show-${id}">—</dd></div>`;
  return `<main id="main-content" class="ui-page ui-layout-database">
    <link rel="stylesheet" href="/css/archive.css">
    <header class="archive-heading"><div><p class="eyebrow">Show · STC SPRT</p>
      <h1>BT4 quiet table <span class="archive-versus">vs.</span> Stockfish</h1>
      <p class="archive-control"><span>10 + 0.1</span><span>1T · 16 MiB</span><span id="show-status" role="status">${t.loading}</span></p>
    </div></header>
    <label class="ui-field" id="show-run-field" hidden>${runLabel}
      <select id="show-run"></select>
    </label>
    <div class="archive-overview">
      <section class="ui-panel archive-card"><h2>BT4 · ${t.totals}</h2>
        <dl class="archive-metrics archive-totals">${metric('games',t.games)}${metric('score',t.score)}${metric('pairs',t.pairs)}
        ${metric('wins',t.wins)}${metric('draws',t.draws)}${metric('losses',t.losses)}</dl>
        <p id="show-time" class="ui-muted"></p>
        <form id="show-download"><label>${t.opening} <input type="number" min="1" required name="pair" disabled></label>
          <button class="ui-button ui-secondary" disabled>PGN × 2</button></form>
      </section>
      <section class="ui-panel archive-card"><h2>SPRT · [0, +2] nElo</h2>
        <dl class="archive-metrics archive-totals">${metric('lower','H₀')}${metric('llr','LLR')}${metric('upper','H₁')}</dl>
        <p>α = β = 5% · <span id="show-batch"></span></p>
        <p>${t.bins} <strong id="show-bins"></strong></p>
        <p class="ui-muted">LLR · 32 ${t.games.toLowerCase()} / 16 ${t.pairs.toLowerCase()}</p>
      </section>
    </div>
    <section class="ui-panel archive-card"><h2>${t.method}</h2>
      <p><a href="https://github.com/official-stockfish/books/blob/master/${book}.zip">${book}</a> · fastchess 7fe3497 · ↔ 2 × FEN</p>
      <p id="show-fleet"></p>
      <p>Seed <code id="show-seed"></code> · <span id="show-clock"></span></p>
      <p id="show-build" hidden><a href="https://github.com/official-stockfish/Stockfish/tree/${parent}">Stockfish ${parent.slice(0,12)}</a> ·
      <a href="https://github.com/FranciscoChen/Stockfish/commit/d0c359529176d58e255fc8879a10bcc3aa810233">Quiet policy table 61863759802a</a> · NNUE f12a5c2e781c</p>
    </section><script defer src="/js/show.js"></script></main>`;
};
