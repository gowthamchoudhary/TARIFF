#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
source env.sh
exec bash service.sh >>target/service.log 2>&1
