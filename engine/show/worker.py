"""One bounded Show assignment, executed over SSH in the verified match cache."""
from concurrent.futures import ThreadPoolExecutor
import fcntl
import gzip
import hashlib
import math
import json
import os
from pathlib import Path
import re
import signal
import subprocess
import sys
import threading

lock = open('show.lock', 'a')
fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
def install(name, expected, url, compressed=False):
    path = Path(name)
    if path.exists() and hashlib.sha256(path.read_bytes()).hexdigest() == expected:
        return
    data = subprocess.check_output(['curl', '-fsSL', '--retry', '2', '--max-time', '120', url])
    if compressed:
        data = gzip.decompress(data)
    if hashlib.sha256(data).hexdigest() != expected:
        sys.exit(f'Wrong Show asset: {name}')
    tmp = path.with_suffix('.part')
    tmp.write_bytes(data)
    tmp.chmod(0o700 if compressed else 0o600)
    tmp.replace(path)


assets = 'https://raw.githubusercontent.com/FranciscoChen/chessil.com/47523388cba63ea39ebbd09de992978c7f47ad69/engine/show/'
install('stockfish-bt4', '9e7305071a5a344b8d29549515dee8022b29537cb38b294cc5d4e961a91ec675', assets + 'stockfish-bt4.gz', compressed=True)
install('stockfish-master', '91399e4e3d7156b86b2cc95f1c7e022993b8b9c74098accb4aa4b1e8cb10c04a',
        assets + 'stockfish-master.gz', compressed=True)
net = 'nn-f12a5c2e781c.nnue'
cached_net = Path.home() / 'show-l5-84eda064146c' / net
if not Path(net).exists() and cached_net.is_file():
    Path(net).symlink_to(cached_net)
install(net, 'f12a5c2e781cc2a11751a2773ecf4be9eb5e83b0c6512e03df6b971bda76c982',
        'https://tests.stockfishchess.org/api/nn/' + net)

args = json.loads(sys.argv[1])
pgn = Path('batch.pgn')
rounds = int(args[args.index('-rounds')+1])
cpus = sorted(os.sched_getaffinity(0))
capacity = min(5, len(cpus)-1)
if capacity < 1:
    sys.exit('No spare CPU for Show')
# Leave one vCPU outside the match affinity mask. Cap memory use on busy hosts.
available = int(re.search(r'MemAvailable:\s+(\d+)', Path('/proc/meminfo').read_text())[1]) // 1024
slots = min(capacity, 2*rounds, max(1, (available-768)//512))
if available < 480:
    sys.exit('Insufficient memory for Show')
os.sched_setaffinity(0, cpus[-slots:])
args[args.index('-concurrency')+1] = str(slots)

def bench(depth):
    run = subprocess.run(['./stockfish-master', 'bench', '16', '1', str(depth), 'default', 'depth'],
                         stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True,
                         check=True, timeout=120)
    nodes = int(re.search(r'Nodes searched\s*:\s*(\d+)', run.stderr)[1])
    ms = int(re.search(r'Total time .*:\s*(\d+)', run.stderr)[1])
    return 1000 * nodes / ms

# Match Fishtest's parallel warm-up and mean per-engine benchmark.
with ThreadPoolExecutor(max_workers=slots) as pool:
    list(pool.map(bench, [11]*slots))
    nps = sum(pool.map(bench, [13]*slots))/slots
if nps < 190000/(1+3*math.tanh((slots-1)/8)):
    sys.exit('Insufficient speed for Show')
factor = 672000 / nps
tc = f'{10*factor:.3f}+{.1*factor:.3f}'
args = [s.replace('tc=CLOCK', 'tc='+tc) for s in args]
pgn.unlink(missing_ok=True)
match = subprocess.Popen(['./fastchess', *args], stdout=subprocess.PIPE,
                         stdin=subprocess.DEVNULL, text=True, start_new_session=True)

def disconnect():
    # The coordinator keeps stdin open for the lifetime of the assignment.
    if not os.read(0, 1) and match.poll() is None:
        os.kill(os.getpid(), signal.SIGTERM)

def stop(*unused):
    raise SystemExit(1)

signal.signal(signal.SIGTERM, stop)
signal.signal(signal.SIGHUP, stop)
threading.Thread(target=disconnect, daemon=True).start()
print(json.dumps(dict(slots=slots, capacity=capacity)), flush=True)
sent = set()

def report():
    if not pgn.exists():
        return
    games = re.split(r'(?=^\[Event ")', pgn.read_text().strip(), flags=re.M)
    games = [g for g in games if re.search(r'\s(1-0|0-1|1/2-1/2)\s*$', g)]
    # PGN records arrive in finish order. Round is local to this assignment.
    pairs = {}
    for game in games:
        index = int(re.search(r'^\[Round "(\d+)"\]', game, re.M)[1])-1
        white = re.search(r'^\[White "(BT4|Base)"\]', game, re.M)[1]
        colors = pairs.setdefault(index, {})
        if not 0 <= index < rounds or white in colors:
            raise ValueError('Invalid fastchess game identity')
        colors[white] = game.strip()
    for index, colors in pairs.items():
        if index not in sent and len(colors)==2:
            pair = colors['BT4']+'\n\n'+colors['Base']+'\n\n'
            print(json.dumps(dict(index=index, tc=tc, nps=nps, pgn=pair)), flush=True)
            sent.add(index)

try:
    for line in match.stdout:
        if line.startswith('Finished game'):
            report()
        elif line.startswith(('Error', 'Warning', 'Fatal')):
            print(line.strip(), file=sys.stderr)
    if match.wait():
        sys.exit('fastchess failed')
    report()
finally:
    if match.poll() is None:
        os.killpg(match.pid, signal.SIGTERM)
        try:
            match.wait(timeout=5)
        except subprocess.TimeoutExpired:
            os.killpg(match.pid, signal.SIGKILL)
