# Show STC

The two GPLv3 Stockfish builds share [84eda064146c](https://github.com/official-stockfish/Stockfish/tree/84eda064146c63fa3b75464ad423d6bffce4d659).
Apply bt4.patch to that revision for the challenger only. Build each from src with
The patch is Stockfish commit d0c359529176d58e255fc8879a10bcc3aa810233.
The base and challenger bench signatures are 2447458 and 2670829.
`CXXFLAGS=-DNNUE_EMBEDDING_OFF make -j1 build ARCH=x86-64-bmi2 COMP=gcc COMPCXX=g++-12`.
Both packages were built on AMD EPYC Milan. They use the same external default NNUE.
The Root + TM challenger embeds BT4 table 61863759802a. It orders quiet root moves on the first iteration and shares the root scores with the confidence-based soft time limit.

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
