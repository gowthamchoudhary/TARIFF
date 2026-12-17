set -eu
source env.sh
"$HOME/.local/share/solana/install/active_release/bin/solana" program deploy --buffer target/deploy/buffer-keypair.json -u devnet -k "$ANCHOR_WALLET" --program-id target/deploy/tarrrif-keypair.json target/deploy/tarrrif.so
