# TARRRIF

[Play on Solana Devnet](https://tarrrif-devnet.vercel.app/) | [Match screenshots and receipts](https://tarrrif-devnet.vercel.app/match.html)

Eight nations compete through trade, climate strikes and war on a zoomable 3D map. Connect Phantom on Devnet. **Play vs bots** creates a fresh room. **Invite** creates a shareable link and starts a countdown after two players join. **Watch** opens a public room without a wallet. Append &watch=1 to a ?room=<room-id> link for spectator mode. Room links are public. Empty seats play as builders, traders or hoarders. See [bot balance results](phase2/BALANCE.md).

**Demo video** ? recording link to be added.

## Starting a game

Choose **Play** to sign a message with Phantom, open the captain's guide and load previous matches. Enter or edit your captain name when choosing a nation. This device remembers it for your wallet after you claim a seat. You can also explore the guide without a wallet or open a shared room directly.

In a new room, pick any free nation and confirm the seat in Phantom. No nation is preselected. A seat stays with its wallet for the match. If someone claims your selection first, choose again. Bots handle the unclaimed nations when the match starts.

## Returning to a game

Use **Sign in with Phantom** on the rooms screen. Approve the message with the same wallet that claimed the seat. Signature verification happens in the browser. The app finds Nation accounts owned by that address on MagicBlock and Solana Devnet, verifies the game addresses and lists matches. The history is public. Signing out hides the list. End session separately to revoke a gameplay key.

After clearing browser data, authorize a new session for an active game. The match clock keeps running while you are away. Only data retained by the networks can be recovered. There is no permanent off-chain backup. An unclaimed room may require its original invite link.

Open **How to play** to revisit the guide. Round one tips use your current inventory. They open the appropriate panel and leave confirmation to you.

India uses a simplified [DataMeet boundary](https://github.com/datameet/maps/tree/master/Country). See [map credits](phase4/README.md).

## Match settings

Choose 3, 5 or 10 rounds before **Play vs bots** or **Invite**. Everyone in the room shares the same settings. The signed request includes both choices. The keeper confirms them in the game account before opening the lobby. Earlier games default to 3 rounds on Normal.

| Difficulty | Climate | War | Final climate, then war |
| --- | ---: | ---: | ---: |
| Easy | 10 | 20 | 40 each |
| Normal | 20 | 30 | 50 each |
| Hard | 30 | 40 | 60 each |

The first round is climate, then war. Alternate until the last round, when both hit. For example, in a five-round game you face climate, war, climate, war, then both. A ten-round game draws pairs for rounds 2, 4, 6, 8 and 10. Everyone gets the same base damage settings. Difficulty leaves prices, bot styles and the score formula unchanged. The original balance study covers the three-round Normal preset.

## Rules

* Begin with 1,000 cash and 100 people. At each round start, a nation produces one unit of its specialty per ten people. India and Brazil produce Food, USA and Saudi Arabia Energy, China and Australia Minerals, Taiwan and Japan Chips.
* Market prices start at 50. Buy at the current price and raise it by 5. Selling lowers the price by 5 before paying. Bounds are 10 and 200. A buy offer locks cash until filled or refunded at strike time. The buyer sets a seller-specific tariff of 0%, 10% or 25%. A seller can cap the accepted tariff.
* Spend two Food for ten people up to 150. Four Energy, Minerals or Chips buy one level of Green, Shield or Tech respectively, up to three levels.
* Green reduces climate damage by Green times population divided by ten. War compares Shield times population. The weaker nation loses people and a fifth of each good. Its Shield power divided by ten reduces damage. Ties take half damage each. An unpaired nation sits out.
* Zero population eliminates a nation. Survivors split its goods in whole units. Highest surviving score wins. Add cash, the proceeds of liquidating inventory unit by unit, five per person and 350 per Tech level. Earlier seat wins equal scores. With no survivors there is no trophy.

## Why prices change

Each good has its own shared market. Buying two Energy at an initial quote of 50 costs 50 + 55 and moves the quote to 60. Selling both immediately pays 55 + 50. If a rival buys one before you sell, the quote reaches 65 and selling your two pays 60 + 55. You earn 10 in that example. Another seller can push prices down instead. Production adds inventory directly, and negotiated offers settle separately. Neither moves the market quote. Prices persist across rounds.

## Balance check

In [100 held-out bot matches](phase2/balance/final.csv), 82 ended with one or two eliminations. The average was 1.20. Japan had the most wins at 19%. No bot naturally skipped all defence. In a paired 100-match test, a rotating seat survived 83 times normally and five times with both defence upgrades disabled. These local simulations use the Rust rules with seeded draws, not live VRF transactions.

Bots cap market purchases for Green at 160 per Energy and Tech at 100 per Chip. See the [exact prompt diff](phase2/balance/tuning.diff) and [full results](phase2/BALANCE.md) for tuning history, win rates and limits.

## Architecture

The Anchor program in phase2 owns the game rules. Devnet stores the lobby directory, game, market and eight nation accounts. The keeper delegates the ten match accounts to a MagicBlock Ephemeral Rollup in Asia. The phase4 Next.js and Three.js client subscribes to rollup accounts over WebSockets and recovers snapshots over HTTP. Every playable route uses LiveGameClient.

MagicBlock VRF supplies a draw during each intermission before war. Pairs are locked at round start. Session keys are implemented in the game program. The wallet authorizes a signer for up to one hour of gameplay on its nation. The tab keeps this temporary key in sessionStorage per match. Use a trusted device. Refresh in the same tab to resume or reconnect with the original wallet if prompted. Use End session to revoke. The keeper can act only for unclaimed seats.

The keeper commits and compares all ten accounts with devnet. It issues a single zero-decimal Token-2022 trophy with revoked mint authority to the winner. Bot awards go to the keeper wallet. The next lobby opens after verification.

## Explorer

* [Program](https://explorer.solana.com/address/U277dpLfpudKVzniMYiGza15yfSnZAEsUmTV1HoKTCy?cluster=devnet) and [settled bot match](https://explorer.solana.com/address/5yyNcoyXA2nhdrRfrrxETeYSCBi5AfKYKmLXZfjfVA2r?cluster=devnet)
* [Round two VRF request](https://explorer.solana.com/tx/3Tk1ygD9nP23SpmwYGemkLV9abpnnJPBmJLFBGi164NKAriLuqZPVF5f4iF99oXV3VU4oVZtyMFRoiBZfpzZ2oF?cluster=custom&customUrl=https%3A%2F%2Fdevnet-as.magicblock.app%2F) and [round three VRF request](https://explorer.solana.com/tx/4Wk93E6cLDiK7LkQ7Msrc7WMsmCggHyc8f12kUmNv5VBeQz6wgGvbnK1VRMJBCA4HZRXKfqMp5K3XJp6ghA7nSgi?cluster=custom&customUrl=https%3A%2F%2Fdevnet-as.magicblock.app%2F)
* [Japan trophy](https://explorer.solana.com/address/JAWFoCHm8jF1nvT7RumZJgRh17QgupVbJaAACmWVbam?cluster=devnet) and [mint transaction](https://explorer.solana.com/tx/jwETntXkVBqcEtJiLUkBZDEyJg4DXLbom2USCmqSPazbd5P1NbdPRwvQja1WDjUPatZqTQUmvjeSQ5jkR1h24R2?cluster=devnet)

## Run locally

With Node 24, from phase4 run npm ci, npm run land, npm test and npm run dev. Open http://localhost:3000. For rooms set NEXT_PUBLIC_KEEPER_URL to the keeper origin and NEXT_PUBLIC_KEEPER to its public address in phase4/.env.local before startup. The supervisor runs one worker per active room with a default cap of three. See the [Blitz test report](phase2/BLITZ_TESTS.md). Wallet network reporting varies. Select Devnet manually if needed. [Devnet faucet](https://faucet.solana.com/).

From phase2 with Rust and Node installed, run

    npm ci
    mkdir -p target
    bash test.sh
    cargo test -p tarrrif --lib
    rustc --cfg standalone -Awarnings --edition=2021 tournament.rs -o target/tournament
    node --test bots.test.mjs
    node tournament.mjs 2027 100 target/results.csv
    PROBE=1 node tournament.mjs 2027 100 target/probe.csv

See [keeper hosting and secrets](phase2/HOSTING.md) for multi-room deployment and [single-match commands](phase4/PHASE5.md) for manual playtesting. Never run both against one active directory. [Earlier engine notes](phase2/RUN.md) and [Explorer receipts](phase2/EXPLORER.md) describe the initial integration.

Phase 1 adapts [MagicBlock's counter example](https://github.com/magicblock-labs/magicblock-engine-examples/tree/788f335995f744d69cb31c773ce261b9649957a4/counter/anchor). See LICENSE-MagicBlock.
