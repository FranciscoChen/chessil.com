const {spawn,spawnSync} = require('node:child_process');
const fs = require('node:fs');
const {createHash,randomBytes} = require('node:crypto');
const {createInterface} = require('node:readline');
const {series,book} = require('../../shared/show-stc');
const {parse,update} = require('./sprt');

function calibrate() {
  let nps;
  for (const depth of [11,13]) {
    const bench = spawnSync('./stockfish-master',['bench','16','1',String(depth),'default','depth'],
      {stdio:['ignore','ignore','pipe'],timeout:600000,encoding:'utf8'});
    if (bench.status!==0) throw Error('Base bench failed');
    const nodes = +bench.stderr.match(/Nodes searched\s*:\s*(\d+)/)?.[1];
    const ms = +bench.stderr.match(/Total time .*:\s*(\d+)/)?.[1];
    nps = 1000*nodes/ms;
  }
  if (!Number.isFinite(nps) || nps<190000) throw Error('Base speed below STC minimum');
  const factor = 672000/nps;
  return {nps,tc:(10*factor).toFixed(3)+'+'+(.1*factor).toFixed(3)};
}

function command({pair,tc,seed}) {
  return [
    '-testEnv','-recover','-repeat','-games','2','-rounds',String(16-pair%16),
    '-ratinginterval','1','-scoreinterval','1','-autosaveinterval','0','-report','penta=true',
    '-pgnout','file=batch.pgn','append=false','-crc32','pgn=true','-site','https://chessil.com/show',
    '-event',series,'-srand',seed,'-draw','movenumber=34','movecount=8','score=20',
    '-variant','standard','-concurrency','1','-openings','file='+book,'format=epd',
    'order=random','plies=16','start='+(1+pair),'-check-mate-pvs',
    '-engine','name=V12','tc='+tc,'cmd=stockfish-v12-gates','dir=.',
    'option.PolicyFile='+process.cwd()+'/show.policy','option.PolicyV12Depth=8',
    'option.PolicyHistoryGap=8192','option.PolicyWindow=16384','option.PolicyProfile=false',
    '-engine','name=Base','tc='+tc,'cmd=stockfish-master','dir=.',
    '-each','proto=uci','option.Hash=16','option.Threads=1'
  ];
}

async function play(db,state) {
  Object.assign(state,calibrate());
  const end = (state.batch+1)*16;
  const start = state.pair;
  console.log('Show',start,state.tc,state.nps);
  fs.rmSync('batch.pgn',{force:true});
  const child = spawn('./fastchess',command(state),{stdio:['ignore','pipe','inherit']});
  const done = new Promise((resolve,reject)=>{
    child.on('error',reject);
    child.on('close',code=>resolve(code));
  });
  async function save() {
    if (!fs.existsSync('batch.pgn')) return;
    const games = fs.readFileSync('batch.pgn','utf8').trim().split(/(?=^\[Event ")/m)
      .filter(game=>/\s(1-0|0-1|1\/2-1\/2)\s*$/.test(game));
    while (state.pair < end && (state.pair-start+1)*2 <= games.length) {
      const offset = (state.pair-start)*2;
      const pgn = games.slice(offset,offset+2).join('').trim()+'\n\n';
      const pair = parse(pgn);
      if (pair.length!==2 || !pair[0].fen || pair[0].fen!==pair[1].fen ||
          pair[0].white!=='V12' || pair[1].white!=='Base') throw Error('Unexpected game pair');
      state.pending.push(...pair);
      state.pair++;
      if (state.pair===end) update(state,state.pending.splice(0));
      await db.query('INSERT INTO show_pairs(series,pair,checkpoint,pgn) VALUES($1,$2,$3,$4)',
        [series,state.pair,state,pgn]);
    }
  }
  try {
    for await (const line of createInterface({input:child.stdout})) {
      if (/^(Warning|Error|Fatal)/i.test(line)) console.warn(line);
      if (line.startsWith('Finished game')) await save();
    }
    if (await done !== 0) throw Error('fastchess failed');
    await save();
    if (state.pair!==end) throw Error('Incomplete PGN');
  } finally {
    if (child.exitCode===null) child.kill();
  }
}

async function run() {
  const db = new (require('pg').Client)({connectionString:require('../../config.json').shared.postgresUrl});
  await db.connect();
  try {
    const lock = await db.query('SELECT pg_try_advisory_lock(hashtext($1)) AS acquired',[series]);
    if (!lock.rows[0].acquired) throw Error('Show already running');
    const {rows} = await db.query('SELECT checkpoint FROM show_pairs WHERE series=$1 ORDER BY pair DESC LIMIT 1',[series]);
    let state = rows[0]?.checkpoint;
    if (!state) {
      const id = randomBytes(12).toString('hex');
      const seed = createHash('sha1').update(id).digest().readBigUInt64BE(12).toString();
      state = {id,seed,pair:0,batch:0,ldw:[0,0,0],bins:[0,0,0,0,0],records:{},pending:[],llr:0};
      await db.query("INSERT INTO show_pairs(series,pair,checkpoint,pgn) VALUES($1,0,$2,'')",[series,state]);
    }
    while (!state.decision) await play(db,state);
  } finally { await db.end(); }
}
if (require.main===module) run().catch(error=>{console.error(error);process.exit(1);});
module.exports = {command,calibrate,play};
