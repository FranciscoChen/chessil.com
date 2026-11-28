# Stockfish workers

The API (`server.js`) submits jobs to `queue.js`; each `sf.js` worker owns one
persistent Stockfish process and handles one job at a time. The queue prioritizes
bot play with `/lpush` and background analysis with `/rpush`.

## Code map

| File | Responsibility |
| --- | --- |
| `sf.js` | Queue polling, input validation, result delivery, retries and shutdown |
| `stockfish-process.js` | Engine process, UCI handshake/options, readiness barriers and search lifecycle |
| `uci.js` | Pure line parsers and bounded per-search result summaries |
| `queue.js` | Priority queue and outstanding HTTP listeners |

Worker instance 1 starts original Stockfish. Instance 2 starts Hybrid V6 at gate 7. The deployment hook installs both
verified executables under `engine/match-builds-v6-installed`. For local runs, set
`ENGINE_VARIANT=stockfish` or `ENGINE_VARIANT=hybrid`. Override the corresponding
binary path with `STOCKFISH_BIN` or `HYBRID_STOCKFISH_BIN`.
Workers use `QUEUE_HOST` and `QUEUE_PORT`, defaulting to `127.0.0.1:8092`.

## Selecting an engine

The authenticated `POST /play` route accepts an optional JSON `engine` field
with value `stockfish` or `hybrid`. Omit it for original Stockfish. Successful
responses include the engine that handled the request. The internal queue uses
the same values in its `engine` header on `/lpush`, `/rpush`, `/lpop`, and `/set`.
Each engine has independent foreground and background scheduling. Fair-play
sampling continues to use original Stockfish.

## Output handling

One permanent `readline` reader handles stdout. A chunk can contain half a line,
several lines, or any combination; only complete lines reach the parser. There
is no accumulated search transcript and no `execFile` output-buffer limit.
Stderr retains only its final 4096 characters for process-failure diagnostics.

A search summary keeps the latest useful score for each MultiPV slot, up to 256
slots, 256 root moves, and 256 PV plies per entry. Non-score progress and `info string` lines cannot
erase the last evaluation. Higher depths take precedence; at equal depth an exact
score takes precedence over a bound. For the selected move, its latest completed
exact score is preferred over a newer bound from an unfinished iteration. If the chosen move matches a reported PV,
that PV supplies the score. Limited-strength searches request four reported PVs
so the chosen weaker move has its own score. Otherwise the
principal line supplies the evaluation; its `pv[0]` identifies the evaluated move.

Results include:

```json
{
  "uuidhm": "gameid123-4-w",
  "bestmove": "g1f3",
  "eval": "cp 26",
  "ponder": "b8c6",
  "analysis": {
    "multipv": 1,
    "depth": 16,
    "seldepth": 22,
    "score": { "type": "cp", "value": 26 },
    "nodes": 123456,
    "nps": 789000,
    "time": 156,
    "hashfull": 12,
    "tbhits": 0,
    "pv": ["g1f3", "b8c6"]
  }
}
```

`score.type` is `cp` or `mate`; `score.bound` is `lowerbound` or `upperbound`
when present. Scores use Stockfish's side-to-move perspective. Optional `wdl`
contains the three reported WDL values. Metrics/PV/ponder may be absent.
`bestmove (none)` and `bestmove 0000` become `bestmove: null`. An absent score
becomes `eval: null`; a playable move without any score is an explicit error,
never a fabricated zero evaluation. Background cheat analysis skips bound scores.

Workers report results to `/set` using UUID/move/eval headers plus optional JSON
`analysis`, `ponder`, or `error` headers. The queue constructs responses with
`JSON.stringify`. Errors reach the play API as HTTP 502 and are not recorded as
cheat evaluations.

## Engine lifecycle

Startup sends `uci` immediately, waits for `uciok`, configures one thread and
64 MiB hash, then waits for `readyok`. Options are read from the engine itself;
numeric settings, including Elo, are clamped to its advertised ranges. Requests
from a different game send `ucinewgame`. Each search waits for readiness after
setting its options.

The queue payload is:

`uuidhm wtime btime winc binc mtime elo syzygy [UCI moves...]`

Clocks, increments and `mtime` use milliseconds. Elo zero means full strength.
The worker supplies an explicit `movetime` bounded by `mtime` and the active
clock minus 20 ms. A UCI handshake has a ten-second deadline. Search supervision
sends `stop` after the budget plus two seconds; another second without a reply
kills the engine. An exit, bad result or pipe failure rejects the current search.
The worker publishes the error and initializes a new engine before taking work.

