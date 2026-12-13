#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
dir="$HOME/.local/share/chessil-show"
mkdir -p "$dir"
dir=$(realpath "$dir")
tmp=$(mktemp -d "$dir/.install.XXXXXX")
trap 'rm -rf "$tmp"' EXIT

for bin in fastchess stockfish-master stockfish-v12-additive; do
  gzip -dc "$bin.gz" >"$tmp/$bin"
  chmod 755 "$tmp/$bin"
done
cp show.policy "$tmp/"
net=nn-6abd563d6cfa.nnue
if [[ -f "$dir/$net" ]]; then
  ln "$dir/$net" "$tmp/$net"
elif [[ -f "$HOME/v6-policy/bt4-v11-d32/$net" ]]; then
  cp "$HOME/v6-policy/bt4-v11-d32/$net" "$tmp/"
else
  curl -fsSL --retry 3 "https://tests.stockfishchess.org/api/nn/$net" >"$tmp/$net"
fi
book=UHO_Lichess_4852_v1.epd
if [[ ! -f "$dir/$book.zip" ]]; then
  curl -fsSL --retry 3 "https://raw.githubusercontent.com/official-stockfish/books/master/$book.zip" >"$tmp/$book.zip"
else
  ln "$dir/$book.zip" "$tmp/$book.zip"
fi
(cd "$tmp" && sha256sum -c <<'HASHES'
4e298f11e8acfa106babe02968f2e61582145e7874c59284690b20b9650e0e07  UHO_Lichess_4852_v1.epd.zip
6abd563d6cfaffd0d648c21bfd0417a90984907ea824c45cf21da6d211a708df  nn-6abd563d6cfa.nnue
73fbcf27e8e9d24fa8c33e5bd4412f2505e90057c0c5caa4cc4377f3f07d6f1b  fastchess
7c857b7d8874051b8411c8969d92fb664a31744b71477acd2b951b51ecacee07  stockfish-master
211c084ea418ea3d652a701961e8411363dd61f13f3bc5ad27a0ae4179146fde  stockfish-v12-additive
18b5933622ff86854beee83123971e8ec601cc40848720afce7ef9887f93880c  show.policy
HASHES
)
"$tmp/fastchess" --version
python3 -m zipfile -e "$tmp/$book.zip" "$tmp"
for file in "$tmp"/*; do
  [[ "$file" -ef "$dir/${file##*/}" ]] || mv "$file" "$dir/"
done
# The single-host runner and the coordinator use the same database lock.
# Retire the old unit once, leaving its committed pairs and seed in place.
if systemctl is-enabled --quiet chessil-show.service; then
  sudo systemctl disable --now chessil-show.service
fi
