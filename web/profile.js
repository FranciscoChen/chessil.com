/* Public player profile: identity, rating curve, live games and finished games.
 * userid1 is whoever created the game, not White; color1 decides the side. */
const username = /^[a-zA-Z][a-zA-Z0-9_-]*[a-zA-Z0-9]$/;
const filters = {all:'', win:'AND result=white', loss:'AND result<>white', draw:'AND result IS NULL'};
const pageSize = 10;
const curvePoints = 200;
// Both seats of the player as one relation, seen from their side. States 1-8 are real results.
const played = `SELECT id,gameid,rated,state,result,initialtime,increment,moves,created,finished,
    first=(color1 IS DISTINCT FROM 'black') AS white,
    CASE WHEN first THEN userid2 ELSE userid1 END AS rival,
    CASE WHEN first THEN sessionid2 ELSE NULL END AS rivalsession,
    CASE WHEN first THEN NULL ELSE bot_program END AS program, bot_difficulty,
    CASE WHEN first THEN rating1 ELSE rating2 END AS rating,
    CASE WHEN first THEN rating2 ELSE rating1 END AS rivalrating,
    CASE WHEN first THEN ratingdiff1 ELSE ratingdiff2 END AS diff
  FROM (SELECT *,userid1 IS NOT DISTINCT FROM $1::bigint AS first FROM games WHERE userid1=$1 OR userid2=$1) seat`;
const number = value => value == null ? null : Number(value);
const rounded = value => value == null ? null : Math.round(Number(value));

module.exports = ({db, index}) => {
  function game(row) {
    const bot = row.program === 'swift' ? 'Swift · ' + row.bot_difficulty
      : row.rivalsession?.startsWith('bot:') ? 'Bot' : null;
    return {id:row.gameid, side:row.white ? 'w' : 'b', rival:bot || row.username, linked:!bot && !!row.username,
      minutes:number(row.initialtime), increment:number(row.increment), rated:!!row.rated, rivalRating:rounded(row.rivalrating)};
  }

  async function active(user) {
    const {rows} = await db.query(`SELECT p.*,u.username FROM (${played}) p LEFT JOIN users u ON u.id=p.rival
      WHERE p.finished IS NULL AND (p.state IS NULL OR p.state<=0) ORDER BY p.id DESC LIMIT 50`, [user.id]);
    const live = await index.read(rows.map(row => row.gameid));
    return rows.filter(row => live.has(row.gameid)).slice(0, 8)
      .map(row => ({...game(row), turn:live.get(row.gameid).turn}));
  }

  async function games(user, filter, before) {
    const {rows} = await db.query(`SELECT p.*,u.username FROM (SELECT * FROM (${played}) q
        WHERE state BETWEEN 1 AND 8 AND ($2::bigint IS NULL OR id<$2) ${filters[filter]}
        ORDER BY id DESC LIMIT ${pageSize + 1}) p LEFT JOIN users u ON u.id=p.rival ORDER BY p.id DESC`, [user.id, before]);
    const page = rows.slice(0, pageSize);
    return {
      games:page.map(row => ({...game(row), moves:row.moves || '', state:Number(row.state), date:row.finished || row.created,
        outcome:row.result === null ? 'draw' : row.result === row.white ? 'win' : 'loss',
        rating:rounded(row.rating), diff:rounded(row.diff)})),
      next:rows.length > pageSize ? String(page[page.length - 1].id) : null
    };
  }

  async function ratings(user) {
    const [{rows:curve}, {rows:[totals]}] = await Promise.all([
      db.query(`SELECT rating,diff,COALESCE(finished,created) AS date FROM (${played}) p
        WHERE rated AND diff IS NOT NULL AND rating IS NOT NULL ORDER BY id DESC LIMIT ${curvePoints}`, [user.id]),
      db.query(`SELECT count(*) AS games,max(rating+diff) AS peak,
        sum(diff) FILTER (WHERE COALESCE(finished,created)>NOW()-INTERVAL '30 days') AS month
        FROM (${played}) p WHERE rated AND diff IS NOT NULL AND rating IS NOT NULL`, [user.id])]);
    curve.reverse();
    const points = curve.map(row => ({rating:Math.round(Number(row.rating) + Number(row.diff)), date:row.date}));
    if (curve.length) points.unshift({rating:rounded(curve[0].rating), date:null});
    return {current:rounded(user.rating), deviation:rounded(user.deviation), games:Number(totals.games),
      peak:rounded(totals.peak), month:rounded(totals.month), points};
  }

  async function record(user) {
    const {rows} = await db.query(`SELECT CASE WHEN seconds<=180 THEN 'bullet' WHEN seconds<=480 THEN 'blitz'
        WHEN seconds<=1500 THEN 'rapid' ELSE 'classical' END AS speed,
      count(*) FILTER (WHERE result=white) AS win,count(*) FILTER (WHERE result IS NULL) AS draw,
      count(*) FILTER (WHERE result<>white) AS loss
      FROM (SELECT result,white,initialtime*60+increment*40 AS seconds FROM (${played}) p WHERE state BETWEEN 1 AND 8) s
      GROUP BY 1`, [user.id]);
    return Object.fromEntries(rows.map(row => [row.speed, {win:Number(row.win), draw:Number(row.draw), loss:Number(row.loss)}]));
  }

  async function fairPlay(user) {
    const {rows:[row]} = await db.query(`SELECT warning,status,flagged_games,analysed_games,observed_games,flagged_rate,compared_moves
      FROM fair_play_accounts WHERE userid=$1 AND updated_at>NOW()-INTERVAL '30 days'`, [user.id]);
    return {status:Number(user.role) === 3 ? 'bot' : row?.status || 'insufficient-data', warning:number(row?.warning),
      flaggedGames:row?.flagged_games || 0, analysedGames:row?.analysed_games || 0, observedGames:row?.observed_games || 0,
      comparedMoves:row?.compared_moves || 0, flaggedRate:number(row?.flagged_rate)};
  }

  async function serve(req, res, headers, viewer) {
    const send = (status, data) => {
      res.writeHead(status, {...headers, 'Content-Type':'application/json', 'Cache-Control':'no-store'});
      res.end(JSON.stringify(data));
    };
    const url = new URL(req.url, 'http://local');
    const [, name, view] = /^\/api\/profile\/([^/]{2,64})(?:\/(active|games))?$/.exec(url.pathname) || [];
    if (!name || !username.test(name)) return send(400, {error:'Invalid username'});
    const filter = url.searchParams.get('filter') || 'all', before = url.searchParams.get('before');
    if (!Object.hasOwn(filters, filter) || (before && !/^\d{1,18}$/.test(before))) return send(400, {error:'Invalid filter'});
    try {
      const {rows:[user]} = await db.query('SELECT id,username,created,rating,deviation,role FROM users WHERE canonical=$1', [name.toLowerCase()]);
      if (!user) return send(404, {error:'Player not found'});
      if (view === 'active') return send(200, {active:await active(user)});
      if (view === 'games') return send(200, await games(user, filter, before));
      const [rating, results, fair, live] = await Promise.all([ratings(user), record(user), fairPlay(user), active(user)]);
      send(200, {username:user.username, created:user.created, own:String(user.id) === String(viewer), rating, record:results, fairPlay:fair, active:live});
    } catch (error) {
      console.error('Profile:', error.message);
      send(503, {error:'Profile temporarily unavailable'});
    }
  }
  return {serve};
};
