"""One bounded test assignment on one core, executed over SSH in ~/.cache/chessil-tests."""
import fcntl
import gzip
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import signal
import subprocess
import sys
import threading
import zipfile

job = json.loads(sys.argv[1])
assets = 'https://raw.githubusercontent.com/FranciscoChen/chessil.com/47523388cba63ea39ebbd09de992978c7f47ad69/engine/show/'
book = 'UHO_Lichess_4852_v1.epd'


def install(name, expected, url, compressed=False):
    path = Path(name)
    if path.exists() and hashlib.sha256(path.read_bytes()).hexdigest().startswith(expected):
        return
    data = subprocess.check_output(['curl', '-fsSL', '--retry', '3', '--max-time', '600', url])
    if compressed:
        data = gzip.decompress(data)
    if not hashlib.sha256(data).hexdigest().startswith(expected):
        sys.exit(f'Wrong test asset: {name}')
    tmp = path.with_name('.' + name + '.part')
    tmp.write_bytes(data)
    tmp.chmod(0o700 if compressed else 0o600)
    tmp.replace(path)


# Several tests can share a host; only one of them installs shared assets at a time.
with open('install.lock', 'a') as lock:
    fcntl.flock(lock, fcntl.LOCK_EX)
    install('fastchess', '73fbcf27e8e9d24fa8c33e5bd4412f2505e90057c0c5caa4cc4377f3f07d6f1b',
            assets + 'fastchess.gz', compressed=True)
    if not Path(book).exists():
        install(book + '.zip', '4e298f11e8acfa106babe02968f2e61582145e7874c59284690b20b9650e0e07',
                f'https://raw.githubusercontent.com/official-stockfish/books/master/{book}.zip')
        with zipfile.ZipFile(book + '.zip') as archive:
            Path('.' + book + '.part').write_bytes(archive.read(book))
        Path('.' + book + '.part').replace(book)
        Path(book + '.zip').unlink()
    for net in job['nets']:
        install(net, net[3:15], 'https://tests.stockfishchess.org/api/nn/' + net)

here = Path.cwd()
run = here / f"run-{job['run']}"
run.mkdir(exist_ok=True)
pgn = run / 'batch.pgn'
base, test, clock = (str(here / job[name]) for name in ('base', 'test', 'clock'))


def bench(depth):
    result = subprocess.run([clock, 'bench', '16', '1', str(depth), 'default', 'depth'], cwd=here,
                            stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True, check=True, timeout=300)
    nodes = int(re.search(r'Nodes searched\s*:\s*(\d+)', result.stderr)[1])
    ms = int(re.search(r'Total time .*:\s*(\d+)', result.stderr)[1])
    return 1000 * nodes / ms


# Scale the nominal clock to this core's speed, as the Show series does, timed
# with Stockfish master whatever engines play.
bench(11)
nps = bench(13)
factor = 672000 / nps
seconds, increment = map(float, job['tc'].split('+'))
tc = f'{seconds*factor:.3f}+{increment*factor:.3f}'
print(json.dumps(dict(nps=nps, tc=tc)), flush=True)

engines = []
for name, binary in (('Test', test), ('Base', base)):
    engines += ['-engine', 'name=' + name, 'tc=' + tc, 'cmd=' + binary, 'dir=' + str(here)]
    # SPSA sets the perturbed parameters of each side.
    engines += [f'option.{key}={value}' for key, value in job.get('options', {}).get(name, {}).items()]
args = ['-recover', '-repeat', '-games', '2', '-rounds', str(job['rounds']),
        '-ratinginterval', '0', '-scoreinterval', '1', '-autosaveinterval', '0',
        '-pgnout', f'file={pgn}', 'append=false', '-site', 'https://chessil.com/admin/tests',
        '-event', f"Test {job['id']}", '-srand', job['seed'],
        '-resign', 'movecount=3', 'score=600', 'twosided=true',
        '-draw', 'movenumber=34', 'movecount=8', 'score=20',
        '-variant', 'standard', '-concurrency', '1',
        '-openings', f'file={here / book}', 'format=epd', 'order=random', f"start={job['start']}",
        *engines, '-each', 'proto=uci', 'option.Hash=16', 'option.Threads=1']
pgn.unlink(missing_ok=True)
match = subprocess.Popen([str(here / 'fastchess'), *args], cwd=run, stdout=subprocess.PIPE,
                         stdin=subprocess.DEVNULL, text=True, start_new_session=True)


def disconnect():
    # The coordinator keeps stdin open; EOF means pause, stop or a lost coordinator.
    if not os.read(0, 1) and match.poll() is None:
        os.kill(os.getpid(), signal.SIGTERM)


def stop(*unused):
    raise SystemExit(1)


signal.signal(signal.SIGTERM, stop)
signal.signal(signal.SIGHUP, stop)
threading.Thread(target=disconnect, daemon=True).start()
sent = set()


def report():
    if not pgn.exists():
        return
    games = re.split(r'(?=^\[Event ")', pgn.read_text().strip(), flags=re.M)
    games = [g for g in games if re.search(r'\s(1-0|0-1|1/2-1/2)\s*$', g)]
    pairs = {}
    for game in games:
        index = int(re.search(r'^\[Round "(\d+)"\]', game, re.M)[1]) - 1
        white = re.search(r'^\[White "(Test|Base)"\]', game, re.M)[1]
        colors = pairs.setdefault(index, {})
        if not 0 <= index < job['rounds'] or white in colors:
            raise ValueError('Invalid fastchess game identity')
        colors[white] = game.strip()
    for index in sorted(pairs):
        colors = pairs[index]
        if index not in sent and len(colors) == 2:
            print(json.dumps(dict(index=index, pgn=colors['Test'] + '\n\n' + colors['Base'] + '\n\n')), flush=True)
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
    shutil.rmtree(run, ignore_errors=True)
