const {series} = require('../shared/show-stc');

exports.serve = async function(db,req,res,headers) {
  try {
    const number = /^\/api\/show\/(\d{1,6})\.pgn$/.exec(req.url);
    if (number) {
      const pair = Number(number[1]);
      const {rows} = await db.query('SELECT pgn FROM show_pairs WHERE series=$1 AND pair=$2 AND pair>0',[series,pair]);
      if (!rows.length) { res.writeHead(404); res.end(); return; }
      res.writeHead(200,{...headers,'Content-Type':'application/x-chess-pgn',
        'Content-Disposition':'attachment; filename="show-'+pair+'.pgn"'});
      res.end(rows[0].pgn);
      return;
    }
    const {rows} = await db.query(`SELECT checkpoint,updated,
      (SELECT count(*)::int FROM show_buffer WHERE series=$1) AS buffered,
      (SELECT json_build_object('active',CASE WHEN updated>now()-interval '60 seconds' THEN active ELSE 0 END,
                                 'capacity',capacity) FROM show_fleet WHERE series=$1) AS fleet
      FROM show_pairs WHERE series=$1 ORDER BY pair DESC LIMIT 1`,[series]);
    res.writeHead(200,{...headers,'Content-Type':'application/json','Cache-Control':'no-store'});
    res.end(JSON.stringify(rows[0] || {}));
  } catch (error) {
    console.error('Show statistics',error.message);
    res.writeHead(503);
    res.end();
  }
};
