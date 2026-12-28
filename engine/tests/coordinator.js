// Runs admin engine tests: builds both engines on this host, then plays each
// active test on one core of one worker host over SSH. The web app only changes
// a test's state; this process owns phases, hosts and results.
const {spawn,execFile,execFileSync} = require('node:child_process');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const {promisify} = require('node:util');
const {createInterface} = require('node:readline');
const {setTimeout:sleep} = require('node:timers/promises');
const zlib = require('node:zlib');
const {fleet} = require('../show/run');
const {bound,llr,readPair} = require('./sprt');
const spsa = require('./spsa');

const exec = promisify(execFile);
const home = process.env.HOME;
const cache = home+'/.cache/chessil-tests';
const remote = '.cache/chessil-tests';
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

// SPSA checks its parameters against the engine's UCI options.
function options(binary) {
  const uci = execFileSync(binary,{input:'uci\nquit\n',timeout:30000,encoding:'utf8'});
  return [...uci.matchAll(/^option name (.+?) type /gm)].map(m=>m[1]);
}

// The programs in a directory, newest first.
async function programs(dir) {
  const found = [];
  for (const name of await fsp.readdir(dir)) {
    const stat = await fsp.stat(dir+'/'+name);
    if (stat.isFile() && stat.mode&0o111) found.push({name,time:stat.mtimeMs});
  }
  return found.sort((a,b)=>b.time-a.time).map(file=>file.name);
}

async function compile(repo,sha) {
  // Static links run on every worker, whatever its glibc.
  const dir = `${cache}/static/${sha}`;
  try {
    const meta = JSON.parse(await fsp.readFile(dir+'/build.json','utf8'));
    if (!meta.options) {
      // Builds cached before SPSA lack their option list; read it from the binary.
      const binary = `${dir}/${meta.name}`;
      await fsp.writeFile(binary,zlib.gunzipSync(await fsp.readFile(binary+'.gz')),{mode:0o755});
      meta.options = options(binary);
      await fsp.rm(binary);
      await fsp.writeFile(dir+'/build.json',JSON.stringify(meta));
    }
    return meta;
  } catch (error) { if (error.code!=='ENOENT') throw error; }
  const work = `${cache}/src/${sha}`;
  await fsp.rm(work,{recursive:true,force:true});
  await fsp.mkdir(work,{recursive:true});
  try {
    await exec('bash',['-c','set -o pipefail; curl -fsSL --retry 3 --max-time 300 "$1" | tar xz --strip-components=1 -C "$2"',
      '_',`https://codeload.github.com/${repo}/tar.gz/${sha}`,work]);
  } catch (error) { throw new Failure(`Download of ${repo}@${sha.slice(0,8)} failed`); }
  const src = work+'/src';
  const shipped = await programs(src);
  try {
    await exec('nice',['-n','19','make','-j1','build','ARCH=x86-64-bmi2','COMP=gcc','COMPCXX=g++-12','EXTRALDFLAGS=-static'],
      {cwd:src,env:{...process.env,CXXFLAGS:'-DNNUE_EMBEDDING_OFF'},maxBuffer:1<<26,timeout:3600000});
  } catch (error) { throw new Failure(`Build of ${sha.slice(0,8)} failed\n`+tail(error.stderr||error.stdout)); }
  // The engine is the program the build added, whatever its name.
  const engine = (await programs(src)).find(name=>!shipped.includes(name));
  if (!engine) throw new Failure(`Build of ${sha.slice(0,8)} left no program in src`);
  const built = src+'/'+engine;
  let bench;
  try {
    const {stderr} = await exec(built,['bench'],{cwd:src,timeout:600000});
    bench = Number(/Nodes searched\s*:\s*(\d+)/.exec(stderr)[1]);
  } catch (error) { throw new Failure(`Bench of ${sha.slice(0,8)} failed\n`+tail(error.stderr)); }
  // SPSA checks its parameters against the engine's UCI options.
  const nets = (await fsp.readdir(src)).filter(name=>/^nn-[0-9a-f]{12}\.nnue$/.test(name));
  const name = 'engine-'+sha.slice(0,12)+'-static';
  await fsp.mkdir(dir,{recursive:true});
  await fsp.writeFile(`${dir}/${name}.gz`,zlib.gzipSync(await fsp.readFile(built)));
  const result = {repo,sha,name,bench,nets,options:options(built)};
  await fsp.writeFile(dir+'/build.json',JSON.stringify(result));
  await fsp.rm(work,{recursive:true,force:true});
  return result;
}

