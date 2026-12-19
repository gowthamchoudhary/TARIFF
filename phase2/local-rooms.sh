#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
source env.sh
export ANCHOR_WALLET="$HOME/.config/tarrrif/blitz-room.json"
export BIND=127.0.0.1 PORT=8787 TRUST_CLOUDFLARE=1
export ORIGINS=https://tarrrif-devnet.vercel.app,http://localhost:3000,http://127.0.0.1:3105
exec bash rooms.sh >>target/rooms.log 2>&1
