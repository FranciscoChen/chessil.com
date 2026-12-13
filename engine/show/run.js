const {spawn} = require('node:child_process');
const fs = require('node:fs');
const {isIPv4} = require('node:net');
const {createHash,randomBytes} = require('node:crypto');
const {createInterface} = require('node:readline');
const {setTimeout:sleep} = require('node:timers/promises');
const {series,book} = require('../../shared/show-stc');
const {parse,update} = require('./sprt');

function command({pair,tc,seed,directory=".local/share/chessil-show",rounds=16-pair%16}) {
  return [
    '-testEnv','-recover','-repeat','-games','2','-rounds',String(rounds),
    '-ratinginterval','1','-scoreinterval','1','-autosaveinterval','0','-report','penta=true',
    '-pgnout','file=batch.pgn','append=false','-crc32','pgn=true','-site','https://chessil.com/show',
    '-event',series,'-srand',seed,'-draw','movenumber=34','movecount=8','score=20',
    '-variant','standard','-concurrency','1','-openings','file='+book,'format=epd',
    'order=random','plies=16','start='+(1+pair),'-check-mate-pvs',
    '-engine','name=V12','tc='+tc,'cmd=stockfish-v12-gates','dir=.',
    'option.PolicyFile=/home/ubuntu/'+directory+'/show.policy','option.PolicyV12Depth=8',
    'option.PolicyHistoryGap=8192','option.PolicyWindow=16384','option.PolicyProfile=false',
    '-engine','name=Base','tc='+tc,'cmd=stockfish-master','dir=.',
    '-each','proto=uci','option.Hash=16','option.Threads=1'
  ];
}

function fleet() {
  const home = process.env.HOME;
  const engine = fs.readFileSync(__dirname+'/../../servers.txt','utf8')
    .match(/stockfish calculating server[^\n]*\n([\d.]+)/i)?.[1];
  const standby = fs.readFileSync(home+'/policy-screenings/show/standby-hosts','utf8').trim().split(/\s+/);
  const hosts = [...new Set([engine,...standby])];
  if (!hosts.every(isIPv4)) throw Error('Invalid Show inventory');
  return hosts.map((host,i)=>({host,id:i+1,directory:i?'.cache/chessil-match/a3f415f5':'.local/share/chessil-show'}));
}

// Slots are one-based PGN numbers. Only missing, unclaimed slots can be assigned.
// Keep speculative work bounded even if the first machine stalls.
function claim(pair,unavailable,capacity=1) {
  const limit = Math.min(pair+256,400000);
  let first = pair+1;
  while (first<=limit && unavailable.has(first)) first++;
  if (first>limit) return [];
  const slots = [];
  for (let n=first; n<=limit && slots.length<Math.min(16,4*capacity) && !unavailable.has(n); n++) {
    slots.push(n);
    unavailable.add(n);
    if (capacity===1 && n%16===0) break;
  }
  return slots;
}

