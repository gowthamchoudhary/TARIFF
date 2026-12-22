<div align="center">

# TARRRIF

**Eight nations. One shared market. One trophy.**

[**Play on Solana Devnet**](https://tarrrif-devnet.vercel.app/) · [Match screenshots and receipts](https://tarrrif-devnet.vercel.app/match.html) · [How to play](#how-to-play) · [Run locally](#run-locally)

[![TARRRIF title screen with a globe and four trade resources. Open the game on Devnet.](phase4/previews/hero.png)](https://tarrrif-devnet.vercel.app/)

</div>

Lead a nation through climate strikes and wars. Sell your surplus, set tariffs on rivals and decide how much to spend on defence. Every market trade changes the price for everyone. **The highest-scoring nation still standing wins.**

| Opening round · India on the world map | Final round · Climate and war strike together |
| :---: | :---: |
| [![India's opening inventory and market quotes](phase4/previews/india-world.png)](phase4/previews/india-world.png) | [![War pairings and damage across the map](phase4/public/demo/results.png)](phase4/public/demo/results.png) |

## How the tech stack works

| Technology | What it does in a match |
| --- | --- |
| **Next.js, React & TypeScript** | The [rooms screen](phase4/app/rooms.tsx) handles invites and match history. The [live client](phase4/app/live.ts) sends player actions and keeps the interface in sync with the game. |
| **Three.js & React Three Fiber** | The [3D map](phase4/app/map.tsx) lets players zoom across the world, inspect nations and follow attacks between rivals. |
| **Phantom & Solana Web3.js** | Phantom signs the seat claim. Players can authorize a [temporary key](phase4/app/live.ts) for up to an hour so they can trade and upgrade without approving every move in their wallet. |
| **Rust & Anchor** | The [Solana program](phase2/programs/tarrrif/src/lib.rs) checks each move, updates prices and inventories, resolves strikes and calculates the final scores. |
| **MagicBlock Ephemeral Rollups** | The [keeper](phase2/keeper.mjs) delegates ten Devnet accounts to the Asia rollup for live play. These hold the game, the market and eight nations. The client receives changes over WebSockets and fetches a fresh snapshot over HTTP if needed. |
| **MagicBlock VRF** | Before each war round, the program requests verifiable randomness to draw opponents. Pairings lock when the round starts. |
| **Node.js & Solana Token-2022** | The [keeper](phase2/keeper.mjs) runs [bots](phase2/bots.mjs) for unclaimed seats. At settlement it commits all ten accounts back to Devnet and checks that they match the rollup. The [trophy script](phase2/trophy.mjs) mints one trophy and revokes mint authority. Bot trophies go to the keeper wallet. |

## How to play

Select **Devnet** in Phantom. Choose **Play**, sign the message and open the captain's guide. You can also read the guide without a wallet.

| Mode | Getting started |
| --- | --- |
| **Play vs bots** | Start a fresh room. Bots fill empty seats as builders, traders or hoarders. |
| **Invite** | Share the public room link. The countdown starts once two players join. |
| **Watch** | Spectate without a wallet. Add `&watch=1` to a link that already contains `?room=<room-id>`. |

In a new room, pick any free nation and confirm the seat in Phantom. No nation is preselected. A seat stays with its wallet for the match. If someone claims your selection first, choose again. Bots handle the unclaimed nations when the match starts.

<details>
<summary><strong>Returning to a game and managing your session</strong></summary>

Your browser stores the temporary gameplay key in `sessionStorage` for this match. Use a trusted device. Refresh in the same tab to resume.

Use **Sign in with Phantom** on the rooms screen. Approve the message with the same wallet that claimed the seat. Signature verification happens in the browser. The app finds Nation accounts owned by that address on MagicBlock and Solana Devnet, verifies the game addresses and lists matches. The history is public. Signing out hides the list. End session separately to revoke a gameplay key.

After clearing browser data, authorize a new session for an active game. The match clock keeps running while you are away. Only data retained by the networks can be recovered. There is no permanent off-chain backup. An unclaimed room may require its original invite link.

Open **How to play** to revisit the guide. Round one tips use your current inventory. They open the appropriate panel and leave confirmation to you.

</details>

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

## Verify a match on Solana Explorer

* [Program](https://explorer.solana.com/address/U277dpLfpudKVzniMYiGza15yfSnZAEsUmTV1HoKTCy?cluster=devnet) and [settled bot match](https://explorer.solana.com/address/5yyNcoyXA2nhdrRfrrxETeYSCBi5AfKYKmLXZfjfVA2r?cluster=devnet)
* [Round two VRF request](https://explorer.solana.com/tx/3Tk1ygD9nP23SpmwYGemkLV9abpnnJPBmJLFBGi164NKAriLuqZPVF5f4iF99oXV3VU4oVZtyMFRoiBZfpzZ2oF?cluster=custom&customUrl=https%3A%2F%2Fdevnet-as.magicblock.app%2F) and [round three VRF request](https://explorer.solana.com/tx/4Wk93E6cLDiK7LkQ7Msrc7WMsmCggHyc8f12kUmNv5VBeQz6wgGvbnK1VRMJBCA4HZRXKfqMp5K3XJp6ghA7nSgi?cluster=custom&customUrl=https%3A%2F%2Fdevnet-as.magicblock.app%2F)
* [Japan trophy](https://explorer.solana.com/address/JAWFoCHm8jF1nvT7RumZJgRh17QgupVbJaAACmWVbam?cluster=devnet) and [mint transaction](https://explorer.solana.com/tx/jwETntXkVBqcEtJiLUkBZDEyJg4DXLbom2USCmqSPazbd5P1NbdPRwvQja1WDjUPatZqTQUmvjeSQ5jkR1h24R2?cluster=devnet)

## Run locally

### Game client

Use Node.js 24. To enable rooms, set `NEXT_PUBLIC_KEEPER_URL` to the keeper origin and `NEXT_PUBLIC_KEEPER` to its public address in `phase4/.env.local` before starting the client.

```sh
cd phase4
npm ci
npm run land
npm test
npm run dev
```

Open [localhost:3000](http://localhost:3000). The supervisor runs one worker per active room with a default cap of three. See the [Blitz test report](phase2/BLITZ_TESTS.md). Wallet network reporting varies. Select Devnet manually if needed. [Devnet faucet](https://faucet.solana.com/).

### Game program and bot simulations

From the repository root, run these commands with Rust, Node.js and Bash installed.

    cd phase2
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
