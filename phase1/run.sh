#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
source env.sh
node check.mjs
program=$(solana-keygen pubkey target/deploy/public_counter-keypair.json)
if ! solana program show -u devnet -k "$ANCHOR_WALLET" "$program" >/dev/null 2>&1; then
  "$HOME/.local/share/solana/install/active_release/bin/solana" program deploy --buffer target/deploy/buffer-keypair.json -u devnet -k "$ANCHOR_WALLET" --program-id target/deploy/public_counter-keypair.json target/deploy/public_counter.so
fi
node check.mjs --run
