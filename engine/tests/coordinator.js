// Runs admin engine tests: builds both engines on this host, then plays each
// active test on one core of one worker host over SSH. The web app only changes
// a test's state; this process owns phases, hosts and results.
const {spawn,execFile} = require('node:child_process');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const {promisify} = require('node:util');
const {createInterface} = require('node:readline');
const {setTimeout:sleep} = require('node:timers/promises');
const zlib = require('node:zlib');
const {fleet} = require('../show/run');
const {bound,llr,readPair} = require('./sprt');

const exec = promisify(execFile);
const home = process.env.HOME;
const cache = home+'/.cache/chessil-tests';
const remote = '.cache/chessil-tests';
const rounds = 32;
const master = 'official-stockfish/Stockfish';
const worker = fs.readFileSync(__dirname+'/worker.py','utf8');
const ssh = ['-T','-oBatchMode=yes','-oConnectTimeout=8','-oStrictHostKeyChecking=yes',
  '-oServerAliveInterval=15','-oServerAliveCountMax=3',
  `-oUserKnownHostsFile=${home}/v6-ledger-known-hosts ${home}/.ssh/known_hosts`];
const quote = s => "'"+s.replaceAll("'","'\\''")+"'";
const tail = text => String(text||'').trim().split('\n').slice(-6).join('\n').slice(-800);
class Failure extends Error {}

const db = new (require('pg').Client)({connectionString:require('../../config.json').shared.postgresUrl});
const hosts = new Map();
const jobs = new Map();

// Builds run one at a time on this host and are cached by commit.
const builds = new Map();
let queue = Promise.resolve();
function build(repo,sha) {
  if (!builds.has(sha)) {
    const done = queue.then(()=>compile(repo,sha));
    queue = done.catch(()=>{});
    builds.set(sha,done);
    done.catch(()=>builds.delete(sha));
  }
  return builds.get(sha);
}

async function compile(repo,sha) {
  const dir = `${cache}/builds/${sha}`;
  try { return JSON.parse(await fsp.readFile(dir+'/build.json','utf8')); } catch {}
  const work = `${cache}/src/${sha}`;
  await fsp.rm(work,{recursive:true,force:true});
  await fsp.mkdir(work,{recursive:true});
  try {
    await exec('bash',['-c','set -o pipefail; curl -fsSL --retry 3 --max-time 300 "$1" | tar xz --strip-components=1 -C "$2"',
      '_',`https://codeload.github.com/${repo}/tar.gz/${sha}`,work]);
  } catch (error) { throw new Failure(`Download of ${repo}@${sha.slice(0,8)} failed`); }
  const src = work+'/src';
  try {
    await exec('nice',['-n','19','make','-j1','build','ARCH=x86-64-bmi2','COMP=gcc','COMPCXX=g++-12'],
      {cwd:src,env:{...process.env,CXXFLAGS:'-DNNUE_EMBEDDING_OFF'},maxBuffer:1<<26,timeout:3600000});
  } catch (error) { throw new Failure(`Build of ${sha.slice(0,8)} failed\n`+tail(error.stderr||error.stdout)); }
  let bench;
  try {
    const {stderr} = await exec(src+'/stockfish',['bench'],{cwd:src,timeout:600000});
    bench = Number(/Nodes searched\s*:\s*(\d+)/.exec(stderr)[1]);
  } catch (error) { throw new Failure(`Bench of ${sha.slice(0,8)} failed\n`+tail(error.stderr)); }
  const nets = (await fsp.readdir(src)).filter(name=>/^nn-[0-9a-f]{12}\.nnue$/.test(name));
  const name = 'stockfish-'+sha.slice(0,12);
  await fsp.mkdir(dir,{recursive:true});
  await fsp.writeFile(`${dir}/${name}.gz`,zlib.gzipSync(await fsp.readFile(src+'/stockfish')));
  const result = {repo,sha,name,bench,nets};
  await fsp.writeFile(dir+'/build.json',JSON.stringify(result));
  await fsp.rm(work,{recursive:true,force:true});
  return result;
}

