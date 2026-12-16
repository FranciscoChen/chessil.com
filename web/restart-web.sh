#!/usr/bin/env bash
set -euo pipefail

units=(
  chessil-web@8081
  chessil-web@8082
)

for unit in "${units[@]}"; do
  if sudo systemctl is-active --quiet "$unit"; then
    sudo systemctl restart "$unit"
  else
    sudo systemctl start "$unit"
  fi
  port="${unit##*@}"
  ready=0
  for _ in $(seq 1 30); do
    if curl --fail --silent --max-time 2 "http://127.0.0.1:${port}/login" >/dev/null; then
      ready=1
      break
    fi
    sleep 1
  done
  if [[ "$ready" -ne 1 ]]; then
    echo "Web instance $unit did not become healthy" >&2
    exit 1
  fi
done

echo "Web instances restarted."

# Show is paused; its committed pairs and checkpoint stay in the database.
cd "$(dirname "$0")/.."
if systemctl is-enabled --quiet chessil-show-coordinator.service; then
  sudo systemctl disable --now chessil-show-coordinator.service
fi

# Restart the tests coordinator only when it changes. Active tests resume from
# their last scored pair; unfinished pairs are replayed.
unit=chessil-tests-coordinator.service
stamp="$HOME/.cache/chessil/tests-coordinator.sha256"
mkdir -p "$(dirname "$stamp")"
version=$(sha256sum engine/tests/{coordinator.js,sprt.js,worker.py} engine/show/{run.js,sprt.js} "web/systemd/$unit" | sha256sum)
if [[ ! -f "$stamp" || $(cat "$stamp") != "$version" ]]; then
  sudo install -m 0644 "web/systemd/$unit" /etc/systemd/system/
  sudo systemctl daemon-reload
  sudo systemctl enable "$unit"
  sudo systemctl restart "$unit"
  echo "$version" > "$stamp"
else
  sudo systemctl start "$unit"
fi
