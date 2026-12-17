#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
source env.sh
bash test.sh
cargo +stable test --lib
mkdir -p target/idl target/deploy
anchor idl build -o target/idl/tarrrif.json
bash build-v3.sh