function remoteCommand(host,command,options) {
  return spawn('ssh',[...ssh,'ubuntu@'+host,command],options);
}
const closed = child => new Promise(resolve=>{child.on('close',resolve);child.on('error',()=>resolve(-1));});

async function push(host,binaries) {
  for (const {sha,name} of binaries) {
    const child = remoteCommand(host,`mkdir -p ${remote} && cd ${remote} && if [ -x ${name} ]; then cat >/dev/null; `+
      `else gzip -dc > .${name}.part && chmod 755 .${name}.part && mv .${name}.part ${name}; fi`,{stdio:['pipe','ignore','ignore']});
    child.stdin.on('error',()=>{});
    fs.createReadStream(`${cache}/builds/${sha}/${name}.gz`).pipe(child.stdin);
    if (await closed(child)!==0) throw Error('Upload to '+host+' failed');
  }
}

const used = host => [...jobs.values()].filter(job=>job.host===host).length;
const free = host => hosts.get(host).online ? hosts.get(host).slots-used(host) : 0;

async function probe() {
  await Promise.all(fleet().map(async ({host})=>{
    try {
      const {stdout} = await exec('ssh',[...ssh,'ubuntu@'+host,'nproc'],{timeout:20000});
      const cores = Number(stdout);
      // Keep one core free on every host for its own services.
      hosts.set(host,{cores,slots:Math.max(1,cores-1),online:true});
    } catch {
      hosts.set(host,{cores:0,slots:0,...hosts.get(host),online:false});
    }
  }));
}

async function heartbeat() {
  await db.query('DELETE FROM test_hosts WHERE NOT host = ANY($1)',[[...hosts.keys()]]);
  for (const [host,{cores,slots,online}] of hosts)
    await db.query(`INSERT INTO test_hosts(host,cores,slots,used,online) VALUES($1,$2,$3,$4,$5)
      ON CONFLICT(host) DO UPDATE SET cores=$2,slots=$3,used=$4,online=$5,updated=now()`,
      [host,cores,slots,used(host),online]);
}

const setPhase = (id,phase,host=null) =>
  db.query("UPDATE tests SET phase=$2,host=$3,updated=now() WHERE id=$1 AND state='active'",[id,phase,host]);

async function acquire(test,job) {
  let waiting = false;
  while (!job.aborted) {
    const [host] = [...hosts.keys()].filter(free).sort((a,b)=>free(b)-free(a));
    if (host) {
      job.host = host;
      return host;
    }
    if (!waiting) await setPhase(test.id,'waiting');
    waiting = true;
    await sleep(5000);
  }
}

// One SSH session plays up to `rounds` pairs; each finished pair is scored at once.
async function play(test,job,host,stats,base,candidate) {
  const args = {id:test.id,base:base.name,test:candidate.name,nets:[...new Set([...base.nets,...candidate.nets])],
    tc:test.tc,seed:test.seed,start:stats.pairs+1,rounds};
  const child = remoteCommand(host,`mkdir -p ${remote} && cd ${remote} && exec nice -n 10 timeout 21600 python3 -c `+
    quote(worker)+' '+quote(JSON.stringify(args)),{stdio:['pipe','pipe','pipe']});
  job.child = child;
  let errors = '';
  child.stderr.on('data',chunk=>{errors = (errors+chunk).slice(-4000);});
  const done = closed(child);
  let saved = 0;
  try {
    for await (const line of createInterface({input:child.stdout})) {
      const result = JSON.parse(line);
      if ('nps' in result) {
        await db.query('UPDATE tests SET nps=$2,clock=$3,updated=now() WHERE id=$1',[test.id,result.nps,result.tc]);
        continue;
      }
      const pair = args.start+result.index;
      if (pair!==stats.pairs+1) throw Error('Out of sequence');
      const points = readPair(result.pgn);
      stats.pairs = pair;
      stats.bins[points[0]+points[1]]++;
      for (const p of points) stats.ldw[p]++;
      stats.llr = llr(stats.bins,test.elo0,test.elo1);
      const decision = stats.llr>=bound ? 'accepted' : stats.llr<=-bound ? 'rejected' : null;
      await db.query(`WITH saved AS (INSERT INTO test_pairs(test,pair,pgn) VALUES($1,$2,$3))
        UPDATE tests SET pairs=$2,bins=$4,ldw=$5,llr=$6,updated=now(),
          result=coalesce($7,result),state=CASE WHEN $7::text IS NULL THEN state ELSE 'finished' END,
          phase=CASE WHEN $7::text IS NULL THEN phase END,host=CASE WHEN $7::text IS NULL THEN host END
        WHERE id=$1`,[test.id,pair,result.pgn,stats.bins,stats.ldw,stats.llr,decision]);
      saved++;
      if (decision) {
        job.finished = true;
        break;
      }
    }
  } catch (error) {
    errors += '\n'+error.message;
  }
  child.kill();
  const code = await done;
  return {saved,complete:job.finished || (code===0 && saved===rounds),errors};
}

