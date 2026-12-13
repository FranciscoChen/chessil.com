# Show STC

The two GPLv3 Stockfish builds share [702af649a8b6](https://github.com/official-stockfish/Stockfish/tree/702af649a8b631d5d8d9c7aca7331ea0c73d4118).
Apply v12.patch to that revision for the challenger only. Build each from src with
`CXXFLAGS=-DNNUE_EMBEDDING_OFF make -j1 build ARCH=x86-64-bmi2 COMP=gcc COMPCXX=g++-12`.
The engine host runs AMD EPYC Milan. Both use the same external default NNUE.
The V12 D challenger loads show.policy with the options in run.js.

[Fastchess source](https://github.com/Disservin/fastchess/tree/7fe3497eac7cbd71cba50452945d4c405bb52f5d)
is pinned to the Fishtest worker revision. Built in app on Milan with
`make -j1 CXXFLAGS='-O1 -std=c++17 -DNDEBUG'` and linked with `-static` before stripping.

The deployment hook installs the service. One slot runs a batch of 16 pairs
with a shared shuffle seed and a one-based offset. Each completed pair and its
PGN are committed together. An interrupted pair replays from the same opening.
A new test must use a new series ID in shared/show-stc.js.
