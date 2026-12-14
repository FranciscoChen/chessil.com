# Show STC

The two GPLv3 Stockfish builds share [702af649a8b6](https://github.com/official-stockfish/Stockfish/tree/702af649a8b631d5d8d9c7aca7331ea0c73d4118).
Apply bt4.patch to that revision for the challenger only. Build each from src with
`CXXFLAGS=-DNNUE_EMBEDDING_OFF make -j1 build ARCH=x86-64-bmi2 COMP=gcc COMPCXX=g++-12`.
The engine host runs AMD EPYC Milan. Both use the same external default NNUE.
The challenger embeds BT4 table 873099d5241b, seeds low-ply history from its move prior, and applies quiet ordering at the root on the first iteration. Cut nodes use depth 9 with a TT move and 7 without one. The additive scale is 2048 points per logit, bounded to [-4096, 8192].

[Fastchess source](https://github.com/Disservin/fastchess/tree/7fe3497eac7cbd71cba50452945d4c405bb52f5d)
is pinned to the Fishtest worker revision. Built in app on Milan with
`make -j1 CXXFLAGS='-O1 -std=c++17 -DNDEBUG'` and linked with `-static` before stripping.

The deployment hook runs one coordinator on the web host. It holds the series
advisory lock and dispatches up to sixteen pairs at a time to the engine host
and the verified hosts in ~/policy-screenings/show/standby-hosts. Each runs
one low-priority fastchess process with a local lock. Each host reserves one
vCPU and runs up to five single-threaded games, subject to available memory.
Parallel base benches calibrate the clock under that load. All workers use
the original shuffle seed and a one-based offset. Standby assets are pinned
under ~/.cache/chessil-match/a3f415f5. No database credentials go to workers.

Workers group PGNs by local round and color before mapping them to global
opening numbers. Completed pairs enter show_buffer under unique opening numbers. Only a
contiguous prefix advances show_pairs. Every 16 pairs the coordinator updates
the single normalized SPRT, including overshoot correction. On restart only
missing work is reassigned. A decision stops dispatch and closes worker input.
A different engine or network requires a new series ID in shared/show-stc.js.