async function runTest(test,job) {
  await setPhase(test.id,'building');
  const base = await build(master,test.base_sha);
  if (test.base_bench===null) await db.query('UPDATE tests SET base_bench=$2 WHERE id=$1',[test.id,base.bench]);
  const candidate = await build(test.repo,test.sha);
  if (candidate.bench!==Number(test.bench))
    throw new Failure(`Bench ${candidate.bench} does not match the submitted ${test.bench}`);
  const stats = {pairs:test.pairs,bins:test.bins.slice(),ldw:test.ldw.slice(),llr:test.llr};
  let host = null, failures = 0;
  while (!job.aborted && !job.finished) {
    if (!host) {
      host = await acquire(test,job);
      if (!host) return;
      await setPhase(test.id,'running',host);
      try { await push(host,[base,candidate]); }
      catch (error) {
        console.error('Test',test.id,error.message);
        job.host = host = null;
        await sleep(30000);
        continue;
      }
    }
    const {saved,complete,errors} = await play(test,job,host,stats,base,candidate);
    if (job.aborted || complete) continue;
    console.error('Test',test.id,'on',host,'stopped early:',tail(errors));
    failures = saved ? 0 : failures+1;
    if (failures>=3) throw new Failure('Worker failed on '+host+'\n'+tail(errors));
    // Move to another host after a failed session.
    job.host = host = null;
    await sleep(30000);
  }
}

function launch(test) {
  const job = {host:null,child:null,aborted:false,finished:false,
    abort() { this.aborted = true; this.child?.kill(); }};
  jobs.set(test.id,job);
  runTest(test,job).catch(async error=>{
    console.error('Test',test.id,error);
    const message = error instanceof Failure ? error.message : 'Coordinator error: '+error.message;
    await db.query("UPDATE tests SET state='failed',error=$2,phase=NULL,host=NULL,updated=now() WHERE id=$1 AND state='active'",
      [test.id,message]);
  }).finally(async ()=>{
    job.child?.kill();
    jobs.delete(test.id);
    await db.query("UPDATE tests SET phase=CASE WHEN state='active' THEN 'queued' END,host=NULL WHERE id=$1",[test.id])
      .catch(error=>{console.error(error);process.exit(1);});
  });
}

async function tick() {
  const {rows} = await db.query("SELECT * FROM tests WHERE state='active' ORDER BY id");
  const wanted = new Set(rows.map(row=>row.id));
  for (const [id,job] of jobs) if (!wanted.has(id)) job.abort();
  for (const test of rows) if (!jobs.has(test.id)) launch(test);
}

async function main() {
  await db.connect();
  const lock = await db.query("SELECT pg_try_advisory_lock(hashtext('chessil-tests')) AS acquired");
  if (!lock.rows[0].acquired) throw Error('Tests coordinator already running');
  await db.query("UPDATE tests SET phase='queued',host=NULL WHERE state='active'");
  await probe();
  setInterval(()=>probe().catch(console.error),300000);
  setInterval(()=>heartbeat().catch(error=>{console.error(error);process.exit(1);}),15000);
  await heartbeat();
  for (;;) {
    await tick();
    await sleep(3000);
  }
}
main().catch(error=>{console.error(error);process.exit(1);});