function remoteCommand(host,command,options) {
  return spawn('ssh',[...ssh,'ubuntu@'+host,command],options);
}
const closed = child => new Promise(resolve=>{child.on('close',resolve);child.on('error',()=>resolve(-1));});

// Concurrent sessions can target the same host and binary; upload each once.
const uploads = new Map();
function upload(host,{sha,name}) {
  const key = host+' '+name;
  if (!uploads.has(key)) {
    const done = (async()=>{
      const child = remoteCommand(host,`mkdir -p ${remote} && cd ${remote} && if [ -x ${name} ]; then cat >/dev/null; `+
        `else gzip -dc > .${name}.part && chmod 755 .${name}.part && mv .${name}.part ${name}; fi`,{stdio:['pipe','ignore','ignore']});
      child.stdin.on('error',()=>{});
      fs.createReadStream(`${cache}/static/${sha}/${name}.gz`).pipe(child.stdin);
      if (await closed(child)!==0) throw Error('Upload to '+host+' failed');
    })();
    uploads.set(key,done);
    done.catch(()=>uploads.delete(key));
  }
  return uploads.get(key);
}

// Every slot is one single-core session. Hosts that just failed cool down.
const sessions = new Set();
const cooling = new Map();
const strikes = new Map();
const used = host => [...sessions].filter(session=>session.host===host).length;
const free = host => {
  const info = hosts.get(host);
  return info.online && !(cooling.get(host)>Date.now()) ? info.slots-used(host) : 0;
};

