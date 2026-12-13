"""One bounded Show assignment, executed over SSH in the verified match cache."""
import fcntl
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
args = json.loads(sys.argv[1])
pgn = Path('batch.pgn')

def bench(depth):
    run = subprocess.run(['./stockfish-master', 'bench', '16', '1', str(depth), 'default', 'depth'],
                         stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True,
                         check=True, timeout=120)
    nodes = int(re.search(r'Nodes searched\s*:\s*(\d+)', run.stderr)[1])
    ms = int(re.search(r'Total time .*:\s*(\d+)', run.stderr)[1])
    return 1000 * nodes / ms

bench(11)
nps = bench(13)
if nps < 190000:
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
sent = 0

def report():
    global sent
    if not pgn.exists():
        return
    games = re.split(r'(?=^\[Event ")', pgn.read_text().strip(), flags=re.M)
    games = [g for g in games if re.search(r'\s(1-0|0-1|1/2-1/2)\s*$', g)]
    while sent + 2 <= len(games):
        pair = ''.join(games[sent:sent+2]).strip()+'\n\n'
        print(json.dumps(dict(tc=tc, nps=nps, pgn=pair)), flush=True)
        sent += 2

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
