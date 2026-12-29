/* Player profile markup and copy. web/js/u.js fills it from /api/profile. */
const copy = {
 en:{rating:'Rating',peak:'Peak',month:'Last 30 days',rated:'Rated games',curve:'Rating history',noCurve:'Your rating curve starts with a rated game.',noCurveOther:'No rated games yet.',
  active:'Active games',noActive:'No games in progress.',record:'Results',noRecord:'No finished games yet.',history:'Game history',noGames:'No games to show.',
  filter:'Filter games',filters:{all:'All',win:'Wins',loss:'Losses',draw:'Draws'},outcome:{win:'Won',loss:'Lost',draw:'Draw'},
  speeds:{bullet:'Bullet',blitz:'Blitz',rapid:'Rapid',classical:'Classical'},
  states:{1:'Checkmate',2:'Stalemate',3:'Insufficient material',4:'Threefold repetition',5:'50-move rule',6:'Time out',7:'Resignation',8:'Draw agreed'},
  play:'Play a game',settings:'Settings',invite:'Invite to play',inviteTerms:'5+0 · Casual',invited:'Invitation sent.',more:'Show more games',retry:'Try again',error:'Could not load this profile.',gamesError:'Could not load games.',
  since:'Member since',yourTurn:'Your move',theirTurn:'Opponent’s move',white:'White to move',black:'Black to move',ratedGame:'Rated',casual:'Casual',guest:'Guest',level:'Level',versus:'vs',start:'Start',loading:'Loading…',
  fair:'Fair play',checks:'Automated checks',suspicion:'Suspicion',flagged:'Flagged games',about:'About these checks',note:'Automated warning, not a verdict. The rate counts flagged games, not proven cheating. Based on up to 32 human games from the last 30 days.',
  fairStatus:{'insufficient-data':'Not enough data',flagged:'Flagged by automated checks',watch:'Warning signals','no-flag':'No flag in analysed games',bot:'Computer account',unavailable:'Analysis unavailable'},
  coverage:'{observed} games observed, {moves} moves evaluated. {flagged} of {analysed} analysed games flagged.',pending:'{observed} human games observed; more analysis is needed.'},
 es:{rating:'Clasificación',peak:'Máximo',month:'Últimos 30 días',rated:'Partidas clasificatorias',curve:'Historial de clasificación',noCurve:'Tu curva empieza con una partida clasificatoria.',noCurveOther:'Aún no hay partidas clasificatorias.',
  active:'Partidas en curso',noActive:'No hay partidas en curso.',record:'Resultados',noRecord:'Aún no hay partidas terminadas.',history:'Historial de partidas',noGames:'No hay partidas para mostrar.',
  filter:'Filtrar partidas',filters:{all:'Todas',win:'Victorias',loss:'Derrotas',draw:'Tablas'},outcome:{win:'Victoria',loss:'Derrota',draw:'Tablas'},
  speeds:{bullet:'Bala',blitz:'Relámpago',rapid:'Rápida',classical:'Clásica'},
  states:{1:'Jaque mate',2:'Ahogado',3:'Material insuficiente',4:'Triple repetición',5:'Regla de los 50 movimientos',6:'Tiempo agotado',7:'Rendición',8:'Tablas acordadas'},
  play:'Jugar una partida',settings:'Ajustes',invite:'Invitar a jugar',inviteTerms:'5+0 · Amistosa',invited:'Invitación enviada.',more:'Mostrar más partidas',retry:'Reintentar',error:'No se pudo cargar este perfil.',gamesError:'No se pudieron cargar las partidas.',
  since:'Miembro desde',yourTurn:'Tu turno',theirTurn:'Turno del rival',white:'Juegan blancas',black:'Juegan negras',ratedGame:'Clasificatoria',casual:'Amistosa',guest:'Invitado',level:'Nivel',versus:'contra',start:'Inicio',loading:'Cargando…',
  fair:'Juego limpio',checks:'Controles automáticos',suspicion:'Sospecha',flagged:'Partidas señaladas',about:'Sobre estos controles',note:'Aviso automático, no un veredicto. La tasa cuenta partidas señaladas, no trampas demostradas. Basado en hasta 32 partidas humanas de los últimos 30 días.',
  fairStatus:{'insufficient-data':'Datos insuficientes',flagged:'Señalado por controles automáticos',watch:'Señales de alerta','no-flag':'Sin señales en las partidas analizadas',bot:'Cuenta de ordenador',unavailable:'Análisis no disponible'},
  coverage:'{observed} partidas observadas, {moves} jugadas evaluadas. Señaladas {flagged} de {analysed} analizadas.',pending:'{observed} partidas humanas observadas; se necesita más análisis.'},
 zh:{rating:'等级分',peak:'最高分',month:'最近30天',rated:'排位对局',curve:'等级分走势',noCurve:'完成一盘排位赛后，这里会显示走势。',noCurveOther:'暂无排位对局。',
  active:'进行中的对局',noActive:'暂无进行中的对局。',record:'战绩',noRecord:'暂无已结束的对局。',history:'对局历史',noGames:'暂无对局。',
  filter:'筛选对局',filters:{all:'全部',win:'胜',loss:'负',draw:'和'},outcome:{win:'胜',loss:'负',draw:'和'},
  speeds:{bullet:'子弹',blitz:'闪电',rapid:'快棋',classical:'慢棋'},
  states:{1:'将死',2:'逼和',3:'棋子不足',4:'三次重复',5:'50步规则',6:'超时',7:'认输',8:'协议和棋'},
  play:'开始对弈',settings:'设置',invite:'邀请对弈',inviteTerms:'5+0 · 友谊赛',invited:'邀请已发送。',more:'显示更多对局',retry:'重试',error:'无法加载该资料。',gamesError:'无法加载对局。',
  since:'注册于',yourTurn:'轮到你',theirTurn:'等待对手',white:'白方走棋',black:'黑方走棋',ratedGame:'排位',casual:'友谊',guest:'访客',level:'级别',versus:'对',start:'起始',loading:'加载中…',
  fair:'公平竞赛',checks:'自动检测',suspicion:'可疑程度',flagged:'被标记对局',about:'关于检测',note:'自动提示并非定论。该比例表示被系统标记的对局，而非已证实作弊的对局。依据最近30天内最多32盘人类对局。',
  fairStatus:{'insufficient-data':'数据不足',flagged:'已被自动检测标记',watch:'存在提示信号','no-flag':'已分析对局中未发现标记',bot:'电脑账号',unavailable:'分析暂不可用'},
  coverage:'已观察 {observed} 盘，评估 {moves} 步。已分析的 {analysed} 盘中有 {flagged} 盘被标记。',pending:'已观察 {observed} 盘人类对局，仍需更多分析。'}
};
exports.render = language => {
 const lang = copy[language] ? language : 'en', t = copy[lang];
 const stat = (name, label) => `<div><dt>${label}</dt><dd data-profile="${name}">—</dd></div>`;
 return `<main id="main-content" class="profile" data-profile-page aria-busy="true">
 <script type="application/json" data-profile-copy>${JSON.stringify(t)}</script>
 <section class="profile-hero">
  <div class="profile-identity">
   <span class="profile-avatar" data-profile="avatar" aria-hidden="true"></span>
   <div class="profile-name"><h1 data-profile="username">…</h1><p data-profile="since"></p></div>
   <div class="profile-actions" data-profile="own" hidden><a class="ui-button" href="/${lang}/lobby">${t.play}</a><a class="ui-button ui-secondary" href="/${lang}/settings">${t.settings}</a></div>
   <div class="profile-actions" data-profile="other" hidden><button type="button" class="ui-button" data-profile="invite">${t.invite}</button><small data-profile="invite-status" role="status">${t.inviteTerms}</small></div>
  </div>
  <div class="profile-rating">
   <h2>${t.rating}</h2>
   <p class="profile-rating-value"><strong data-profile="rating">—</strong><span data-profile="deviation"></span></p>
   <dl>${stat('peak', t.peak)}${stat('month', t.month)}${stat('rated', t.rated)}</dl>
  </div>
  <div class="profile-curve" data-profile="curve" role="group" aria-label="${t.curve}"></div>
 </section>
 <p class="profile-error" data-profile="error" role="alert" hidden><span>${t.error}</span> <button type="button" class="ui-button ui-secondary" data-profile="retry">${t.retry}</button></p>
 <div class="profile-body">
  <section class="profile-active" aria-labelledby="profile-active-title">
   <h2 id="profile-active-title">${t.active}</h2>
   <ul data-profile="active"><li class="profile-empty">${t.loading}</li></ul>
  </section>
  <aside class="profile-side">
   <section class="profile-card" aria-labelledby="profile-record-title">
    <h2 id="profile-record-title">${t.record}</h2>
    <div data-profile="record"><p class="profile-empty">${t.loading}</p></div>
   </section>
   <section class="profile-card profile-fair" data-profile="fair" aria-labelledby="profile-fair-title">
    <h2 id="profile-fair-title">${t.fair}</h2>
    <p class="profile-fair-status" data-profile="fair-status">${t.checks}</p>
    <dl>${stat('fair-warning', t.suspicion)}${stat('fair-rate', t.flagged)}</dl>
    <details><summary>${t.about}</summary><p data-profile="fair-coverage"></p><p>${t.note}</p></details>
   </section>
  </aside>
  <section class="profile-history" aria-labelledby="profile-history-title">
   <header><h2 id="profile-history-title">${t.history}</h2>
    <div class="profile-filters" role="group" aria-label="${t.filter}">${Object.entries(t.filters).map(([value, label]) => `<button type="button" data-filter="${value}" aria-pressed="${value === 'all'}">${label}</button>`).join('')}</div></header>
   <ol data-profile="games"></ol>
   <p class="profile-empty" data-profile="games-status" role="status">${t.loading}</p>
   <button type="button" class="ui-button ui-secondary" data-profile="more" hidden>${t.more}</button>
  </section>
 </div>
</main>`;
};