async function probe() {
  await Promise.all(fleet().map(async ({host})=>{
    try {
      const {stdout} = await exec('ssh',[...ssh,'ubuntu@'+host,`nproc; [ ! -e ${remote}/reserved ] || echo reserved`],{timeout:20000});
      const cores = parseInt(stdout);
      // Leave one core of every host free: the shared hosts run databases and mail.
      // A host with the file `reserved` in its tests folder lends none, for example while it plays training games.
      hosts.set(host,{cores,slots:stdout.includes('reserved') ? 0 : Math.max(1,cores-1),online:true});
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

// Summarize a test's sessions as "host ×n · host" for the tests page.
async function summarize(job) {
  const counts = {};
  for (const session of job.sessions) counts[session.host] = (counts[session.host]||0)+1;
  const text = Object.entries(counts).map(([host,n])=>n>1 ? host+' ×'+n : host).join(' · ') || null;
  await db.query("UPDATE tests SET phase=$2,host=$3,updated=now() WHERE id=$1 AND state='active'",
    [job.test.id,job.ready ? (text ? 'running' : 'waiting') : 'building',text]);
}

// The lowest pair number that is neither scored nor claimed.
function unclaimed(job) {
  let first = 1;
  while (job.done.has(first) || job.claimed.has(first)) first++;
  return first;
}

// A test near its target can run out of pairs to claim before it has its share of slots.
const open = job => unclaimed(job) <= (job.test.target || Infinity);

// Claim the lowest contiguous run of pair numbers that are neither scored nor claimed.
// A pair number is also its opening number, so every pair is played once.
function claim(job,rounds) {
  const last = job.test.target || Infinity;
  const first = unclaimed(job);
  const slots = [];
  for (let n=first; n<=last && slots.length<rounds && !job.done.has(n) && !job.claimed.has(n); n++) slots.push(n);
  for (const n of slots) job.claimed.add(n);
  return slots;
}

async function record(job,pair,pgn,perturbation) {
  const {test,stats} = job;
  const points = readPair(pgn);
  if (job.done.has(pair) || job.finished) return;
  job.done.add(pair);
  job.failures = 0;
  stats.pairs++;
  stats.bins[points[0]+points[1]]++;
  for (const p of points) stats.ldw[p]++;
  if (test.kind==='spsa') {
    // Test plays θ + c·δ. Its wins minus losses over the pair drive the update.
    spsa.update(test.spsa,perturbation,test.target,stats.pairs,points[0]+points[1]-2);
    const done = stats.pairs>=test.target;
    if (done) job.finished = true;
    await db.query(`WITH saved AS (INSERT INTO test_pairs(test,pair,pgn) VALUES($1,$2,''))
      UPDATE tests SET pairs=$3,bins=$4,ldw=$5,spsa=$6,updated=now(),
        result=CASE WHEN $7 THEN 'done' ELSE result END,state=CASE WHEN $7 THEN 'finished' ELSE state END,
        phase=CASE WHEN $7 THEN NULL ELSE phase END,host=CASE WHEN $7 THEN NULL ELSE host END
      WHERE id=$1`,[test.id,pair,stats.pairs,stats.bins.slice(),stats.ldw.slice(),JSON.stringify(test.spsa),done]);
    if (done) for (const session of job.sessions) session.child?.kill();
    return;
  }
  stats.llr = llr(stats.bins,test.elo0,test.elo1);
  const decision = stats.llr>=bound ? 'accepted' : stats.llr<=-bound ? 'rejected' : null;
  if (decision) job.finished = true;
  await db.query(`WITH saved AS (INSERT INTO test_pairs(test,pair,pgn) VALUES($1,$2,$3))
    UPDATE tests SET pairs=$4,bins=$5,ldw=$6,llr=$7,updated=now(),
      result=coalesce($8,result),state=CASE WHEN $8::text IS NULL THEN state ELSE 'finished' END,
      phase=CASE WHEN $8::text IS NULL THEN phase END,host=CASE WHEN $8::text IS NULL THEN host END
    WHERE id=$1`,[test.id,pair,pgn,stats.pairs,stats.bins.slice(),stats.ldw.slice(),stats.llr,decision]);
  if (decision) for (const session of job.sessions) session.child?.kill();
}

let runs = 0;
async function session(job,host) {
  const {test,base,candidate,clock} = job;
  const rounds = test.tc==='60+0.6' ? 4 : 16;
  const slots = claim(job,rounds);
  if (!slots.length) return;
  const own = {job,host,child:null,preempted:false};
  sessions.add(own);
  job.sessions.add(own);
  summarize(job).catch(console.error);
  const saved = new Set();
  let errors = '', code = -1, perturbation = null;
  try {
    await Promise.all([upload(host,base),upload(host,candidate),upload(host,clock)]);
    if (job.aborted || job.finished || own.preempted) return;
    const args = {id:test.id,run:`${test.id}-${++runs}`,base:base.name,test:candidate.name,clock:clock.name,
      nets:[...new Set([...base.nets,...candidate.nets,...clock.nets])],tc:test.tc,seed:test.seed,start:slots[0],rounds:slots.length};
    if (test.kind==='spsa') {
      // One perturbation per session, at the iteration it starts from.
      perturbation = spsa.perturb(test.spsa,test.target,job.stats.pairs+1);
      args.options = {Test:spsa.values(test.spsa,perturbation,1),Base:spsa.values(test.spsa,perturbation,-1)};
    }
    const child = own.child = remoteCommand(host,`mkdir -p ${remote} && cd ${remote} && exec nice -n 19 ionice -c 3 timeout 21600 python3 -c `+
      quote(worker)+' '+quote(JSON.stringify(args)),{stdio:['pipe','pipe','pipe']});
    child.stderr.on('data',chunk=>{errors = (errors+chunk).slice(-4000);});
    const done = closed(child);
    try {
      for await (const line of createInterface({input:child.stdout})) {
        const result = JSON.parse(line);
        if ('nps' in result) {
          await db.query('UPDATE tests SET nps=$2,clock=$3 WHERE id=$1',[test.id,result.nps,result.tc]);
          continue;
        }
        const pair = slots[result.index];
        if (!pair || saved.has(pair)) throw Error('Bad worker response');
        saved.add(pair);
        await record(job,pair,result.pgn,perturbation);
        if (job.finished) { child.kill(); break; }
      }
    } catch (error) { errors += '\n'+error.message; child.kill(); }
    // Output ends just before ssh reports the exit status, so let it exit by itself.
    code = await done;
  } catch (error) {
    errors += '\n'+error.message;
  } finally {
    for (const n of slots) job.claimed.delete(n);
    sessions.delete(own);
    job.sessions.delete(own);
    if (!job.aborted && !job.finished && !own.preempted && !(code===0 && saved.size===slots.length)) {
      console.error('Test',test.id,'on',host,'stopped early:',tail(errors));
      // A broken host only loses its own slots, for 2 minutes doubling up to an hour.
      const strike = (strikes.get(host)||0)+1;
      strikes.set(host,strike);
      cooling.set(host,Date.now()+Math.min(3600000,120000*2**(strike-1)));
      // The test fails only when sessions keep failing while no host scores a pair.
      if (++job.failures>=10) job.fail(new Failure('Workers keep failing\n'+tail(errors)));
    } else strikes.delete(host);
    summarize(job).catch(console.error);
  }
}

// Share every free slot among ready tests, oldest first for the remainder.
// A test below its share takes a slot from the test furthest above its own.
// A test with every remaining pair claimed keeps its sessions, so its last
// games finish, and the other tests share the rest.
function schedule() {
  const ready = [...jobs.values()].filter(job=>job.ready && !job.aborted && !job.finished).sort((a,b)=>a.test.id-b.test.id);
  const growing = ready.filter(open);
  if (!growing.length) return;
  const total = [...hosts.keys()].reduce((sum,host)=>sum+free(host)+used(host),0)
    - ready.filter(job=>!open(job)).reduce((sum,job)=>sum+job.sessions.size,0);
  const share = (job,i) => Math.floor(total/growing.length)+(i<total%growing.length ? 1 : 0);
  growing.forEach((job,i)=>{job.share = share(job,i);});
  for (const job of growing) {
    while (job.sessions.size<job.share && open(job)) {
      const [host] = [...hosts.keys()].filter(free).sort((a,b)=>free(b)-free(a));
      if (!host) break;
      session(job,host);
    }
  }
  if ([...sessions].some(s=>s.preempted)) return;
  const starved = growing.find(job=>job.sessions.size<job.share && open(job));
  const rich = growing.filter(job=>job.sessions.size>job.share).sort((a,b)=>(b.sessions.size-b.share)-(a.sessions.size-a.share))[0];
  if (starved && rich) {
    const victim = [...rich.sessions].at(-1);
    victim.preempted = true;
    victim.child?.kill();
  }
}

async function prepare(job) {
  const {test} = job;
  await summarize(job);
  // Workers time their cores with master, whatever engine the test plays, so
  // the clock scaling means the same for any engine. SPRT also plays it as base.
  job.clock = await build(master,test.base_sha);
  if (test.kind!=='spsa') {
    job.base = job.clock;
    if (test.base_bench===null) await db.query('UPDATE tests SET base_bench=$2 WHERE id=$1',[test.id,job.base.bench]);
  }
  job.candidate = await build(test.repo,test.sha);
  if (job.candidate.bench!==Number(test.bench))
    throw new Failure(`Bench ${job.candidate.bench} does not match the submitted ${test.bench}`);
  if (test.kind==='spsa') {
    job.base = job.candidate;
    const missing = test.spsa.params.map(p=>p.name).filter(name=>!job.candidate.options.includes(name));
    if (missing.length) throw new Failure('The engine has no UCI option for: '+missing.slice(0,10).join(', '));
  }
  const {rows} = await db.query('SELECT pair FROM test_pairs WHERE test=$1',[test.id]);
  job.done = new Set(rows.map(row=>row.pair));
  job.ready = true;
  await summarize(job);
}

function launch(test) {
  const job = {test,ready:false,aborted:false,finished:false,failures:0,sessions:new Set(),claimed:new Set(),done:new Set(),
    stats:{pairs:test.pairs,bins:test.bins.slice(),ldw:test.ldw.slice(),llr:test.llr},
    abort() { this.aborted = true; for (const s of this.sessions) s.child?.kill(); },
    async fail(error) {
      if (this.aborted) return;
      this.abort();
      console.error('Test',test.id,error);
      const message = error instanceof Failure ? error.message : 'Coordinator error: '+error.message;
      await db.query("UPDATE tests SET state='failed',error=$2,phase=NULL,host=NULL,updated=now() WHERE id=$1 AND state='active'",
        [test.id,message]).catch(console.error);
    }};
  jobs.set(test.id,job);
  prepare(job).catch(error=>job.fail(error));
}

async function tick() {
  const {rows} = await db.query("SELECT * FROM tests WHERE state='active' ORDER BY id");
  const wanted = new Set(rows.map(row=>row.id));
  for (const [id,job] of jobs) {
    if (wanted.has(id) && !job.finished) continue;
    job.abort();
    // Forget the job once its sessions have closed, so a resume starts cleanly.
    if (!job.sessions.size) {
      jobs.delete(id);
      await db.query("UPDATE tests SET phase=CASE WHEN state='active' THEN 'queued' END,host=NULL WHERE id=$1",[id]);
    }
  }
  for (const test of rows) if (!jobs.has(test.id)) launch(test);
  schedule();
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
