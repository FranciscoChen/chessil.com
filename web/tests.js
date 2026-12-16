// Admin engine tests API. Callers are verified admins; the coordinator does the work.
const crypto = require('node:crypto');
const presets = {stc:{tc:'10+0.1',elo:[0,2]},ltc:{tc:'60+0.6',elo:[0.5,2.5]}};
const summary = `id,repo,ref,sha,bench,base_sha,base_bench,tc,elo0,elo1,info,seed,state,phase,result,error,host,nps,clock,
  pairs,bins,ldw,llr,created,updated`;

class Rejection extends Error {}

async function github(path) {
  const response = await fetch('https://api.github.com/repos/'+path,
    {headers:{'User-Agent':'chessil-tests','Accept':'application/vnd.github+json'},signal:AbortSignal.timeout(10000)});
  if (response.status===404 || response.status===422) throw new Rejection('Commit not found: '+path.replace('/commits/','@'));
  if (!response.ok) throw Error('GitHub '+response.status);
  return response.json();
}

function read(req) {
  return new Promise((resolve,reject)=>{
    let body = '';
    req.on('data',chunk=>{
      body += chunk;
      if (body.length>10000) { reject(new Rejection('Request too large')); req.destroy(); }
    });
    req.on('end',()=>{
      try { resolve(JSON.parse(body)); } catch { reject(new Rejection('Invalid request')); }
    });
    req.on('error',reject);
  });
}

async function create(db,req,userid) {
  // A JSON body cannot be sent cross-site without a CORS preflight.
  if (!String(req.headers['content-type']).startsWith('application/json')) throw new Rejection('Invalid request');
  const body = await read(req);
  const link = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:\/(?:tree|commit)\/([^?#\s]+?))?\/?$/
    .exec(String(body.repo||'').trim());
  if (!link) throw new Rejection('Enter a GitHub repository link');
  const repo = link[1]+'/'+link[2];
  const ref = String(body.branch||'').trim() || link[3];
  if (!ref || ref.length>200) throw new Rejection('Enter a branch or commit');
  const bench = String(body.bench||'').trim();
  if (!/^\d{5,12}$/.test(bench)) throw new Rejection('Enter the bench signature');
  const preset = presets[body.tc];
  if (!preset) throw new Rejection('Choose a time control');
  const info = String(body.info||'').trim().slice(0,500);
  await db.query('UPDATE users SET tests_repository=$2 WHERE id=$1',
    [userid,body.remember ? 'https://github.com/'+repo : null]);
  const [test,base] = await Promise.all([github(repo+'/commits/'+encodeURIComponent(ref)),
    github('official-stockfish/Stockfish/commits/master')]);
  const seed = (crypto.randomBytes(8).readBigUInt64BE()>>1n).toString();
  const {rows} = await db.query(`INSERT INTO tests(userid,repo,ref,sha,bench,base_sha,tc,elo0,elo1,info,seed,phase)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'queued') RETURNING id`,
    [userid,repo,ref,test.sha,bench,base.sha,preset.tc,...preset.elo,info,seed]);
  return {id:rows[0].id};
}

const actions = {
  pause:"UPDATE tests SET state='paused',updated=now() WHERE id=$1 AND state='active'",
  resume:"UPDATE tests SET state='active',phase='queued',error=NULL,updated=now() WHERE id=$1 AND state IN ('paused','stopped','failed')",
  stop:"UPDATE tests SET state='stopped',updated=now() WHERE id=$1 AND state IN ('active','paused')"
};

exports.serve = async function(db,req,res,headers,userid) {
  const json = (status,data) => {
    res.writeHead(status,{...headers,'Content-Type':'application/json','Cache-Control':'no-store'});
    res.end(JSON.stringify(data));
  };
  try {
    const path = req.url.split('?')[0];
    if (req.method==='GET' && path==='/admin/api/tests') {
      const [tests,hosts] = await Promise.all([
        db.query(`SELECT ${summary} FROM tests ORDER BY id DESC LIMIT 500`),
        db.query("SELECT host,cores,slots,used,online,updated>now()-interval '60 seconds' AS live FROM test_hosts ORDER BY host")
      ]);
      return json(200,{tests:tests.rows,hosts:hosts.rows});
    }
    if (req.method==='GET' && path==='/admin/api/tests/repository') {
      const {rows} = await db.query('SELECT tests_repository FROM users WHERE id=$1',[userid]);
      return json(200,{repository:rows[0]?.tests_repository || null});
    }
    if (req.method==='POST' && path==='/admin/api/tests') return json(201,await create(db,req,userid));
    const pgn = /^\/admin\/api\/tests\/(\d{1,9})\/(\d{1,7})\.pgn$/.exec(path);
    if ((req.method==='GET' || req.method==='HEAD') && pgn) {
      const {rows} = await db.query('SELECT pgn FROM test_pairs WHERE test=$1 AND pair=$2',[pgn[1],pgn[2]]);
      if (!rows.length) return json(404,{error:'Pair not found'});
      res.writeHead(200,{...headers,'Content-Type':'application/x-chess-pgn','Cache-Control':'no-store',
        'Content-Disposition':`attachment; filename="test-${pgn[1]}-${pgn[2]}.pgn"`});
      return res.end(rows[0].pgn);
    }
    const action = /^\/admin\/api\/tests\/(\d{1,9})\/(pause|resume|stop)$/.exec(path);
    if (req.method==='POST' && action) {
      if (!String(req.headers['content-type']).startsWith('application/json')) throw new Rejection('Invalid request');
      const {rowCount} = await db.query(actions[action[2]],[action[1]]);
      return json(rowCount ? 200 : 409,rowCount ? {ok:true} : {error:'The test cannot '+action[2]+' now'});
    }
    json(404,{error:'Not found'});
  } catch (error) {
    if (error instanceof Rejection) return json(400,{error:error.message});
    console.error('Tests',error.message);
    json(503,{error:'Tests are unavailable. Try again shortly.'});
  }
};
