#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
umask 077
mkdir -p target/deploy
exec 9>target/keeper.lock
flock -n 9 || { echo 'Another keeper owns this volume'; exit 1; }
: "${ANCHOR_WALLET:?Mount a devnet payer file}"
while true; do
  if test -f target/current-match.json; then
    mode=resume
  else
    mode=new
  fi
  if node keeper.mjs "$mode" --demo --players "${PLAYERS:-1}" --wait "${WAIT:-6}" --trade "${TRADE:-60}" --results "${RESULTS:-15}"; then
    mv target/current-match.json target/last-match.json
    sleep 3
  else
    echo 'Keeper interrupted. Retrying from disk in 20 seconds.' >&2
    sleep 20
  fi
done
