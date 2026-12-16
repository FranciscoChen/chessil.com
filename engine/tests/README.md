# Admin engine tests

Admins submit a GitHub branch or commit and its bench signature at `/admin/tests/new`.
Each test plays that commit against the official-stockfish master commit that was current
at submission time, using the same book, fastchess build, adjudication and clock scaling
as Show. STC is 10+0.1 with nElo [0, 2]. LTC is 60+0.6 with nElo [0.5, 2.5]. Both use α = β = 5%.

`coordinator.js` runs on the web host as `chessil-tests-coordinator.service`. It builds each
commit once with `make -j1 build ARCH=x86-64-bmi2 COMP=gcc COMPCXX=g++-12` and an external NNUE, then rejects the test
if the bench does not match. Each test then runs on one core of one worker host
(the Show inventory). Every host keeps one core free. The coordinator pushes the binaries
over SSH. `worker.py` fetches the pinned fastchess, the book and the networks, then plays
32 pairs per session with concurrency 1. Pairs are scored as they finish, in order.

Pause and stop close the SSH session, which ends fastchess on the worker. A resumed test
continues from its next unscored pair with the same seed.
