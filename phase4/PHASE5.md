# Devnet playtest

Open [TARRRIF](https://tarrrif-devnet.vercel.app/) with Phantom set to Solana Devnet. Connect, enter an alias and choose a free bot seat. The claim transaction also authorizes an in-memory session for up to one hour. Each game action then uses the session signer. Follow Transaction in the HUD for the most recent signature. End session revokes access. After a reload, reconnect with the same wallet and authorize a replacement session.

The site discovers the current host through the devnet lobby. Use ?host=PUBLIC_HOST_ADDRESS to pin a match or [?mock=1](https://tarrrif-devnet.vercel.app/?mock=1) to play offline. LiveGameClient watches delegated accounts on the Asia rollup and refreshes snapshots periodically in case subscriptions drop.

## Run a single match

From ~/tarrrif/phase2 on the configured Ubuntu machine, keep one keeper running until it reports verified settlement. The Vercel deployment serves the UI. The laptop runs the keeper and needs power and network access.

    ./keeper.sh new --demo --players 1 --wait 25

Demo rounds have 60 seconds for trade and 15 for results. The first player starts a 25-second lobby countdown. For a longer match with two players, use

    ./keeper.sh new --players 2 --wait 15 --trade 120 --results 60

Run ./keeper.sh resume after an interruption. Starting a new match replaces the current match pointer. Keep target/ private and preserve it for recovery. Each new lobby uses devnet SOL for setup.

## Browser verification

Launch an empty demo with --players 2. From phase4 with Chrome installed, run

    npm ci
    npm test
    GAME_URL=https://tarrrif-devnet.vercel.app/ node browser-test.mjs

The harness injects a Phantom-compatible provider into two isolated profiles with separate ephemeral wallets. It signs only claims for this program and verifies session approvals and WebSocket activity. It exercises actual rollup transactions. Phantom extension prompts require a separate manual check. Screenshots go to proof/.
