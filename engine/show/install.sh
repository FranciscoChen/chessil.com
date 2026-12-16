#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
dir="$HOME/.local/share/chessil-show"
mkdir -p "$dir"
dir=$(realpath "$dir")
tmp=$(mktemp -d "$dir/.install.XXXXXX")
trap 'rm -rf "$tmp"' EXIT

for bin in fastchess stockfish-master stockfish-bt4; do
  gzip -dc "$bin.gz" >"$tmp/$bin"
  chmod 755 "$tmp/$bin"
done
net=nn-f12a5c2e781c.nnue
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
f12a5c2e781cc2a11751a2773ecf4be9eb5e83b0c6512e03df6b971bda76c982  nn-f12a5c2e781c.nnue
73fbcf27e8e9d24fa8c33e5bd4412f2505e90057c0c5caa4cc4377f3f07d6f1b  fastchess
91399e4e3d7156b86b2cc95f1c7e022993b8b9c74098accb4aa4b1e8cb10c04a  stockfish-master
9e7305071a5a344b8d29549515dee8022b29537cb38b294cc5d4e961a91ec675  stockfish-bt4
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
