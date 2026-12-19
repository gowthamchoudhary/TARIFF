#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
umask 077
mkdir -p target/rooms
exec 9>target/rooms.lock
flock -n 9 || { echo 'Room keeper already active'; exit 1; }
exec node rooms.mjs
