#!/usr/bin/env bash
set -eu
umask 077
# A fresh Railway volume may be owned by root. Drop privileges before
# handling signing material or binding the listener.
if [[ "$(id -u)" = 0 ]]; then
  mkdir -p /app/phase2/target
  chown node:node /app/phase2/target
  exec setpriv --reuid=node --regid=node --init-groups bash keeper-entry.sh "$@"
fi
if [[ -n "${KEEPER_WALLET_JSON:-}" ]]; then
  export ANCHOR_WALLET=/tmp/keeper-wallet.json
  printf '%s' "$KEEPER_WALLET_JSON" > "$ANCHOR_WALLET"
  unset KEEPER_WALLET_JSON
fi
if [[ "${1:-}" = --address ]]; then exec node rooms.mjs --address; fi
exec bash rooms.sh
