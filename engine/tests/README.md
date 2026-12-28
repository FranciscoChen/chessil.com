# Admin engine tests

Admins submit a GitHub branch or commit and its bench signature at `/admin/tests/new`.
Each test plays that commit against the official-stockfish master commit that was current
at submission time, using the same book, fastchess build, adjudication and clock scaling
as Show. STC is 10+0.1, Bullet 10+0 and Fast 5+0.05, all with nElo [0, 2]. LTC is 60+0.6 with nElo [0.5, 2.5]. Both use α = β = 5%.

`coordinator.js` runs on the web host as `chessil-tests-coordinator.service`. It builds each
commit once with `make -j1 build ARCH=x86-64-bmi2 COMP=gcc COMPCXX=g++-12 EXTRALDFLAGS=-static` and an external NNUE, linked statically for older glibc workers, then rejects the test
if the bench does not match. Worker hosts come from the Show inventory and each lends all
but one of its cores, at the lowest CPU and I/O priority. A host with the file
`~/.cache/chessil-tests/reserved` lends none. Every free slot runs one single-core session. Active tests share all slots
equally, so one test uses the whole fleet. A new test takes slots from tests above their
share, and only the pair in progress on that slot is lost. Each session claims the lowest
unplayed pair numbers (16 STC or Bullet, or 4 LTC pairs), which are also its opening numbers.
`worker.py` fetches the pinned fastchess, the book and the networks, then plays its pairs with
concurrency 1. Each session scales the clock to its core's speed as timed by the master build,
so any engine whose `make build` leaves one new program in `src`, under any name, and whose `bench`
prints `Nodes searched` can be tested or tuned. Pairs are scored as they finish, in any order.

Pause and stop close the SSH session, which ends fastchess on the worker. A resumed test
replays only its unscored pairs with the same seed.

SPSA runs (`spsa.js`) follow Fishtest. Each parameter line is `name, value, min, max, c_end, r_end`,
as printed by the branch's `TUNE()`. The branch plays itself: Test uses θ + c_k·δ and Base uses
θ − c_k·δ, with one random δ = ±1 per parameter for each session. After each color-reversed pair,
θ += a_k / c_k · (wins − losses) · δ, with α = 0.602, γ = 0.101 and A = 10% of the pairs. Runs stop
after the requested number of games: 60,000 by default, 12,000 at Fast, whose lines need a larger r_end
(about 0.006 instead of 0.002) to move as far. Parameters must exist as UCI options of the build.