function readPair(pgn,tc) {
  const games = parse(pgn);
  const [a,b] = games;
  if (games.length!==2 || !a.fen || a.fen!==b.fen || a.white!=='V12' || b.white!=='Base' ||
      a.black!=='Base' || b.black!=='V12') throw Error('Wrong pair');
  const times = [...pgn.matchAll(/^\[TimeControl "([^"]+)"\]/gm)];
  if (times.length!==2 || times.some(m=>m[1].split('+').map(Number).join('+')!==tc.split('+').map(Number).join('+')))
    throw Error('Unexpected game clocks');
  return games;
}

function apply(state,row) {
  if (state.decision || row.pair!==state.pair+1) throw Error('Out of sequence');
  state.pending.push(...readPair(row.pgn,row.tc));
  Object.assign(state,{pair:row.pair,tc:row.tc,nps:row.nps,worker:row.worker});
  if (row.pair%16===0) update(state,state.pending.splice(0));
}

// One advisory-lock holder and one serialized SQL queue. Buffer out-of-order
// completions durably, then atomically move the contiguous prefix into Show.
async function drain(db,state,unavailable) {
  const {rows} = await db.query('SELECT * FROM show_buffer WHERE series=$1 ORDER BY pair',[series]);
  for (const row of rows) {
    if (state.decision || row.pair!==state.pair+1) break;
    apply(state,row);
    await db.query(`WITH moved AS (
      DELETE FROM show_buffer WHERE series=$1 AND pair=$2 RETURNING series,pair,pgn
    ) INSERT INTO show_pairs(series,pair,checkpoint,pgn) SELECT series,pair,$3,pgn FROM moved`,
      [series,row.pair,state]);
    unavailable.delete(row.pair);
  }
}

const quote = s => "'"+s.replaceAll("'","'\\''")+"'";
function start(worker,slots,seed) {
  const {host,directory} = worker;
  const args = command({directory,pair:slots[0]-1,rounds:slots.length,tc:'CLOCK',seed});
  // No credentials or database connectivity are needed on the match hosts.
  const runner = fs.readFileSync(__dirname+'/worker.py','utf8');
  return spawn('ssh',['-T','-oBatchMode=yes','-oConnectTimeout=8','-oStrictHostKeyChecking=yes',
    '-oServerAliveInterval=15','-oServerAliveCountMax=3',
    '-oUserKnownHostsFile=~/v6-ledger-known-hosts ~/.ssh/known_hosts','ubuntu@'+host,
    'cd '+directory+' && exec nice -n 10 ionice -c 3 timeout 1800 python3 -c '+quote(runner)+' '+quote(JSON.stringify(args))],
    {stdio:['pipe','pipe','inherit'],timeout:1850000});
}

async function distribute(db,state,workers) {
  const {rows} = await db.query('SELECT pair FROM show_buffer WHERE series=$1',[series]);
  const unavailable = new Set(rows.map(r=>r.pair));
  await drain(db,state,unavailable);
  let writes = Promise.resolve();
  const children = new Set();
  async function loop(worker) {
    while (!state.decision) {
      const slots = claim(state.pair,unavailable,worker.capacity || 2);
      if (!slots.length) { await sleep(2000); continue; }
      const child = start(worker,slots,state.seed);
      children.add(child);
      const done = new Promise(resolve=>child.on('close',resolve));
      child.on('error',error=>console.error(worker.id,error.message));
      const saved = new Set();
      try {
        for await (const line of createInterface({input:child.stdout})) {
          if (state.decision) break;
          const result = JSON.parse(line);
          if ('capacity' in result) {
            if (![1,3,5].includes(result.capacity) || !Number.isInteger(result.slots) ||
                result.slots<1 || result.slots>result.capacity) throw Error('Invalid slot count');
            worker.capacity = result.capacity;
            worker.active = result.slots;
            continue;
          }
          const {pgn,tc,nps,index} = result;
          const pair = slots[index];
          if (!worker.active || !Number.isInteger(index) || !pair || saved.has(pair) ||
              !Number.isFinite(nps) || nps<190000/(1+3*Math.tanh((worker.active-1)/8)))
            throw Error('Bad worker response');
          readPair(pgn,tc);
          writes = writes.then(async()=>{
            if (state.decision) return;
            await db.query('INSERT INTO show_buffer(series,pair,worker,nps,tc,pgn) VALUES($1,$2,$3,$4,$5,$6)',
              [series,pair,worker.id,nps,tc,pgn]);
            await drain(db,state,unavailable);
            console.log('Show worker',worker.id,'saved',pair,'scored through',state.pair,state.decision||'');
            if (state.decision) for (const proc of children) proc.kill();
          }).catch(error=>{console.error(error);process.exit(1);});
          await writes;
          saved.add(pair);
        }
      } catch (error) {
        console.error('Show worker',worker.id,error.message);
        child.kill();
      }
      const code = await done;
      children.delete(child);
      worker.active = 0;
      for (const n of slots) if (!saved.has(n)) unavailable.delete(n);
      if (!state.decision && (code!==0 || saved.size!==slots.length)) {
        console.warn('Worker retry',worker.id,code,saved.size);
        await sleep(30000);
      }
    }
  }
  async function heartbeat() {
    await db.query(`INSERT INTO show_fleet(series,active,capacity) VALUES($1,$2,$3)
      ON CONFLICT(series) DO UPDATE SET active=excluded.active,capacity=excluded.capacity,updated=now()`,
      [series,workers.reduce((sum,w)=>sum+(w.active||0),0),
       workers.reduce((sum,w)=>sum+(w.capacity||1),0)]);
  }
  const timer = setInterval(()=>heartbeat().catch(error=>{console.error(error);process.exit(1);}),15000);
  try {
    const jobs = workers.map(loop);
    await heartbeat();
    await Promise.all(jobs);
  } finally {
    clearInterval(timer);
    await heartbeat();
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
    await distribute(db,state,fleet());
  } finally { await db.end(); }
}
if (require.main===module) run().catch(error=>{console.error(error);process.exit(1);});
module.exports = {command,claim,readPair,apply,start,fleet};
