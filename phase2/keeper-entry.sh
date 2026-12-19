#!/usr/bin/env bash
set -eu
umask 077
if [[ -n "${KEEPER_WALLET_JSON:-}" ]]; then
  export ANCHOR_WALLET=/tmp/keeper-wallet.json
  printf '%s' "$KEEPER_WALLET_JSON" > "$ANCHOR_WALLET"
  unset KEEPER_WALLET_JSON
fi
if [[ "${1:-}" = --address ]]; then exec node rooms.mjs --address; fi
exec bash rooms.sh
