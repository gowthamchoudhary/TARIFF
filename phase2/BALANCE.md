# Balance report

[Prompt diff](balance/tuning.diff) | [Baseline](balance/baseline.csv) | [Baseline defence test](balance/baseline-probe.csv) | [Final](balance/final.csv) | [Final defence test](balance/final-probe.csv)

## What changed

* Final climate and war each moved from 35 to 50. The baseline let almost every undefended nation absorb both strikes. The first two alarms remain 20 and 30.
* Tech moved from 500 to 350 per level. Chip producers won 55 of the baseline matches. The earlier Phase 3 switch from spot to liquidation value remains in force and was not part of this tuning.
* The prompt sets no bot bidding thresholds. The original bot Tech purchase had no special cap. Commit a8c79d7 introduced 100 after a chip sweep. Commit b52913f raised it to 110 while counting earlier planned purchases. This pass lowered 110 to 100 and added a 160 Energy limit (previously only the global 200 market ceiling) to reduce price spikes that inflate producer scores. Limits apply to the projected last unit bought for an upgrade. Human market rules are unchanged.

## Results

Local simulation using the actual keeper planner and Rust production, trading, strike and scoring rules. Each sample has 100 three-round matches. Baseline seed 2026 used the pre-tuning planner and rules. Final seed 2027 was held out from tuning. SplitMix64 produces repeatable draw bytes and bot rotations. No network traffic, RPC failures, timing variance or real VRF is simulated. Orders run in seat batches. The live keeper can group several purchases in one transaction. These results estimate balance for the bot policies, not human play.

| Eliminations | Baseline matches | Final matches |
|---|---:|---:|
| 0 | 100 | 15 |
| 1 | 0 | 53 |
| 2 | 0 | 29 |
| 3 | 0 | 3 |
| 4 or more | 0 | 0 |

Average eliminations increased from 0 to 1.20 per match. 82% had one or two. Percentages below are shares of all 100 match wins.

| Nation | Baseline | Final |
|---|---:|---:|
| India | 4% | 13% |
| Brazil | 4% | 5% |
| USA | 18% | 13% |
| Saudi Arabia | 9% | 16% |
| China | 9% | 9% |
| Australia | 1% | 11% |
| Taiwan | 24% | 14% |
| Japan | 31% | 19% |

| Strategy | Baseline | Final | Final per-seat wins |
|---|---:|---:|---:|
| Builder | 32% | 38% | 38/273 (13.9%) |
| Trader | 18% | 15% | 15/262 (5.7%) |
| Hoarder | 50% | 47% | 47/265 (17.7%) |

Hoarders still beat traders substantially. One hundred matches cannot establish a permanent 20% ceiling.

## Defence experiment

No ordinary seat finished with both Green and Shield at zero in either sample. Natural undefended survival is therefore undefined. Replay each seed with one rotating seat blocked from both upgrades, dropping that seat's associated purchase batch while allowing feeding and Tech. Match 1 targets India, match 2 Brazil and so on, repeating every eight. Compare each seat to itself in its ordinary match. Other bots may react to different prices or inventories.

| Seat survival | Baseline | Final |
|---|---:|---:|
| Selected seat with normal choices | 100/100 | 83/100 |
| Same seat with no Green or Shield | 98/100 | 5/100 |

Follow the README to reproduce the final runs. For baseline use commit 44b215e and seed 2026. CSV defence is the sum of Green and Shield. Population zero means eliminated.

## Historical ten-match experiments before this pass

# Bot balance

Ten three-round matches per run. Same bot planner as the keeper, Rust rules, rotating styles, fixed pairing seeds, sequential seat batches. Rollup ordering and VRF will vary.

## Original

| Match | Winner | Style | Score | Eliminated |
|---|---|---|---|---|
| 1 | Taiwan | Builder | 4250 | None |
| 2 | Taiwan | Trader | 3740 | None |
| 3 | Taiwan | Hoarder | 4660 | India, Saudi Arabia |
| 4 | Taiwan | Builder | 4750 | None |
| 5 | Taiwan | Trader | 3970 | Brazil |
| 6 | Japan | Builder | 4920 | None |
| 7 | Taiwan | Builder | 5170 | USA |
| 8 | Japan | Hoarder | 4680 | None |
| 9 | Japan | Builder | 4550 | None |
| 10 | Taiwan | Builder | 4810 | None |

## Cap the last chip purchase at 100

Chip producers won 10/10 while bots kept bidding up the liquidation value of their inventories. Limit bot purchases for Tech to 100 per chip. No changes to human prices or program rules. The revised sample had no eliminations versus four in the original. Energy producers still have an advantage in this small sample.

| Match | Winner | Style | Score | Eliminated |
|---|---|---|---|---|
| 1 | USA | Hoarder | 4255 | None |
| 2 | Saudi Arabia | Trader | 3601 | None |
| 3 | USA | Trader | 3970 | None |
| 4 | USA | Hoarder | 4005 | None |
| 5 | USA | Builder | 3029 | None |
| 6 | USA | Trader | 3570 | None |
| 7 | Taiwan | Builder | 3320 | None |
| 8 | Japan | Hoarder | 3930 | None |
| 9 | Japan | Builder | 3415 | None |
| 10 | USA | Hoarder | 4000 | None |

## Final planner

The live run exposed contention when several bots bought at once. Count earlier planned buys when reserving cash and submit purchases in order. Of the 90, 100, 110 and 120 chip caps checked on these seeds, 110 spread wins across six nations and all three styles. This is a tuning sample, not an independent estimate of win rates. No one was eliminated in these ten runs. The separate initial live bot match eliminated Brazil and Japan won.

| Match | Winner | Style | Score | Eliminated |
|---|---|---|---|---|
| 1 | USA | Hoarder | 3530 | None |
| 2 | Saudi Arabia | Trader | 3501 | None |
| 3 | USA | Trader | 3415 | None |
| 4 | USA | Hoarder | 3280 | None |
| 5 | China | Hoarder | 3555 | None |
| 6 | Japan | Builder | 3465 | None |
| 7 | Taiwan | Builder | 3320 | None |
| 8 | India | Trader | 4045 | None |
| 9 | Japan | Builder | 3155 | None |
| 10 | USA | Hoarder | 3995 | None |
