# Phase 2 devnet check

In Ubuntu, run from ~/tarrrif/phase2 with `source env.sh`. Use `bash test.sh` for pure rule tests or `bash build.sh` to test and rebuild the program and IDL. The v3 build uses the newer Solana tools already installed in WSL. Both rollup SDKs are 0.18.2.

## Inspect this round

- `node round.mjs read` prints rollup state.
- `node receipts.mjs` fetches gameplay transactions.
- `node verify.mjs final` compares the ten committed accounts byte for byte.
- `node proof.mjs` regenerates EXPLORER.md from transaction signatures.

The match host signs setup and timing instructions. India and the USA have separate player wallets. The first wallet sponsors transaction fees. Bot seats produce goods and take damage without trading. Match keys live under ignored target/deploy. Keep them private and avoid cargo clean in this folder.

## Round rules

Nation order is India, Brazil, USA, Saudi Arabia, China, Australia, Taiwan, Japan. Inventory order is Food, Energy, Minerals, Chips. Levels are Tech, Green, Shield. Phase 0 is setup, 1 trading, 2 results, 3 last survivor. Round 1 announces climate 20. Trading ends after 120 seconds. The program records the end of results at 180 seconds. Round 2 and war are deferred.

Offer fills are all-or-nothing. Tax rounds down on the full payment. Elimination pools goods by type and distributes equal whole units, discarding remainders. Aliases can occupy up to 32 UTF-8 bytes. The test uses one host per match.
