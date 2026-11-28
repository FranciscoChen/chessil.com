#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"

assets=match-builds/v6-gate7
destination=match-builds-v6-installed
work=$(mktemp -d .match-builds.XXXXXX)
trap 'rm -rf -- "$work"' EXIT

verify() {
  (cd "$1" && sha256sum --check <<'SUMS'
e0e10b0c0f4de847c7551e5057b7ac5cc7dac36c85f85fa50ff1dafc5d8fa051  stockfish
fe47262d392127e4345e8718045865ddc9aab8ebacac8e18050034021e3fd26b  stockfish-hybrid
4c8a91a76504a8e545582018a6469a1548351749908bdf7a941d0d358020cb72  test91.policy
5fc0940888e9d2e1a00e66d6b1a559c36364ee867683652e1074fa576952cc3f  runtime/ld-linux-x86-64.so.2
755a371e86cc9f564ab54f66140747700fb0a103f698f659f2060f707897e09a  runtime/libc.so.6
d93224d2b0dab4247598be683adca02f5cf00586f99c187579cd7e92058fb7cb  runtime/libgcc_s.so.1
5dcc4d25466e29ca390ed6fabb371c69b65dff6fa4e91c34561057a020d6994a  runtime/libm.so.6
1fd75fe70354a416d75aef22bcae68c47bd25d20e2d0568c30b1a9838cf62f11  runtime/libstdc++.so.6
SUMS
  )
}

if [[ -d "$destination" ]]; then
  verify "$destination"
  exit
fi

mkdir "$work/runtime"
tar -xzf match-builds/runtime.tar.gz -C "$work/runtime"
network=$(readlink -f "$work/eval.nnue")
if [[ -n "${MATCH_EVAL_FILE:-}" ]]; then
  network=$(readlink -f "$MATCH_EVAL_FILE")
else
  curl --fail --location --silent --show-error --retry 2 --max-time 120 \
    https://tests.stockfishchess.org/api/nn/nn-684d0e60e71d.nnue --output "$network"
fi
printf '%s  %s\n' 684d0e60e71dc6a995cc5026fa623d46b96ae52931894609e981914cf3dd3d94 "$network" | sha256sum --check
cp -- "$assets/test91.policy" "$work/test91.policy"

# Reinsert the shared NNUE at its original location in each tested executable.
restore() {
  local name=$1 offset=$2
  gzip -dc -- "$assets/$name.code.gz" > "$work/code"
  {
    head -c "$offset" "$work/code"
    cat "$network"
    tail -c "+$((offset + 1))" "$work/code"
  } > "$work/$name"
  chmod 0755 "$work/$name"
}
restore stockfish "$((0x83040))"
restore stockfish-hybrid "$((0x8b040))"
verify "$work"
for name in stockfish stockfish-hybrid; do
  printf 'uci\nquit\n' | "$work/runtime/ld-linux-x86-64.so.2" --library-path "$work/runtime" "$work/$name" > "$work/uci"
  grep -qx uciok "$work/uci"
done
rm -f -- "$work/eval.nnue" "$work/code" "$work/uci"
mv -T -- "$work" "$destination"
