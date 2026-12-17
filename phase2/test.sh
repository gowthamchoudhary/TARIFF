set -eu
rustc --cfg standalone --edition=2021 --test programs/tarrrif/src/rules.rs -o target/rules
target/rules
