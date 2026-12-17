# TARRRIF

Solana devnet strategy game using Anchor and MagicBlock Ephemeral Rollups.

- [Phase 2 engine and round verification](phase2/RUN.md)
- [Explorer receipts](phase2/EXPLORER.md)
- Phase 1 contains the counter integration check adapted from [MagicBlock's Anchor example](https://github.com/magicblock-labs/magicblock-engine-examples/tree/788f335995f744d69cb31c773ce261b9649957a4/counter/anchor). See LICENSE-MagicBlock. Its MagicSVM tests expect that checkout at examples/ for test-utils.

Run the standalone engine tests with `cd phase2 && bash test.sh` using Rust 1.89.0. Live scripts reference the original WSL environment and local devnet keys, which are excluded. Use `npm ci` in phase2 and `node verify.mjs final` for a read-only comparison of the deployed accounts without wallet keys.