Queue HTTP requests have a three-second inactivity timeout and bounded response
size. Result publication retries before taking another job. SIGTERM stops taking
new jobs, finishes and publishes the current search, then exits. A ten-second
shutdown deadline bounds a failed drain. See `DEPLOY.md` for service commands.

## Queue limits that still need separate work

The queue and HTTP listeners are in memory. Restarting the queue drops pending
requests, and a worker crash after popping a job has no lease-based recovery.
Duplicate outstanding UUIDs for the same engine are rejected. Requests to
different engines can share a UUID.

## Shared consumers and analysis order

| Consumer | Queue/use | Score contract |
| --- | --- | --- |
| Bot play | `/play` → priority `/lpush`, limited Elo | Chosen move plus its candidate PV/score when reported |
| Live cheat analysis | `/check` → bounded `/rpush` sampling, full strength | `cp`/`mate` from the position's side to move; bounds excluded from stored cheat evaluations |
| Position analysis | `/rpush`, full strength | Structured score, PV and available search statistics |
| Reverse analysis | Descending positions submitted to `/rpush` | Full move history per position; no assumption that halfmove IDs increase |

The `/analyse` API route has no implementation in this repository. The shared worker supports positions in reverse order, but this
refactor does not create that missing API or a dedicated reverse-analysis queue.
Results preserve the request's UUID, including unique bot-search suffixes, so
background evaluations and bot replies remain separate.

Live fair-play sampling, report semantics and public account indicators are
documented in [FAIR_PLAY.md](FAIR_PLAY.md). The `/check` path now uses that bounded
sampler; it does not send every position to Stockfish or automatically abort games.

## Built-in practice bots

Easy Game uses the `swift` program (`bots/catalog.js`, `engine/bots/swift.js`),
not a user account or external bot client. Swift version 2 searches at Skill
Level 20 and applies its own scored MultiPV move-selection policy. These are difficulty levels, not calibrated
Elo ratings. Practice games are unrated. Their program, version, level and side
are saved in PostgreSQL and included in the immutable game-start job.

Swift uses one persistent Stockfish thread, at most approximately 2048 nodes and
`movetime 1`. Both engine workers use the installed 3–5-piece Syzygy tablebases,
including during Swift searches. Difficulty controls root coverage and
how often it deliberately selects a weaker scored move:

| Level | Requested PVs | Weaker-move probability | Candidate rank percentile band |
| --- | --- | --- | --- |
| 1 | 256 | 98% | 65–100% |
| 2 | 128 | 92% | 45–100% |
| 3 | 64 | 82% | 30–90% |
| 4 | 32 | 68% | 15–75% |
| 5 | 16 | 50% | 5–60% |
| 6 | 8 | 32% | 0–40% |
| 7 | 4 | 15% | 0–25% |
| 8 | 1 | 0% | Best available |

The actual candidate count is limited by legal moves and the unchanged search
budget. Percentiles describe rank within that set, not calibrated centipawn loss.
Non-error choices select the best scored candidate. Error choices exclude rank
one, with uniform selection within the level's band. Scores are side-to-move
relative; forced wins/losses sort above/below centipawn evaluations. Bounded
scores are excluded. The widest of the last two depth iterations is used (deeper
wins ties), avoiding a partial final iteration erasing weaker candidates. Shallow
scores can miss tactical mistakes; these levels are not calibrated human ratings.
If no scored candidates arrive, Stockfish's legal bestmove remains the fallback.
The returned evaluation and ponder belong to the selected move.

Reusing a worker across practice games does not clear its hash
between every move; the full position history is still supplied on each search.
A valid bot move does not require an evaluation if a very short search did not
produce one. Background analysis retains the stricter score requirement.

Bot jobs add `bot:swift:<difficulty>` between the seven numeric queue fields and
move history. Other jobs retain their existing format. Foreground requests are
FIFO, with one background job admitted after eight foreground jobs. Workers
long-poll while idle; cancelled and expired requests are discarded. Capacity is
bounded, and load beyond capacity is retried by the regional game scheduler.

Search time and response pacing are independent. Swift's policy estimates a
move allocation using the remaining clock, increment and game phase, capped at
eight seconds and reduced under time pressure. UCI's `info time` reports elapsed
search time, not a stable promise of planned thinking time; see the official
[time manager](https://github.com/official-stockfish/Stockfish/blob/master/src/timeman.cpp).
The engine returns immediately. Regional Redis holds the selected move until
its due time; the bot's normal clock is charged when the move is committed.
The UI does not claim that the engine searched during that delay.

Tests: `STOCKFISH_BIN=/path/to/stockfish node --test engine/tests/*.test.js
 game/tests/*.test.js web/tests/*.test.js` (one shell command). Tests use temporary
Redis instances and real Stockfish; no production games are needed.
