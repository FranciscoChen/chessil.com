# Admin engine tests

Admins submit a GitHub branch or commit and its bench signature at `/admin/tests/new`.
Each test plays that commit against the official-stockfish master commit that was current
at submission time, using the same book, fastchess build, adjudication and clock scaling
as Show. STC is 10+0.1 with nElo [0, 2]. LTC is 60+0.6 with nElo [0.5, 2.5]. Both use α = β = 5%.

`coordinator.js` runs on the web host as `chessil-tests-coordinator.service`. It builds each
commit once with `make -j1 build ARCH=x86-64-bmi2 COMP=gcc COMPCXX=g++-12 EXTRALDFLAGS=-static` and an external NNUE, linked statically for older glibc workers, then rejects the test
if the bench does not match. Worker hosts come from the Show inventory and each keeps one
core free. Every free slot runs one single-core session. Active tests share all slots
equally, so one test uses the whole fleet. A new test takes slots from tests above their
share, and only the pair in progress on that slot is lost. Each session claims the lowest
unplayed pair numbers (16 STC or 4 LTC pairs), which are also its opening numbers.
`worker.py` fetches the pinned fastchess, the book and the networks, then plays its pairs with
concurrency 1. Pairs are scored as they finish, in any order.

Pause and stop close the SSH session, which ends fastchess on the worker. A resumed test
replays only its unscored pairs with the same seed.
