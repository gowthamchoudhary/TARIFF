PATH="$HOME/.local/share/solana/install/active_release/bin:$PATH" cargo build-sbf --tools-version v1.57 --arch v3 --manifest-path programs/public-counter/Cargo.toml --sbf-out-dir "$PWD/target/deploy"
