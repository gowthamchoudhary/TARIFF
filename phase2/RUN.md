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

## Phase 3 full match

The program at the same address now runs all three rounds. The earlier section describes the historical Phase 2 run. Its 64-byte Game account remains a snapshot. Create a fresh match for the expanded 192-byte Game layout. The two sets of opponent IDs are indexed by nation, with 255 for no opponent. Phase 3 in the account means the match has ended.

From this directory in Ubuntu load `source env.sh`, install with `npm ci` and run `bash build.sh`. The default local demo uses the ignored host `target/deploy/match3-keypair.json`, second player `target/deploy/player2-keypair.json` and the devnet payer in ANCHOR_WALLET. Only public addresses, scores and transaction receipts are recorded. Use another host for a new match. For example, on the configured devnet workstation with both player signers already present, run the following once per new match.

```bash
export TARRRIF_MATCH="match-$(date +%s)"
export TARRRIF_RECEIPTS="target/$TARRRIF_MATCH.jsonl"
export TARRRIF_STATES="target/$TARRRIF_MATCH-states.jsonl"
solana-keygen new --silent --no-bip39-passphrase -o "target/deploy/$TARRRIF_MATCH-keypair.json"
node match.mjs setup
node match.mjs play
node match.mjs settle
```

The host drives each transition using the on-chain clock. Each start schedules 120 seconds of trade followed by results until second 180. During the first two results periods, one scoped request to MagicBlock's ephemeral queue provides a seed. A callback for the wrong round, an unsigned callback or another draw for the same round is rejected. If the oracle is pending, start waits. A new draw does not replace an announcement. The next start shuffles living seats with the seed, stores and logs the opponents, and produces goods. A round-three climate casualty leaves its opponent safe.

Use `node match.mjs read` for current state and `node guards.mjs` during trading to simulate forbidden transitions. `node phase3-proof.mjs` checks the recorded match against both networks and rebuilds PHASE3.md while the rollup retains transaction history.

War compares Shield times current population. Ties cost both seats half the base rounded down, with no inventory transfer. Losers transfer one fifth of each good rounded down. Any elimination redistributes equal whole shares to survivors. The last survivor wins immediately. Otherwise, after the third results period, the highest living score wins. Equal scores use the lowest living seat ID and simultaneous extinction yields 255 (no winner). Inventory valuation simulates selling each nation's holdings independently from the same closing market prices.
